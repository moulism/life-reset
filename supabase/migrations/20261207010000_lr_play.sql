-- Life Reset – coiny, shop, hry proti přátelům, týdenní výzvy.
-- Coiny drží server (peněženka + historie), aby šly sázky a nákupy. Částky za odměny určuje server podle typu odměny.

create table if not exists public.lr_wallet (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coins int not null default 0 check (coins >= 0),
  inv jsonb not null default '{}',
  eq jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.lr_coin_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount int not null,
  reason text not null default '',
  ref text,
  game boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists lr_coin_log_ref on public.lr_coin_log(user_id, ref) where ref is not null;
create index if not exists lr_coin_log_user on public.lr_coin_log(user_id, created_at desc);

create table if not exists public.lr_shop (
  id text primary key,
  price int not null,
  kind text not null,          -- theme | frame | bubble | fx | title | use | skin
  name text not null,
  descr text not null default '',
  stack boolean not null default false,
  sort int not null default 0
);

create table if not exists public.lr_games (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ships', 'chess', 'ttt', 'quiz', 'reflex')),
  a uuid not null references auth.users(id) on delete cascade,
  b uuid not null references auth.users(id) on delete cascade,
  state jsonb not null default '{}',
  secret jsonb not null default '{}',
  turn uuid,
  status text not null default 'invite' check (status in ('invite', 'setup', 'active', 'done', 'declined')),
  winner uuid,
  bet int not null default 0 check (bet >= 0 and bet <= 500),
  seed int not null default floor(random() * 1000000)::int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lr_games_a on public.lr_games(a);
create index if not exists lr_games_b on public.lr_games(b);

create table if not exists public.lr_challenges (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('race', 'coop')),
  metric text not null,
  target int not null check (target > 0),
  name text not null,
  week date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.lr_challenge_members (
  ch_id uuid not null references public.lr_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (ch_id, user_id)
);
create index if not exists lr_challenge_members_user on public.lr_challenge_members(user_id);

alter table public.lr_wallet enable row level security;
alter table public.lr_coin_log enable row level security;
alter table public.lr_shop enable row level security;
alter table public.lr_games enable row level security;
alter table public.lr_challenges enable row level security;
alter table public.lr_challenge_members enable row level security;

-- ---------- katalog ----------
insert into public.lr_shop (id, price, kind, name, descr, stack, sort) values
  ('theme:wayne', 200, 'theme', 'Wayne Gold', 'Barva JARVIS – hned, bez čekání na level', false, 10),
  ('theme:stark', 300, 'theme', 'Stark Red', 'Barva JARVIS', false, 11),
  ('theme:steel', 300, 'theme', 'Statham Steel', 'Barva JARVIS', false, 12),
  ('theme:emerald', 400, 'theme', 'Lazarus Green', 'Barva JARVIS', false, 13),
  ('theme:gotham', 500, 'theme', 'Gotham Night', 'Barva JARVIS', false, 14),
  ('theme:carbon', 600, 'theme', 'Carbon', 'Barva JARVIS', false, 15),
  ('theme:solar', 800, 'theme', 'Solar Flare', 'Barva JARVIS', false, 16),
  ('theme:neon', 900, 'theme', 'Neon Tokyo', 'Exkluzivní barva – jen v shopu', false, 17),
  ('theme:ice', 900, 'theme', 'Arctic', 'Exkluzivní barva – jen v shopu', false, 18),
  ('theme:royal', 1200, 'theme', 'Royal', 'Exkluzivní fialovo-zlatá', false, 19),
  ('frame:gold', 300, 'frame', 'Zlatý rámeček', 'Rámeček avataru – vidí ho i přátelé', false, 20),
  ('frame:neon', 500, 'frame', 'Neonový rámeček', 'Svítící rámeček avataru', false, 21),
  ('frame:fire', 500, 'frame', 'Ohnivý rámeček', 'Plápolající rámeček avataru', false, 22),
  ('frame:diamond', 1000, 'frame', 'Diamantový rámeček', 'Pro ty nejlepší', false, 23),
  ('bubble:gold', 250, 'bubble', 'Zlaté bubliny', 'Tvoje zprávy v chatu zlatě', false, 30),
  ('bubble:neon', 300, 'bubble', 'Neonové bubliny', 'Svítící zprávy v chatu', false, 31),
  ('bubble:fire', 350, 'bubble', 'Ohnivé bubliny', 'Zprávy v plamenech', false, 32),
  ('fx:levelup', 400, 'fx', 'Epický level up', 'Velká animace při novém levelu', false, 40),
  ('title:custom', 600, 'title', 'Vlastní titul', 'Napiš si vlastní titul pod jméno', false, 41),
  ('use:shield', 250, 'use', 'Štít série', 'Zachrání sérii, když vypadneš na den (max 5)', true, 50),
  ('use:dayoff', 300, 'use', 'Den volna', 'Dnešek se nepočítá – série nepraskne', true, 51),
  ('use:boost', 200, 'use', 'Dvojnásobné XP', '1 hodina dvojnásobných XP', true, 52),
  ('use:hint', 30, 'use', 'Nápověda do kvízu', 'Odstraní 2 špatné odpovědi', true, 53),
  ('skin:ships-pirate', 200, 'skin', 'Pirátské lodě', 'Vzhled lodí v Lodích', false, 60),
  ('skin:ships-neon', 250, 'skin', 'Neonové lodě', 'Vzhled lodí v Lodích', false, 61),
  ('skin:chess-gold', 300, 'skin', 'Zlaté šachy', 'Zlaté a stříbrné figurky', false, 62),
  ('skin:chess-neon', 300, 'skin', 'Neonové šachy', 'Svítící figurky', false, 63),
  ('skin:ttt-fire', 150, 'skin', 'Oheň a led', '🔥 a ❄️ v piškvorkách', false, 64)
on conflict (id) do update set price = excluded.price, kind = excluded.kind, name = excluded.name, descr = excluded.descr, stack = excluded.stack, sort = excluded.sort;

-- ---------- pomocné (nejsou pro klienta) ----------
create or replace function public.lr__wallet(p_user uuid) returns void
language sql security definer set search_path to '' as $$
  insert into public.lr_wallet (user_id) values (p_user) on conflict do nothing;
$$;
-- připíše (nebo strhne) coiny; s ref jen jednou. Vrací skutečně připsanou částku.
create or replace function public.lr__credit(p_user uuid, p_amount int, p_reason text, p_ref text default null, p_game boolean default false) returns int
language plpgsql security definer set search_path to '' as $$
declare n int := p_amount;
begin
  perform public.lr__wallet(p_user);
  if p_amount = 0 then return 0; end if;
  if p_amount < 0 and (select coins from public.lr_wallet where user_id = p_user) < -p_amount then raise exception 'no_coins'; end if;
  insert into public.lr_coin_log (user_id, amount, reason, ref, game) values (p_user, p_amount, p_reason, p_ref, p_game) on conflict do nothing;
  if not found then return 0; end if;
  update public.lr_wallet set coins = coins + n, updated_at = now() where user_id = p_user;
  return n;
end; $$;
-- XP uživatele za týden (z čísel, která posílá do žebříčku)
create or replace function public.lr__wkxp(p_user uuid, p_week date) returns int
language sql stable security definer set search_path to '' as $$
  select coalesce(case
    when s.stats->>'week' = p_week::text then (s.stats->>'weekXP')::int
    when s.stats->'prevWeek'->>'week' = p_week::text then (s.stats->'prevWeek'->>'xp')::int
    else 0 end, 0)
  from public.lr_social s where s.user_id = p_user;
$$;
create or replace function public.lr__push(p_user uuid, p_key text, p_title text, p_body text, p_url text) returns void
language sql security definer set search_path to '' as $$
  insert into public.lr_push_queue (id, user_id, at, title, body, url)
  values (p_user || ':' || p_key || ':' || to_char(now(), 'YYYYMMDDHH24MI'), p_user, now(), p_title, left(p_body, 140), p_url)
  on conflict (id) do nothing;
$$;

-- ---------- peněženka ----------
create or replace function public.lr_wallet_get() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); w record;
begin
  if me is null then raise exception 'not signed in'; end if;
  perform public.lr__wallet(me);
  select * into w from public.lr_wallet where user_id = me;
  return jsonb_build_object(
    'coins', w.coins, 'inv', w.inv, 'eq', w.eq,
    'gameToday', (select coalesce(sum(amount), 0) from public.lr_coin_log where user_id = me and game and amount > 0 and created_at >= date_trunc('day', now() at time zone 'Europe/Prague') at time zone 'Europe/Prague'),
    'refs', (select coalesce(jsonb_agg(ref), '[]') from public.lr_coin_log where user_id = me and ref is not null),
    'log', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (select amount, reason, created_at from public.lr_coin_log where user_id = me order by id desc limit 40) x),
    'shop', (select jsonb_agg(to_jsonb(s) order by s.sort) from public.lr_shop s)
  );
end; $$;

-- odměny: částku určuje server podle typu (ref), každou jde vybrat jen jednou
create or replace function public.lr_coins_claim(p_ref text, p_n int default 0) returns int
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); parts text[] := string_to_array(p_ref, ':'); k text := parts[1]; amt int := 0; why text := ''; st jsonb; wk date; x int; lastmon date;
begin
  if me is null then raise exception 'not signed in'; end if;
  select stats into st from public.lr_social where user_id = me;
  lastmon := (date_trunc('week', (now() at time zone 'Europe/Prague')::date)::date);
  if k = 'week' then
    wk := parts[2]::date;
    if wk >= lastmon then raise exception 'too_early'; end if;
    amt := least(400, public.lr__wkxp(me, wk) / 10); why := 'Výplata za týden';
  elsif k = 'win' then
    wk := parts[2]::date;
    if wk >= lastmon then raise exception 'too_early'; end if;
    x := public.lr__wkxp(me, wk);
    if x <= 0 or exists (select 1 from public.lr_friends f where f.status = 'accepted' and (f.a = me or f.b = me)
         and public.lr__wkxp(case when f.a = me then f.b else f.a end, wk) >= x) then raise exception 'not_winner'; end if;
    amt := 100; why := 'Vítěz týdne';
  elsif k = 'level' then
    x := parts[2]::int;
    if coalesce((st->>'level')::int, 1) < x then raise exception 'not_yet'; end if;
    amt := 20 + 2 * x; why := 'Level ' || x;
  elsif k = 'streak' then
    x := parts[2]::int;
    if coalesce((st->>'best')::int, 0) < x then raise exception 'not_yet'; end if;
    amt := case when x >= 365 then 1000 when x >= 200 then 700 when x >= 100 then 400 when x >= 60 then 250 when x >= 30 then 150 when x >= 14 then 80 when x >= 7 then 50 else 20 end;
    why := 'Série ' || x || ' dní';
  elsif k = 'badge' then amt := 25; why := 'Odznak';
  elsif k = 'boss' then amt := 300; why := 'Poražený boss';
  elsif k = 'league' then amt := 40 * greatest(1, least(5, p_n)); why := 'Postup v lize';
  elsif k = 'season' then amt := case p_n when 1 then 300 when 2 then 200 when 3 then 100 else 30 end; why := 'Konec sezóny';
  elsif k = 'welcome' then amt := 100; why := 'Startovní coiny';
  else raise exception 'bad_ref';
  end if;
  return public.lr__credit(me, amt, why, p_ref);
end; $$;

create or replace function public.lr_shop_buy(p_item text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); it record; have int;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into it from public.lr_shop where id = p_item;
  if it is null then raise exception 'bad_item'; end if;
  perform public.lr__wallet(me);
  have := coalesce((select (inv->>p_item)::int from public.lr_wallet where user_id = me), 0);
  if not it.stack and have > 0 then raise exception 'owned'; end if;
  perform public.lr__credit(me, -it.price, 'Shop: ' || it.name, null);
  update public.lr_wallet set inv = inv || jsonb_build_object(p_item, have + 1) where user_id = me;
  return public.lr_wallet_get();
end; $$;

-- vlastní odměna (cheat meal, tenisky…) – jen strhne coiny
create or replace function public.lr_shop_reward(p_name text, p_price int) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if p_price is null or p_price < 1 or p_price > 100000 then raise exception 'bad_price'; end if;
  perform public.lr__credit(auth.uid(), -p_price, 'Odměna: ' || left(coalesce(p_name, ''), 60), null);
  return public.lr_wallet_get();
end; $$;

create or replace function public.lr_inv_use(p_item text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); have int;
begin
  have := coalesce((select (inv->>p_item)::int from public.lr_wallet where user_id = me), 0);
  if have < 1 or p_item not like 'use:%' then raise exception 'not_owned'; end if;
  update public.lr_wallet set inv = inv || jsonb_build_object(p_item, have - 1), updated_at = now() where user_id = me;
  return public.lr_wallet_get();
end; $$;

create or replace function public.lr_equip(p_slot text, p_item text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid();
begin
  if p_slot not in ('frame', 'bubble', 'fx', 'ships', 'chess', 'ttt') then raise exception 'bad_slot'; end if;
  if p_item is not null and coalesce((select (inv->>p_item)::int from public.lr_wallet where user_id = me), 0) < 1 then raise exception 'not_owned'; end if;
  perform public.lr__wallet(me);
  update public.lr_wallet set eq = case when p_item is null then eq - p_slot else eq || jsonb_build_object(p_slot, p_item) end where user_id = me;
  return public.lr_wallet_get();
end; $$;

-- ---------- hry ----------
create or replace function public.lr__game_finish(g public.lr_games, p_winner uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare loser uuid; bonus int; won int;
begin
  update public.lr_games set status = 'done', winner = p_winner, turn = null, updated_at = now() where id = g.id;
  if p_winner is null then
    if g.bet > 0 then
      perform public.lr__credit(g.a, g.bet, 'Remíza – vrácená sázka', 'game:' || g.id || ':a');
      perform public.lr__credit(g.b, g.bet, 'Remíza – vrácená sázka', 'game:' || g.id || ':b');
    end if;
    perform public.lr__push(g.a, 'game:' || g.id, 'Remíza', 'Hra skončila remízou.', './#/play/game/' || g.id);
    perform public.lr__push(g.b, 'game:' || g.id, 'Remíza', 'Hra skončila remízou.', './#/play/game/' || g.id);
    return;
  end if;
  loser := case when p_winner = g.a then g.b else g.a end;
  if g.bet > 0 then perform public.lr__credit(p_winner, 2 * g.bet, 'Výhra sázky', 'game:' || g.id || ':pot'); end if;
  won := (select coalesce(sum(amount), 0) from public.lr_coin_log where user_id = p_winner and game and amount > 0 and created_at >= date_trunc('day', now() at time zone 'Europe/Prague') at time zone 'Europe/Prague');
  bonus := least(20, greatest(0, 100 - won));
  if bonus > 0 then perform public.lr__credit(p_winner, bonus, 'Výhra ve hře', 'game:' || g.id || ':win', true); end if;
  perform public.lr__push(p_winner, 'game:' || g.id, 'Vyhrál jsi! 🏆', public.lr_uname(loser) || ' je poražen.', './#/play/game/' || g.id);
  perform public.lr__push(loser, 'game:' || g.id, 'Prohra', public.lr_uname(p_winner) || ' tě porazil.', './#/play/game/' || g.id);
end; $$;

create or replace function public.lr__game_view(g public.lr_games) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'id', g.id, 'kind', g.kind, 'status', g.status, 'bet', g.bet, 'seed', g.seed,
    'me', case when g.a = auth.uid() then 'a' else 'b' end,
    'other', case when g.a = auth.uid() then g.b else g.a end,
    'otherName', public.lr_uname(case when g.a = auth.uid() then g.b else g.a end),
    'otherColor', (select s.color from public.lr_social s where s.user_id = case when g.a = auth.uid() then g.b else g.a end),
    'otherEq', (select s.stats->'eq' from public.lr_social s where s.user_id = case when g.a = auth.uid() then g.b else g.a end),
    'myTurn', g.turn = auth.uid(), 'iWon', g.winner = auth.uid(), 'draw', g.status = 'done' and g.winner is null,
    'mine', g.a = auth.uid(),
    'state', g.state,
    'myShips', g.secret -> (case when g.a = auth.uid() then 'a' else 'b' end),
    'ready', jsonb_build_object('a', g.secret ? 'a', 'b', g.secret ? 'b'),
    'updated_at', g.updated_at, 'created_at', g.created_at);
$$;

create or replace function public.lr_game_new(p_kind text, p_other uuid, p_bet int default 0) returns uuid
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); gid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if not public.lr_are_friends(me, p_other) then raise exception 'not_friend'; end if;
  if (select count(*) from public.lr_games where (a = me or b = me) and status in ('invite', 'setup', 'active')) >= 20 then raise exception 'too_many'; end if;
  insert into public.lr_games (kind, a, b, bet, state) values (p_kind, me, p_other, greatest(0, least(500, coalesce(p_bet, 0))), '{}') returning id into gid;
  if p_bet > 0 then perform public.lr__credit(me, -least(500, p_bet), 'Sázka do hry', 'game:' || gid || ':betA'); end if;
  perform public.lr__push(p_other, 'gamei:' || gid, public.lr_uname(me) || ' tě vyzval', case p_kind when 'ships' then 'Lodě' when 'chess' then 'Šachy' when 'ttt' then 'Piškvorky' when 'quiz' then 'Kvíz' else 'Reflex' end || case when p_bet > 0 then ' o ' || p_bet || ' coinů' else '' end, './#/play/game/' || gid);
  return gid;
end; $$;

create or replace function public.lr_game_respond(p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); g public.lr_games;
begin
  select * into g from public.lr_games where id = p_id for update;
  if g is null or g.status <> 'invite' or (g.b <> me and not (g.a = me and not p_accept)) then raise exception 'forbidden'; end if;
  if not p_accept then
    update public.lr_games set status = 'declined', updated_at = now() where id = p_id;
    if g.bet > 0 then perform public.lr__credit(g.a, g.bet, 'Vrácená sázka', 'game:' || g.id || ':refund'); end if;
    return null;
  end if;
  if g.bet > 0 then perform public.lr__credit(me, -g.bet, 'Sázka do hry', 'game:' || g.id || ':betB'); end if;
  update public.lr_games set status = case when g.kind = 'ships' then 'setup' else 'active' end,
    turn = case when g.kind in ('chess', 'ttt') then g.a else null end, updated_at = now() where id = p_id returning * into g;
  perform public.lr__push(g.a, 'game:' || g.id, public.lr_uname(me) || ' přijal výzvu', 'Hra začíná!', './#/play/game/' || g.id);
  return public.lr__game_view(g);
end; $$;

create or replace function public.lr_game_list() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(public.lr__game_view(g) order by (g.turn = auth.uid()) desc, g.updated_at desc), '[]')
  from public.lr_games g
  where (g.a = auth.uid() or g.b = auth.uid()) and (g.status in ('invite', 'setup', 'active') or g.updated_at > now() - interval '3 days');
$$;

create or replace function public.lr_game_get(p_id uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select public.lr__game_view(g) from public.lr_games g where g.id = p_id and (g.a = auth.uid() or g.b = auth.uid());
$$;

-- tahové hry (šachy, piškvorky): klient pošle nový stav; p_result: null | win | draw | resign
create or replace function public.lr_game_move(p_id uuid, p_state jsonb, p_result text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); g public.lr_games; other uuid;
begin
  select * into g from public.lr_games where id = p_id for update;
  if g is null or (g.a <> me and g.b <> me) then raise exception 'forbidden'; end if;
  other := case when g.a = me then g.b else g.a end;
  if p_result = 'resign' and g.status in ('active', 'setup') then perform public.lr__game_finish(g, other); return public.lr_game_get(p_id); end if;
  if g.status <> 'active' or g.kind not in ('chess', 'ttt') or g.turn <> me then raise exception 'not_your_turn'; end if;
  update public.lr_games set state = p_state, turn = other, updated_at = now() where id = p_id returning * into g;
  if p_result = 'win' then perform public.lr__game_finish(g, me);
  elsif p_result = 'draw' then perform public.lr__game_finish(g, null);
  else perform public.lr__push(other, 'game:' || g.id, public.lr_uname(me) || ' táhl', 'Jsi na tahu.', './#/play/game/' || g.id);
  end if;
  return public.lr_game_get(p_id);
end; $$;

-- lodě: rozmístění (tajné) a střelba (vyhodnocuje server)
create or replace function public.lr_game_ships(p_id uuid, p_ships jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); g public.lr_games; side text; n int;
begin
  select * into g from public.lr_games where id = p_id for update;
  if g is null or g.kind <> 'ships' or g.status <> 'setup' or (g.a <> me and g.b <> me) then raise exception 'forbidden'; end if;
  side := case when g.a = me then 'a' else 'b' end;
  select count(*) into n from jsonb_array_elements(p_ships) s, jsonb_array_elements(s) c;
  if jsonb_array_length(p_ships) <> 5 or n <> 17 then raise exception 'bad_fleet'; end if;
  update public.lr_games set secret = secret || jsonb_build_object(side, p_ships), updated_at = now() where id = p_id returning * into g;
  if g.secret ? 'a' and g.secret ? 'b' then
    update public.lr_games set status = 'active', turn = g.a, state = jsonb_build_object('a', '[]'::jsonb, 'b', '[]'::jsonb) where id = p_id;
    perform public.lr__push(g.a, 'game:' || g.id, 'Lodě: začínáš', 'Obě flotily jsou rozmístěné – střílej!', './#/play/game/' || g.id);
  end if;
  return public.lr_game_get(p_id);
end; $$;

create or replace function public.lr_game_shot(p_id uuid, p_cell int) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); g public.lr_games; side text; opp text; other uuid; ships jsonb; shots jsonb; hit boolean := false; sunk int := -1; i int; all_hit boolean; hits int;
begin
  select * into g from public.lr_games where id = p_id for update;
  if g is null or g.kind <> 'ships' or g.status <> 'active' or g.turn <> me then raise exception 'not_your_turn'; end if;
  if p_cell < 0 or p_cell > 99 then raise exception 'bad_cell'; end if;
  side := case when g.a = me then 'a' else 'b' end; opp := case when side = 'a' then 'b' else 'a' end;
  other := case when g.a = me then g.b else g.a end;
  shots := coalesce(g.state -> side, '[]');
  if exists (select 1 from jsonb_array_elements(shots) s where (s->>'c')::int = p_cell) then raise exception 'already'; end if;
  ships := g.secret -> opp;
  for i in 0 .. jsonb_array_length(ships) - 1 loop
    if (ships -> i) @> to_jsonb(p_cell) then
      hit := true;
      select bool_and(exists (select 1 from jsonb_array_elements(shots || jsonb_build_array(jsonb_build_object('c', p_cell))) s where (s->>'c')::int = c::int))
        into all_hit from jsonb_array_elements_text(ships -> i) c;
      if all_hit then sunk := i; end if;
    end if;
  end loop;
  shots := shots || jsonb_build_array(jsonb_build_object('c', p_cell, 'h', hit, 's', case when sunk >= 0 then ships -> sunk else null end));
  update public.lr_games set state = jsonb_set(state, array[side], shots), turn = case when hit then me else other end, updated_at = now() where id = p_id returning * into g;
  select count(*) into hits from jsonb_array_elements(shots) s where (s->>'h')::boolean;
  if hits >= 17 then perform public.lr__game_finish(g, me);
  elsif not hit then perform public.lr__push(other, 'game:' || g.id, public.lr_uname(me) || ' minul', 'Jsi na tahu – střílej!', './#/play/game/' || g.id);
  end if;
  return public.lr_game_get(p_id);
end; $$;

-- skóre hry (kvíz – víc je líp, reflex – méně ms je líp)
create or replace function public.lr_game_score(p_id uuid, p_score int, p_detail jsonb default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); g public.lr_games; side text; sa int; sb int; w uuid;
begin
  select * into g from public.lr_games where id = p_id for update;
  if g is null or g.kind not in ('quiz', 'reflex') or g.status <> 'active' or (g.a <> me and g.b <> me) then raise exception 'forbidden'; end if;
  side := case when g.a = me then 'a' else 'b' end;
  if g.state ? side then raise exception 'already'; end if;
  update public.lr_games set state = state || jsonb_build_object(side, jsonb_build_object('score', p_score, 'detail', p_detail)), updated_at = now() where id = p_id returning * into g;
  if g.state ? 'a' and g.state ? 'b' then
    sa := (g.state->'a'->>'score')::int; sb := (g.state->'b'->>'score')::int;
    if sa = sb then w := null;
    elsif g.kind = 'quiz' then w := case when sa > sb then g.a else g.b end;
    else w := case when sa < sb then g.a else g.b end; end if;
    perform public.lr__game_finish(g, w);
  else
    perform public.lr__push(case when side = 'a' then g.b else g.a end, 'game:' || g.id, public.lr_uname(me) || ' dohrál', 'Teď ty – překonej ho!', './#/play/game/' || g.id);
  end if;
  return public.lr_game_get(p_id);
end; $$;

-- ---------- týdenní výzvy ----------
create or replace function public.lr__metric(p_user uuid, p_metric text, p_week date) returns int
language sql stable security definer set search_path to '' as $$
  select coalesce(case when s.stats->>'week' = p_week::text then (s.stats->'wk'->>p_metric)::int
    when s.stats->'prevWeek'->>'week' = p_week::text then (s.stats->'prevWeek'->'wk'->>p_metric)::int else 0 end, 0)
  from public.lr_social s where s.user_id = p_user;
$$;

create or replace function public.lr_chal_create(p_name text, p_kind text, p_metric text, p_target int, p_members uuid[]) returns uuid
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); cid uuid; u uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_metric not in ('xp', 'gym', 'tasks', 'habits', 'journal', 'hours', 'good') then raise exception 'bad_metric'; end if;
  insert into public.lr_challenges (kind, metric, target, name, week, created_by)
    values (p_kind, p_metric, greatest(1, p_target), left(coalesce(nullif(trim(p_name), ''), 'Výzva'), 60), date_trunc('week', (now() at time zone 'Europe/Prague')::date)::date, me) returning id into cid;
  insert into public.lr_challenge_members values (cid, me);
  foreach u in array coalesce(p_members, '{}') loop
    if u <> me and public.lr_are_friends(me, u) then
      insert into public.lr_challenge_members values (cid, u) on conflict do nothing;
      perform public.lr__push(u, 'chal:' || cid, 'Nová výzva od ' || public.lr_uname(me), p_name, './#/play');
    end if;
  end loop;
  return cid;
end; $$;

create or replace function public.lr_chal_list() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'kind', c.kind, 'metric', c.metric, 'target', c.target, 'name', c.name, 'week', c.week,
    'claimed', exists (select 1 from public.lr_coin_log l where l.user_id = auth.uid() and l.ref = 'chal:' || c.id),
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', public.lr_uname(m.user_id), 'me', m.user_id = auth.uid(),
        'color', (select s.color from public.lr_social s where s.user_id = m.user_id), 'v', public.lr__metric(m.user_id, c.metric, c.week)) order by public.lr__metric(m.user_id, c.metric, c.week) desc)
      from public.lr_challenge_members m where m.ch_id = c.id)
  ) order by c.week desc, c.created_at desc), '[]')
  from public.lr_challenges c
  where c.week >= date_trunc('week', (now() at time zone 'Europe/Prague')::date)::date - 7
    and exists (select 1 from public.lr_challenge_members m where m.ch_id = c.id and m.user_id = auth.uid());
$$;

create or replace function public.lr_chal_claim(p_id uuid) returns int
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); c record; tot int; topv int; myv int; ended boolean;
begin
  select * into c from public.lr_challenges where id = p_id;
  if c is null or not exists (select 1 from public.lr_challenge_members where ch_id = p_id and user_id = me) then raise exception 'forbidden'; end if;
  ended := c.week < date_trunc('week', (now() at time zone 'Europe/Prague')::date)::date;
  if c.kind = 'coop' then
    select sum(public.lr__metric(user_id, c.metric, c.week)) into tot from public.lr_challenge_members where ch_id = p_id;
    if tot < c.target then raise exception 'not_yet'; end if;
    return public.lr__credit(me, 80, 'Společná výzva: ' || c.name, 'chal:' || p_id);
  end if;
  myv := public.lr__metric(me, c.metric, c.week);
  select max(public.lr__metric(user_id, c.metric, c.week)) into topv from public.lr_challenge_members where ch_id = p_id and user_id <> me;
  if myv <= 0 or myv <= coalesce(topv, -1) then raise exception 'not_winner'; end if;
  if not ended and myv < c.target then raise exception 'not_yet'; end if;
  return public.lr__credit(me, 120, 'Vyhraný závod: ' || c.name, 'chal:' || p_id);
end; $$;

create or replace function public.lr_chal_leave(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  delete from public.lr_challenge_members where ch_id = p_id and user_id = auth.uid();
  delete from public.lr_challenges c where c.id = p_id and not exists (select 1 from public.lr_challenge_members where ch_id = p_id);
$$;

-- bubliny v chatu: chat vrací i vybavenou bublinu odesílatele
drop function if exists public.lr_chat_msgs_get(uuid, bigint);
create or replace function public.lr_chat_msgs_get(p_chat uuid, p_after bigint default 0)
returns table(id bigint, user_id uuid, name text, color text, body text, sys boolean, created_at timestamptz, mine boolean, bubble text)
language plpgsql security definer set search_path to '' as $$
begin
  if not public.lr_is_member(p_chat) then raise exception 'forbidden'; end if;
  update public.lr_chat_members mm set read_at = now() where mm.chat_id = p_chat and mm.user_id = auth.uid();
  return query
    select * from (
      select g.id, g.user_id, public.lr_uname(g.user_id), s.color, g.body, g.sys, g.created_at, g.user_id = auth.uid(), s.stats->'eq'->>'bubble'
      from public.lr_chat_msgs g left join public.lr_social s on s.user_id = g.user_id
      where g.chat_id = p_chat and g.id > coalesce(p_after, 0)
      order by g.id desc limit 300
    ) z order by z.id;
end; $$;

-- úklid: staré pozvánky (vrácení sázky), opuštěné hry, staré hotové hry a výzvy
create or replace function public.lr_play_cleanup() returns void
language plpgsql security definer set search_path to '' as $$
declare g public.lr_games;
begin
  for g in select * from public.lr_games where status = 'invite' and updated_at < now() - interval '3 days' loop
    update public.lr_games set status = 'declined', updated_at = now() where id = g.id;
    if g.bet > 0 then perform public.lr__credit(g.a, g.bet, 'Vrácená sázka', 'game:' || g.id || ':refund'); end if;
  end loop;
  for g in select * from public.lr_games where status in ('setup', 'active') and updated_at < now() - interval '7 days' loop
    if g.turn is not null then perform public.lr__game_finish(g, case when g.turn = g.a then g.b else g.a end);
    else perform public.lr__game_finish(g, null); end if;
  end loop;
  delete from public.lr_games where status in ('done', 'declined') and updated_at < now() - interval '14 days';
  delete from public.lr_challenges where week < now() - interval '21 days';
  delete from public.lr_coin_log where created_at < now() - interval '400 days' and ref is null;
end; $$;

do $$ declare f text; begin
  foreach f in array array['lr__wallet(uuid)','lr__credit(uuid,int,text,text,boolean)','lr__wkxp(uuid,date)','lr__push(uuid,text,text,text,text)','lr__game_finish(public.lr_games,uuid)','lr__game_view(public.lr_games)','lr__metric(uuid,text,date)','lr_play_cleanup()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['lr_wallet_get()','lr_coins_claim(text,int)','lr_shop_buy(text)','lr_shop_reward(text,int)','lr_inv_use(text)','lr_equip(text,text)','lr_game_new(text,uuid,int)','lr_game_respond(uuid,boolean)','lr_game_list()','lr_game_get(uuid)','lr_game_move(uuid,jsonb,text)','lr_game_ships(uuid,jsonb)','lr_game_shot(uuid,int)','lr_game_score(uuid,int,jsonb)','lr_chal_create(text,text,text,int,uuid[])','lr_chal_list()','lr_chal_claim(uuid)','lr_chal_leave(uuid)','lr_chat_msgs_get(uuid,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

select cron.schedule('lr-play-cleanup', '27 3 * * *', 'select public.lr_play_cleanup()');
