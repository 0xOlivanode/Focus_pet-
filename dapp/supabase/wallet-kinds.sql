-- Lets the users table record every way a player can sign in today. Before this
-- it only accepted the old ones. Run in the Supabase SQL editor whenever a way
-- to sign in is added. Safe to run again, and it changes no existing rows.

alter table public.users
  drop constraint if exists users_auth_type_check,
  add constraint users_auth_type_check check (auth_type in (
    'minipay', 'magic', 'gooddrops', 'blockslide', 'valora', 'browser', 'phone', -- src/lib/wallets/types.ts
    'privy', 'web3auth' -- players from before Season 2
  ));
