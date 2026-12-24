-- PARTE 2 de 2: aplicar DEPOIS de publicar o app novo.
-- Fecha a gravação direta e dá validade aos créditos antigos.

begin;

-- Lançamentos agora só entram por register_transaction.
drop policy if exists "ledger_insert_own" on public.ledger;

-- Créditos antigos nunca tiveram vencimento gravado. Para ninguém perder saldo de
-- surpresa, o prazo configurado pela loja começa a contar hoje. Valores não mudam.
update public.ledger l
set expires_at = private.expiration_for(r.expiration_days)
from public.cashback_rules r
where r.store_id = l.store_id
  and l.transaction_type = 'EARNED'
  and l.expires_at is null;

alter table public.ledger
  add constraint ledger_earned_has_expiration
  check (transaction_type <> 'EARNED' or expires_at is not null);

commit;
