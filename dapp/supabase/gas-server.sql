-- Tables for the gas server (src/server/gas). Run once in the Supabase SQL
-- editor before setting GAS_WALLET_PRIVATE_KEY. Safe to run again.

create table if not exists public.gas_payments (
  id         text primary key,              -- hash of the signed request, or refund:<tx hash>
  kind       text not null check (kind in ('relay', 'join', 'refund')),
  player     text not null,
  ip         text not null,                 -- keyed hash, not the address
  cost       numeric not null,              -- USDT units for refunds, otherwise wei of CELO
  tx_hash    text,
  created_at timestamptz not null default now()
);
create index if not exists gas_payments_recent on public.gas_payments (kind, created_at);
create index if not exists gas_payments_player on public.gas_payments (kind, player, created_at);
create index if not exists gas_payments_ip     on public.gas_payments (kind, ip, created_at);

create table if not exists public.gas_nonces (
  wallet     text primary key,
  next_nonce bigint not null,
  updated_at timestamptz not null default now()
);

-- Only the server's service role may touch these.
alter table public.gas_payments enable row level security;
alter table public.gas_nonces   enable row level security;
revoke all on public.gas_payments, public.gas_nonces from anon, authenticated;
grant all on public.gas_payments, public.gas_nonces to service_role;

-- Checks every limit and records the payment. The lock makes requests take
-- turns, so many at once can't slip past the budget together.
create or replace function public.gas_reserve(
  p_id text, p_kind text, p_player text, p_ip text, p_cost numeric,
  p_daily_budget numeric, p_per_player int, p_per_ip int
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_hash  text;
  v_since timestamptz := now() - interval '24 hours';
begin
  perform pg_advisory_xact_lock(hashtext('gas_reserve_' || p_kind));

  select tx_hash into v_hash from public.gas_payments where id = p_id;
  if found then return jsonb_build_object('status', 'duplicate', 'hash', v_hash); end if;

  if (select count(*) from public.gas_payments where kind = p_kind and player = p_player and created_at > v_since) >= p_per_player
  or (select count(*) from public.gas_payments where kind = p_kind and ip = p_ip and created_at > v_since) >= p_per_ip
  then return jsonb_build_object('status', 'limited'); end if;

  if (select coalesce(sum(cost), 0) from public.gas_payments where kind = p_kind and created_at > v_since) + p_cost > p_daily_budget
  then return jsonb_build_object('status', 'over-budget'); end if;

  insert into public.gas_payments (id, kind, player, ip, cost) values (p_id, p_kind, p_player, p_ip, p_cost);

  -- Refunds are only given for the last hour, so older rows aren't needed.
  if random() < 0.01 then delete from public.gas_payments where created_at < now() - interval '30 days'; end if;

  return jsonb_build_object('status', 'reserved');
end $$;

-- The next transaction number for the gas wallet. Our own count is trusted only
-- while it is recent and close to the network's; otherwise a number that was
-- taken and never used would hold up everything after it.
create or replace function public.gas_take_nonce(p_wallet text, p_network_nonce bigint) returns bigint
language plpgsql set search_path = '' as $$
declare v_next bigint;
begin
  insert into public.gas_nonces as n (wallet, next_nonce) values (p_wallet, p_network_nonce + 1)
  on conflict (wallet) do update set
    next_nonce = case
      when n.updated_at > clock_timestamp() - interval '20 seconds' and n.next_nonce - p_network_nonce between 0 and 25
      then n.next_nonce else p_network_nonce end + 1,
    updated_at = clock_timestamp()
  returning next_nonce into v_next;
  return v_next - 1;
end $$;

create or replace function public.gas_return_nonce(p_wallet text, p_nonce bigint) returns void
language sql set search_path = '' as $$
  update public.gas_nonces set next_nonce = p_nonce where wallet = p_wallet and next_nonce = p_nonce + 1;
$$;

-- Supabase lets anyone call functions in the public schema unless told not to.
revoke execute on function public.gas_reserve(text, text, text, text, numeric, numeric, int, int) from public, anon, authenticated;
revoke execute on function public.gas_take_nonce(text, bigint)   from public, anon, authenticated;
revoke execute on function public.gas_return_nonce(text, bigint) from public, anon, authenticated;
grant execute on function public.gas_reserve(text, text, text, text, numeric, numeric, int, int) to service_role;
grant execute on function public.gas_take_nonce(text, bigint)   to service_role;
grant execute on function public.gas_return_nonce(text, bigint) to service_role;
