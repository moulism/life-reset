-- Life Reset – chaty mezi uživateli: soukromé (jen přátelé) a skupinové (přidání přes kód / odkaz nebo kamarádem).
-- Zprávy starší než 30 dní se každou noc mažou, aby se databáze neplnila.

create table if not exists public.lr_chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'group')),
  name text,
  code text unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create table if not exists public.lr_chat_members (
  chat_id uuid not null references public.lr_chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  read_at timestamptz not null default now(),
  muted boolean not null default false,
  primary key (chat_id, user_id)
);
create index if not exists lr_chat_members_user on public.lr_chat_members(user_id);
create table if not exists public.lr_chat_msgs (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.lr_chats(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  sys boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lr_chat_msgs_chat on public.lr_chat_msgs(chat_id, id);
create index if not exists lr_chat_msgs_created on public.lr_chat_msgs(created_at);

-- přímý přístup zakázán, všechno jde přes funkce níže
alter table public.lr_chats enable row level security;
alter table public.lr_chat_members enable row level security;
alter table public.lr_chat_msgs enable row level security;

create or replace function public.lr_is_member(p_chat uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.lr_chat_members where chat_id = p_chat and user_id = auth.uid());
$$;
create or replace function public.lr_uname(p_user uuid) returns text
language sql stable security definer set search_path to '' as $$
  select coalesce(nullif((select name from public.lr_social where user_id = p_user), ''), 'Uživatel');
$$;
create or replace function public.lr_are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.lr_friends where status = 'accepted' and ((a = p_a and b = p_b) or (a = p_b and b = p_a)));
$$;

-- seznam mých chatů
create or replace function public.lr_chat_list()
returns table(id uuid, kind text, name text, code text, color text, other uuid, members int, last_at timestamptz, last_body text, last_from text, last_mine boolean, unread int, muted boolean)
language sql stable security definer set search_path to '' as $$
  select c.id, c.kind,
    case when c.kind = 'dm' then public.lr_uname(o.user_id) else coalesce(nullif(c.name, ''), 'Skupina') end,
    case when c.kind = 'group' then c.code end,
    case when c.kind = 'dm' then (select s.color from public.lr_social s where s.user_id = o.user_id) end,
    o.user_id,
    (select count(*)::int from public.lr_chat_members x where x.chat_id = c.id),
    c.last_at, l.body, case when l.sys then null else public.lr_uname(l.user_id) end, l.user_id = auth.uid(),
    (select count(*)::int from public.lr_chat_msgs u where u.chat_id = c.id and u.created_at > m.read_at and u.user_id is distinct from auth.uid()),
    m.muted
  from public.lr_chat_members m
  join public.lr_chats c on c.id = m.chat_id
  left join lateral (select x.user_id from public.lr_chat_members x where c.kind = 'dm' and x.chat_id = c.id and x.user_id <> auth.uid() limit 1) o on true
  left join lateral (select g.body, g.user_id, g.sys from public.lr_chat_msgs g where g.chat_id = c.id order by g.id desc limit 1) l on true
  where m.user_id = auth.uid()
  order by c.last_at desc;
$$;

-- soukromý chat s kamarádem (najde existující nebo založí)
create or replace function public.lr_chat_dm(p_other uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if not public.lr_are_friends(me, p_other) then raise exception 'not_friend'; end if;
  select c.id into cid from public.lr_chats c
    where c.kind = 'dm'
      and exists (select 1 from public.lr_chat_members where chat_id = c.id and user_id = me)
      and exists (select 1 from public.lr_chat_members where chat_id = c.id and user_id = p_other)
    limit 1;
  if cid is null then
    insert into public.lr_chats (kind, created_by) values ('dm', me) returning id into cid;
    insert into public.lr_chat_members (chat_id, user_id) values (cid, me), (cid, p_other);
  end if;
  return cid;
end; $$;

-- nová skupina (můžeš rovnou přidat své kamarády)
create or replace function public.lr_chat_group_create(p_name text, p_members uuid[] default '{}') returns uuid
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); cid uuid; u uuid; k text;
begin
  if me is null then raise exception 'not signed in'; end if;
  loop
    k := substr(translate(upper(encode(extensions.gen_random_bytes(9), 'base64')), '+/=0O1IL', ''), 1, 6);
    exit when length(k) = 6 and not exists (select 1 from public.lr_chats where code = k);
  end loop;
  insert into public.lr_chats (kind, name, code, created_by) values ('group', left(coalesce(nullif(trim(p_name), ''), 'Skupina'), 60), k, me) returning id into cid;
  insert into public.lr_chat_members (chat_id, user_id, role) values (cid, me, 'owner');
  foreach u in array coalesce(p_members, '{}') loop
    if u <> me and public.lr_are_friends(me, u) then insert into public.lr_chat_members (chat_id, user_id) values (cid, u) on conflict do nothing; end if;
  end loop;
  insert into public.lr_chat_msgs (chat_id, user_id, body, sys) values (cid, me, public.lr_uname(me) || ' založil(a) skupinu', true);
  return cid;
end; $$;

-- připojení do skupiny kódem / odkazem (nemusíte být přátelé)
create or replace function public.lr_chat_join(p_code text) returns uuid
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select id into cid from public.lr_chats where kind = 'group' and code = upper(trim(p_code));
  if cid is null then raise exception 'not_found'; end if;
  if not public.lr_is_member(cid) then
    insert into public.lr_chat_members (chat_id, user_id) values (cid, me);
    insert into public.lr_chat_msgs (chat_id, user_id, body, sys) values (cid, me, public.lr_uname(me) || ' se připojil(a)', true);
    update public.lr_chats set last_at = now() where id = cid;
  end if;
  return cid;
end; $$;

-- člen skupiny přidá svého kamaráda
create or replace function public.lr_chat_add(p_chat uuid, p_user uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid();
begin
  if not public.lr_is_member(p_chat) or not exists (select 1 from public.lr_chats where id = p_chat and kind = 'group') then raise exception 'forbidden'; end if;
  if not public.lr_are_friends(me, p_user) then raise exception 'not_friend'; end if;
  insert into public.lr_chat_members (chat_id, user_id) values (p_chat, p_user) on conflict do nothing;
  if found then
    insert into public.lr_chat_msgs (chat_id, user_id, body, sys) values (p_chat, me, public.lr_uname(me) || ' přidal(a) ' || public.lr_uname(p_user), true);
    update public.lr_chats set last_at = now() where id = p_chat;
  end if;
  return 'ok';
end; $$;

create or replace function public.lr_chat_leave(p_chat uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); k text;
begin
  select kind into k from public.lr_chats where id = p_chat;
  delete from public.lr_chat_members where chat_id = p_chat and user_id = me;
  if k = 'dm' or not exists (select 1 from public.lr_chat_members where chat_id = p_chat) then
    delete from public.lr_chats where id = p_chat;
  else
    insert into public.lr_chat_msgs (chat_id, user_id, body, sys) values (p_chat, me, public.lr_uname(me) || ' opustil(a) skupinu', true);
  end if;
  return 'ok';
end; $$;

create or replace function public.lr_chat_update(p_chat uuid, p_name text default null, p_muted boolean default null) returns text
language plpgsql security definer set search_path to '' as $$
begin
  if not public.lr_is_member(p_chat) then raise exception 'forbidden'; end if;
  if p_name is not null and nullif(trim(p_name), '') is not null then
    update public.lr_chats set name = left(trim(p_name), 60) where id = p_chat and kind = 'group';
  end if;
  if p_muted is not null then update public.lr_chat_members set muted = p_muted where chat_id = p_chat and user_id = auth.uid(); end if;
  return 'ok';
end; $$;

create or replace function public.lr_chat_members_list(p_chat uuid)
returns table(user_id uuid, name text, color text, role text, me boolean, friend boolean)
language sql stable security definer set search_path to '' as $$
  select m.user_id, public.lr_uname(m.user_id), s.color, m.role, m.user_id = auth.uid(), public.lr_are_friends(auth.uid(), m.user_id)
  from public.lr_chat_members m left join public.lr_social s on s.user_id = m.user_id
  where m.chat_id = p_chat and public.lr_is_member(p_chat)
  order by m.joined_at;
$$;

-- zprávy (po id) + označí chat jako přečtený
create or replace function public.lr_chat_msgs_get(p_chat uuid, p_after bigint default 0)
returns table(id bigint, user_id uuid, name text, color text, body text, sys boolean, created_at timestamptz, mine boolean)
language plpgsql security definer set search_path to '' as $$
begin
  if not public.lr_is_member(p_chat) then raise exception 'forbidden'; end if;
  update public.lr_chat_members mm set read_at = now() where mm.chat_id = p_chat and mm.user_id = auth.uid();
  return query
    select * from (
      select g.id, g.user_id, public.lr_uname(g.user_id), s.color, g.body, g.sys, g.created_at, g.user_id = auth.uid()
      from public.lr_chat_msgs g left join public.lr_social s on s.user_id = g.user_id
      where g.chat_id = p_chat and g.id > coalesce(p_after, 0)
      order by g.id desc limit 300
    ) z order by z.id;
end; $$;

create or replace function public.lr_chat_send(p_chat uuid, p_body text) returns bigint
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); mid bigint; c record; t text;
begin
  if not public.lr_is_member(p_chat) then raise exception 'forbidden'; end if;
  t := left(trim(coalesce(p_body, '')), 2000);
  if t = '' then raise exception 'empty'; end if;
  insert into public.lr_chat_msgs (chat_id, user_id, body) values (p_chat, me, t) returning id into mid;
  update public.lr_chats set last_at = now() where id = p_chat returning kind, name into c;
  update public.lr_chat_members set read_at = now() where chat_id = p_chat and user_id = me;
  -- upozornění ostatním (max. jedno za minutu na chat)
  insert into public.lr_push_queue (id, user_id, at, title, body, url)
    select m.user_id || ':chat:' || p_chat || ':' || to_char(now(), 'YYYYMMDDHH24MI'), m.user_id, now(),
      case when c.kind = 'group' then coalesce(nullif(c.name, ''), 'Skupina') else public.lr_uname(me) end,
      left(case when c.kind = 'group' then public.lr_uname(me) || ': ' else '' end || t, 140),
      './#/chat/' || p_chat
    from public.lr_chat_members m where m.chat_id = p_chat and m.user_id <> me and not m.muted
    on conflict (id) do nothing;
  return mid;
end; $$;

create or replace function public.lr_chat_unread() returns int
language sql stable security definer set search_path to '' as $$
  select coalesce(sum((select count(*) from public.lr_chat_msgs u where u.chat_id = m.chat_id and u.created_at > m.read_at and u.user_id is distinct from auth.uid())), 0)::int
  from public.lr_chat_members m where m.user_id = auth.uid();
$$;

-- úklid: zprávy starší 30 dní, prázdné skupiny bez zpráv 60 dní
create or replace function public.lr_chat_cleanup() returns void
language sql security definer set search_path to '' as $$
  delete from public.lr_chat_msgs where created_at < now() - interval '30 days';
  delete from public.lr_chats c where c.last_at < now() - interval '60 days' and not exists (select 1 from public.lr_chat_msgs where chat_id = c.id);
$$;

revoke all on function public.lr_chat_cleanup() from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['lr_chat_list()','lr_chat_dm(uuid)','lr_chat_group_create(text,uuid[])','lr_chat_join(text)','lr_chat_add(uuid,uuid)','lr_chat_leave(uuid)','lr_chat_update(uuid,text,boolean)','lr_chat_members_list(uuid)','lr_chat_msgs_get(uuid,bigint)','lr_chat_send(uuid,text)','lr_chat_unread()','lr_is_member(uuid)','lr_uname(uuid)','lr_are_friends(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

select cron.schedule('lr-chat-cleanup', '17 3 * * *', 'select public.lr_chat_cleanup()');
