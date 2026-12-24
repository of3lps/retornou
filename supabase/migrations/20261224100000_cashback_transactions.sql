-- PARTE 1 de 2: aplicar ANTES de publicar o app novo.
-- Compra e resgate passam a ser calculados e gravados pelo banco, de uma vez só.
-- Só acrescenta estruturas: o app antigo continua funcionando e nenhum
-- lançamento existente é alterado.

begin;

-- Identifica cada operação do caixa: repetir o envio não lança em dobro.
alter table public.ledger add column if not exists request_id uuid;
create unique index if not exists ledger_request_type_key
  on public.ledger (request_id, transaction_type) where request_id is not null;
create index if not exists ledger_store_customer_idx
  on public.ledger (store_id, customer_id);

alter table public.cashback_rules
  add constraint cashback_rules_percentage_range check (percentage between 0 and 100),
  add constraint cashback_rules_expiration_range check (expiration_days between 1 and 3650);

-- Fim do último dia de validade, no horário de Brasília.
create or replace function private.expiration_for(p_days integer)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((now() at time zone 'America/Sao_Paulo')::date + p_days + 1)::timestamp
    at time zone 'America/Sao_Paulo' - interval '1 second'
$$;

-- Saldo por cliente. Resgates consomem primeiro o crédito que vence antes; o que
-- venceu sem ser usado (expired_pending) já sai do saldo, mesmo sem lançamento.
-- Crédito sem expires_at (anterior a esta mudança) não vence.
create or replace function private.customer_balances(p_store_id uuid, p_customer_id uuid default null)
returns table (
  customer_id uuid,
  balance numeric,
  expired_pending numeric,
  next_expires_at timestamptz,
  next_expiring_amount numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with entries as (
    select l.id, l.customer_id, l.amount, l.expires_at, l.created_at
    from public.ledger l
    where l.store_id = p_store_id
      and (p_customer_id is null or l.customer_id = p_customer_id)
  ),
  totals as (
    select e.customer_id,
      sum(e.amount) as total,
      coalesce(-sum(e.amount) filter (where e.amount < 0), 0) as debits,
      coalesce(sum(e.amount) filter (where e.amount > 0 and e.expires_at <= now()), 0) as expired
    from entries e
    group by e.customer_id
  ),
  summary as (
    select t.customer_id, t.total, t.debits, greatest(t.expired - t.debits, 0) as pending
    from totals t
  ),
  credits as (
    select e.customer_id, e.amount, e.expires_at,
      sum(e.amount) over (
        partition by e.customer_id
        order by e.expires_at asc nulls last, e.created_at, e.id
        rows unbounded preceding
      ) as accumulated
    from entries e
    where e.amount > 0
  ),
  next_expiration as (
    select distinct on (c.customer_id)
      c.customer_id, c.expires_at,
      sum(least(c.amount, c.accumulated - s.debits - s.pending)) as amount
    from credits c
    join summary s on s.customer_id = c.customer_id
    where c.accumulated > s.debits + s.pending and c.expires_at is not null
    group by c.customer_id, c.expires_at
    order by c.customer_id, c.expires_at
  )
  select s.customer_id, s.total - s.pending, s.pending, n.expires_at, n.amount
  from summary s
  left join next_expiration n on n.customer_id = s.customer_id
$$;

-- Única porta de entrada para lançar compra e/ou resgate.
--   compra:              p_purchase > 0, p_redeem = 0
--   compra com cashback: p_purchase > 0, p_redeem > 0
--   só resgate:          p_purchase = 0, p_redeem > 0
create or replace function public.register_transaction(
  p_customer_id uuid,
  p_request_id uuid,
  p_purchase numeric default 0,
  p_redeem numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_store_id uuid;
  v_percentage numeric;
  v_days integer;
  v_purchase numeric := round(p_purchase, 2);
  v_redeem numeric := round(p_redeem, 2);
  v_balance numeric := 0;
  v_expired numeric := 0;
  v_paid numeric := 0;
  v_earned numeric := 0;
begin
  select store_id into v_store_id from public.users where id = v_user_id;
  if v_store_id is null then
    raise exception 'Usuário sem loja vinculada.';
  end if;
  if p_request_id is null then
    raise exception 'Operação sem identificador.';
  end if;

  -- Trava o cliente: dois caixas não usam o mesmo saldo ao mesmo tempo.
  perform 1 from public.customers
  where id = p_customer_id and store_id = v_store_id
  for update;
  if not found then
    raise exception 'Cliente não encontrado nesta loja.';
  end if;

  if exists (select 1 from public.ledger where request_id = p_request_id) then
    -- Reenvio de operação já gravada: devolve o resultado, sem lançar de novo.
    select coalesce(-sum(amount) filter (where transaction_type = 'REDEEMED'), 0),
           coalesce(sum(amount) filter (where transaction_type = 'EARNED'), 0),
           coalesce(sum(purchase_amount), 0)
      into v_redeem, v_earned, v_paid
    from public.ledger
    where request_id = p_request_id and store_id = v_store_id and customer_id = p_customer_id;
  else
    if v_purchase is null or v_redeem is null
      or not (v_purchase between 0 and 1000000)
      or not (v_redeem between 0 and 1000000)
      or v_purchase + v_redeem = 0 then
      raise exception 'Valor inválido.';
    end if;
    if v_purchase > 0 and v_redeem > v_purchase then
      raise exception 'O cashback utilizado não pode ser maior que o valor da compra.';
    end if;

    select b.balance, b.expired_pending into v_balance, v_expired
    from private.customer_balances(v_store_id, p_customer_id) b;

    if v_redeem > coalesce(v_balance, 0) then
      raise exception 'Saldo insuficiente. Disponível: R$ %.',
        replace(coalesce(v_balance, 0)::text, '.', ',');
    end if;

    -- Registra no histórico o que venceu sem uso.
    if v_expired > 0 then
      insert into public.ledger (store_id, customer_id, user_id, amount, transaction_type)
      values (v_store_id, p_customer_id, v_user_id, -v_expired, 'EXPIRED');
    end if;

    if v_redeem > 0 then
      insert into public.ledger (store_id, customer_id, user_id, amount, transaction_type, request_id)
      values (v_store_id, p_customer_id, v_user_id, -v_redeem, 'REDEEMED', p_request_id);
    end if;

    v_paid := greatest(v_purchase - v_redeem, 0);
    if v_paid > 0 then
      select percentage, expiration_days into v_percentage, v_days
      from public.cashback_rules where store_id = v_store_id;
      if not found then
        raise exception 'Configure a regra de cashback da loja antes de lançar compras.';
      end if;
      v_earned := round(v_paid * v_percentage / 100, 2);
      insert into public.ledger
        (store_id, customer_id, user_id, amount, transaction_type, purchase_amount, expires_at, request_id)
      values
        (v_store_id, p_customer_id, v_user_id, v_earned, 'EARNED', v_paid,
         private.expiration_for(v_days), p_request_id);
    end if;
  end if;

  select b.balance into v_balance
  from private.customer_balances(v_store_id, p_customer_id) b;

  return jsonb_build_object(
    'redeemed', v_redeem, 'earned', v_earned, 'paid', v_paid, 'balance', coalesce(v_balance, 0)
  );
end;
$$;

-- Consultas somadas no banco: sem o corte de 1.000 linhas da API.
-- SECURITY INVOKER: continuam sujeitas às políticas de cada loja.
create or replace function public.get_customer_balance(p_customer_id uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (select b.balance
     from private.customer_balances((select private.current_store_id()), p_customer_id) b), 0)
$$;

create or replace function public.list_customers()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    to_jsonb(c) || jsonb_build_object(
      'balance', coalesce(b.balance, 0),
      'next_expires_at', b.next_expires_at,
      'next_expiring_amount', b.next_expiring_amount
    ) order by c.name), '[]'::jsonb)
  from public.customers c
  left join private.customer_balances((select private.current_store_id())) b on b.customer_id = c.id
  where c.store_id = (select private.current_store_id())
$$;

create or replace function public.get_dashboard()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with store as (select private.current_store_id() as id)
  select jsonb_build_object(
    'customers', (select count(*) from public.customers where store_id = store.id),
    'generated', (select coalesce(sum(amount), 0) from public.ledger
                  where store_id = store.id and transaction_type = 'EARNED'),
    'redeemed', (select coalesce(-sum(amount), 0) from public.ledger
                 where store_id = store.id and transaction_type = 'REDEEMED'),
    'pending', (select coalesce(sum(b.balance), 0) from private.customer_balances(store.id) b),
    'recent', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
        select l.id, l.amount, l.transaction_type, l.created_at, c.name as customer_name
        from public.ledger l join public.customers c on c.id = l.customer_id
        where l.store_id = store.id
        order by l.created_at desc limit 5) r)
  )
  from store
$$;

revoke all on function private.expiration_for(integer) from public;
revoke all on function private.customer_balances(uuid, uuid) from public;
revoke all on function public.register_transaction(uuid, uuid, numeric, numeric) from public, anon;
revoke all on function public.get_customer_balance(uuid) from public, anon;
revoke all on function public.list_customers() from public, anon;
revoke all on function public.get_dashboard() from public, anon;
grant execute on function private.customer_balances(uuid, uuid) to authenticated;
grant execute on function public.register_transaction(uuid, uuid, numeric, numeric) to authenticated;
grant execute on function public.get_customer_balance(uuid) to authenticated;
grant execute on function public.list_customers() to authenticated;
grant execute on function public.get_dashboard() to authenticated;

commit;
