-- Isola os dados por loja: cada usuário acessa somente a loja à qual pertence.
-- Altera apenas políticas de acesso e cria funções. Nenhum registro existente é
-- modificado ou apagado. Tudo roda em uma transação: se algo falhar, nada muda.

begin;

-- 1. Loja do usuário logado -------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

-- SECURITY INVOKER basta: a política de "users" já permite ler o próprio perfil.
create or replace function private.current_store_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select store_id from public.users where id = (select auth.uid())
$$;

revoke all on function private.current_store_id() from public;
grant execute on function private.current_store_id() to authenticated;

-- 2. Remove as políticas que liberavam todas as lojas -----------------------
drop policy if exists "Vendedores gerenciam ledger" on public.ledger;
drop policy if exists "Vendedores gerenciam clientes" on public.customers;
drop policy if exists "Permitir criar loja" on public.stores;
drop policy if exists "Vendedores podem ver lojas" on public.stores;
drop policy if exists "Permitir criar regras" on public.cashback_rules;
drop policy if exists "Lojistas podem atualizar regras" on public.cashback_rules;
drop policy if exists "Vendedores podem ver regras" on public.cashback_rules;
-- Permitia que o usuário se vinculasse a qualquer loja. Agora só create_store cria perfis.
drop policy if exists "Permitir criar perfil" on public.users;

alter table public.stores enable row level security;
alter table public.users enable row level security;
alter table public.customers enable row level security;
alter table public.ledger enable row level security;
alter table public.cashback_rules enable row level security;

-- 3. Políticas por loja -----------------------------------------------------
create policy "stores_select_own" on public.stores
  for select to authenticated
  using (id = (select private.current_store_id()));

create policy "cashback_rules_select_own" on public.cashback_rules
  for select to authenticated
  using (store_id = (select private.current_store_id()));

create policy "cashback_rules_update_own" on public.cashback_rules
  for update to authenticated
  using (store_id = (select private.current_store_id()))
  with check (store_id = (select private.current_store_id()));

create policy "customers_select_own" on public.customers
  for select to authenticated
  using (store_id = (select private.current_store_id()));

create policy "customers_insert_own" on public.customers
  for insert to authenticated
  with check (store_id = (select private.current_store_id()));

create policy "customers_update_own" on public.customers
  for update to authenticated
  using (store_id = (select private.current_store_id()))
  with check (store_id = (select private.current_store_id()));

create policy "ledger_select_own" on public.ledger
  for select to authenticated
  using (store_id = (select private.current_store_id()));

-- Sem UPDATE nem DELETE: o histórico de lançamentos não pode ser reescrito pelo app.
create policy "ledger_insert_own" on public.ledger
  for insert to authenticated
  with check (
    store_id = (select private.current_store_id())
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = ledger.customer_id and c.store_id = ledger.store_id
    )
  );

-- 4. Cadastro da loja em uma única operação ---------------------------------
-- SECURITY DEFINER porque o usuário não pode mais inserir direto nessas tabelas.
create or replace function public.create_store(p_store_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_store_id uuid;
  v_name text := btrim(p_store_name);
begin
  if v_user_id is null then
    raise exception 'É necessário estar logado para criar uma loja.';
  end if;

  -- Quem já tem loja recebe a existente: repetir o cadastro não duplica nada.
  select store_id into v_store_id from public.users where id = v_user_id;
  if v_store_id is not null then
    return v_store_id;
  end if;

  if v_name is null or char_length(v_name) not between 1 and 120 then
    raise exception 'Informe um nome de loja com até 120 caracteres.';
  end if;

  insert into public.stores (name) values (v_name) returning id into v_store_id;

  insert into public.users (id, store_id, name, role)
  values (v_user_id, v_store_id, 'Administrador', 'ADMIN');

  insert into public.cashback_rules (store_id, percentage, expiration_days, receipt_message)
  values (
    v_store_id, 10, 30,
    E'Olá {cliente}! Sua compra na {loja} gerou {valor} de cashback! 🤑\n\nSeu saldo total agora é de {saldo}.\n\nAproveite na sua próxima visita! 🏠'
  );

  return v_store_id;
end;
$$;

revoke all on function public.create_store(text) from public, anon;
grant execute on function public.create_store(text) to authenticated;

-- 5. Trava de segurança -----------------------------------------------------
-- Políticas se somam: uma política antiga esquecida reabriria o acesso.
-- Se existir alguma inesperada, cancela tudo.
do $$
declare
  v_unexpected text;
begin
  select string_agg(tablename || '.' || policyname, ', ') into v_unexpected
  from pg_policies
  where schemaname = 'public'
    and tablename in ('stores', 'users', 'customers', 'ledger', 'cashback_rules')
    and policyname not in (
      'Vendedores podem ver seu perfil',
      'stores_select_own',
      'cashback_rules_select_own', 'cashback_rules_update_own',
      'customers_select_own', 'customers_insert_own', 'customers_update_own',
      'ledger_select_own', 'ledger_insert_own'
    );
  if v_unexpected is not null then
    raise exception 'Políticas inesperadas, migration cancelada: %', v_unexpected;
  end if;
end;
$$;

commit;
