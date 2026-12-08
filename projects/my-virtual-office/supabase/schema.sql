-- =====================================================================
-- My Virtual Office · Supabase 데이터베이스
-- 사용법: Supabase → SQL Editor → New query → 이 파일 전체를 붙여 넣고 Run
--        (맨 아래 "소유자 Gmail" 한 줄만 내 Gmail 로 바꿔서 실행)
--
-- 누가 무엇을 할 수 있나
--   유령 (로그인 안 함)        : 공지 읽기만
--   승인 대기 (로그인 + 신청)  : 공지 읽기, 내 신청 상태 보기
--   캐릭터 (승인됨)            : 그룹 만들기/들어가기, 그룹 챗, 내 방 기록, 방 공유 설정
--   소유자 (내 Gmail)          : 위 전부 + 승인/거절/차단, 공지 쓰기
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 설정: 소유자 Gmail (한 줄짜리 표)
-- ---------------------------------------------------------------------
create table if not exists app_settings (
  id boolean primary key default true check (id), -- 항상 한 줄
  owner_email text not null
);
alter table app_settings enable row level security;
-- 아무도 직접 못 읽음 (아래 함수로만 확인)

-- ---------------------------------------------------------------------
-- 사람: 로그인한 모든 사람의 상태
-- ---------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  -- pending: 승인 대기 · active: 캐릭터 · suspended: 일시 정지 · blocked: 차단 · rejected: 거절
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended', 'blocked', 'rejected')),
  is_owner boolean not null default false,
  expires_at date,                -- 접근 기한 (없으면 무기한)
  approved_at timestamptz,
  rejected_at timestamptz,
  rejected_from text check (rejected_from in ('application', 'member')),
  avatar jsonb,                   -- 캐릭터 모양 (다른 기기에서도 같은 캐릭터)
  created_at timestamptz not null default now()
);
alter table profiles enable row level security;

-- 소유자인가? (내 Gmail 로 로그인했는지)
create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from app_settings s
    where lower(s.owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

-- 캐릭터인가? (승인됨 + 기한 안 지남) — 소유자도 캐릭터
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select is_owner() or exists (
    select 1 from profiles p
    where p.id = auth.uid() and p.status = 'active'
      and (p.expires_at is null or p.expires_at >= current_date)
  )
$$;

-- 처음 로그인하면 자동으로 사람 목록에 추가 (소유자 Gmail 이면 바로 소유자)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  owner boolean := exists (select 1 from app_settings s where lower(s.owner_email) = lower(new.email));
begin
  insert into profiles (id, email, name, status, is_owner, approved_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when owner then 'active' else 'pending' end,
    owner,
    case when owner then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- 소유자가 아니면 상태 · 소유자 여부 · 기한은 못 바꿈 (이름 · 캐릭터 모양만 바꿀 수 있음)
create or replace function guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then
    new.status := old.status;
    new.is_owner := old.is_owner;
    new.expires_at := old.expires_at;
    new.approved_at := old.approved_at;
    new.rejected_at := old.rejected_at;
    new.rejected_from := old.rejected_from;
    new.email := old.email;
  end if;
  new.is_owner := old.is_owner; -- 소유자 여부는 Gmail 로만 정해짐
  return new;
end $$;
drop trigger if exists profiles_guard on profiles;
create trigger profiles_guard before update on profiles
  for each row execute function guard_profile();

drop policy if exists "내 정보 읽기" on profiles;
create policy "내 정보 읽기" on profiles for select using (id = auth.uid());
drop policy if exists "캐릭터끼리 이름·모양 보기" on profiles;
create policy "캐릭터끼리 이름·모양 보기" on profiles for select using (is_member() and status = 'active');
drop policy if exists "소유자는 모두 보기" on profiles;
create policy "소유자는 모두 보기" on profiles for select using (is_owner());
drop policy if exists "내 이름·모양 고치기" on profiles;
create policy "내 이름·모양 고치기" on profiles for update using (id = auth.uid());
drop policy if exists "소유자가 승인·거절·차단" on profiles;
create policy "소유자가 승인·거절·차단" on profiles for update using (is_owner());
drop policy if exists "소유자가 기록 삭제" on profiles;
create policy "소유자가 기록 삭제" on profiles for delete using (is_owner());

-- ---------------------------------------------------------------------
-- Lounge 공지 — 모두 읽기, 소유자만 쓰기
-- ---------------------------------------------------------------------
create table if not exists notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
alter table notices enable row level security;
drop policy if exists "모두 공지 읽기" on notices;
create policy "모두 공지 읽기" on notices for select using (true);
drop policy if exists "소유자만 공지 쓰기" on notices;
create policy "소유자만 공지 쓰기" on notices for all using (is_owner()) with check (is_owner());

-- ---------------------------------------------------------------------
-- 활동 기록 (승인 · 거절 등) — 소유자만
-- ---------------------------------------------------------------------
create table if not exists activity_log (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  created_at timestamptz not null default now()
);
alter table activity_log enable row level security;
drop policy if exists "소유자만 기록" on activity_log;
create policy "소유자만 기록" on activity_log for all using (is_owner()) with check (is_owner());

-- ---------------------------------------------------------------------
-- Meeting Room 그룹 (최대 6명) — 캐릭터만
-- ---------------------------------------------------------------------
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  host_id uuid not null references profiles (id) on delete cascade,
  has_pass boolean not null default false,
  created_at timestamptz not null default now()
);
-- 그룹 암호는 따로 (아무도 못 읽음, 함수 안에서만 확인)
create table if not exists group_secrets (
  group_id uuid primary key references groups (id) on delete cascade,
  pass_hash text not null
);
create table if not exists group_members (
  group_id uuid not null references groups (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  name text not null,
  seat int not null check (seat between 0 and 5),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id),
  unique (group_id, seat),
  unique (user_id) -- 한 사람은 한 그룹에만
);
create table if not exists group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups (id) on delete cascade,
  user_id uuid references profiles (id) on delete set null, -- null = 시스템 메시지
  name text not null default '',
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
-- 그룹별 Meeting Room 공간 (회의 안건 · 보드 · 파일 목록)
create table if not exists group_space (
  group_id uuid primary key references groups (id) on delete cascade,
  data jsonb not null default '{"posts":[],"files":[],"agenda":[]}',
  updated_at timestamptz not null default now()
);
alter table groups enable row level security;
alter table group_secrets enable row level security;
alter table group_members enable row level security;
alter table group_messages enable row level security;
alter table group_space enable row level security;

create or replace function in_group(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members m where m.group_id = gid and m.user_id = auth.uid())
$$;

drop policy if exists "캐릭터는 그룹 목록 보기" on groups;
create policy "캐릭터는 그룹 목록 보기" on groups for select using (is_member());
drop policy if exists "캐릭터는 그룹 자리 보기" on group_members;
create policy "캐릭터는 그룹 자리 보기" on group_members for select using (is_member());
drop policy if exists "그룹 사람만 메시지 읽기" on group_messages;
create policy "그룹 사람만 메시지 읽기" on group_messages for select using (in_group(group_id));
drop policy if exists "그룹 사람만 메시지 쓰기" on group_messages;
create policy "그룹 사람만 메시지 쓰기" on group_messages for insert
  with check (in_group(group_id) and user_id = auth.uid() and is_member());
drop policy if exists "그룹 사람만 공간 읽기" on group_space;
create policy "그룹 사람만 공간 읽기" on group_space for select using (in_group(group_id));
drop policy if exists "그룹 사람만 공간 고치기" on group_space;
create policy "그룹 사람만 공간 고치기" on group_space for update using (in_group(group_id) and is_member());
-- 그룹 만들기 · 들어가기 · 나가기 · 암호는 아래 함수로만 (규칙을 서버에서 확인)

create or replace function my_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select name from profiles where id = auth.uid()), '')
$$;

create or replace function create_group(p_name text, p_pass text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if not is_member() then raise exception '캐릭터만 그룹을 만들 수 있어요'; end if;
  if exists (select 1 from group_members where user_id = auth.uid()) then raise exception '이미 그룹에 들어가 있어요'; end if;
  insert into groups (name, host_id, has_pass) values (trim(p_name), auth.uid(), coalesce(p_pass, '') <> '') returning id into gid;
  if coalesce(p_pass, '') <> '' then
    insert into group_secrets values (gid, extensions.crypt(p_pass, extensions.gen_salt('bf')));
  end if;
  insert into group_members (group_id, user_id, name, seat) values (gid, auth.uid(), my_name(), 0);
  insert into group_space (group_id) values (gid);
  return gid;
end $$;

create or replace function join_group(p_group uuid, p_pass text default null) returns int
language plpgsql security definer set search_path = public as $$
declare s int; h text;
begin
  if not is_member() then raise exception '캐릭터만 그룹에 들어갈 수 있어요'; end if;
  if exists (select 1 from group_members where user_id = auth.uid()) then raise exception '이미 그룹에 들어가 있어요'; end if;
  select pass_hash into h from group_secrets where group_id = p_group;
  if h is not null and h <> extensions.crypt(coalesce(p_pass, ''), h) then raise exception '암호가 달라요'; end if;
  select min(x) into s from generate_series(0, 5) x where x not in (select seat from group_members where group_id = p_group);
  if s is null then raise exception '자리가 꽉 찼어요 (6명)'; end if;
  insert into group_members (group_id, user_id, name, seat) values (p_group, auth.uid(), my_name(), s);
  insert into group_messages (group_id, name, text) values (p_group, '', my_name() || '님이 들어왔어요');
  return s;
end $$;

create or replace function leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare next_host uuid;
begin
  delete from group_members where group_id = p_group and user_id = auth.uid();
  if not exists (select 1 from group_members where group_id = p_group) then
    delete from groups where id = p_group; -- 마지막 사람이 나가면 그룹 정리
    return;
  end if;
  insert into group_messages (group_id, name, text) values (p_group, '', my_name() || '님이 나갔어요');
  if (select host_id from groups where id = p_group) = auth.uid() then
    select user_id into next_host from group_members where group_id = p_group order by seat limit 1;
    update groups set host_id = next_host where id = p_group;
  end if;
end $$;

create or replace function set_group_pass(p_group uuid, p_pass text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select host_id from groups where id = p_group) is distinct from auth.uid() then raise exception '방장만 암호를 바꿀 수 있어요'; end if;
  delete from group_secrets where group_id = p_group;
  if coalesce(p_pass, '') <> '' then
    insert into group_secrets values (p_group, extensions.crypt(p_pass, extensions.gen_salt('bf')));
  end if;
  update groups set has_pass = coalesce(p_pass, '') <> '' where id = p_group;
end $$;

-- ---------------------------------------------------------------------
-- 내 방 기록 (노트 · 과목 · 책 · 성과 …) — 방마다 한 덩어리 JSON
-- 나만 쓰고, 내가 공유한 방은 다른 캐릭터가 읽기만
-- ---------------------------------------------------------------------
create table if not exists room_shares (
  user_id uuid not null references profiles (id) on delete cascade,
  room_id text not null,
  primary key (user_id, room_id)
);
create table if not exists user_data (
  user_id uuid not null references profiles (id) on delete cascade,
  key text not null,            -- 예: mvo-library, mvo-room-creative
  room_id text,                 -- 이 기록이 속한 방 (공유 확인용)
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table room_shares enable row level security;
alter table user_data enable row level security;
drop policy if exists "캐릭터는 공유 설정 보기" on room_shares;
create policy "캐릭터는 공유 설정 보기" on room_shares for select using (is_member());
drop policy if exists "내 공유 설정 고치기" on room_shares;
create policy "내 공유 설정 고치기" on room_shares for all using (user_id = auth.uid() and is_member()) with check (user_id = auth.uid() and is_member());
drop policy if exists "내 기록은 내가" on user_data;
create policy "내 기록은 내가" on user_data for all using (user_id = auth.uid() and is_member()) with check (user_id = auth.uid() and is_member());
drop policy if exists "공유한 방 기록은 캐릭터가 읽기" on user_data;
create policy "공유한 방 기록은 캐릭터가 읽기" on user_data for select using (
  is_member() and room_id is not null
  and exists (select 1 from room_shares s where s.user_id = user_data.user_id and s.room_id = user_data.room_id)
);

-- ---------------------------------------------------------------------
-- 아이디 (겹치면 못 씀)
-- ---------------------------------------------------------------------
alter table profiles add column if not exists username text;

-- 대소문자 무시하고 하나만 (Yunjin = yunjin)
create unique index if not exists profiles_username_unique on profiles (lower(username));

-- 2~16자, 한글 · 영문 · 숫자 · _ . 만
alter table profiles drop constraint if exists username_format;
alter table profiles add constraint username_format
  check (username is null or username ~ '^[A-Za-z0-9가-힣_.]{2,16}$');

-- 쓸 수 있는 아이디인가? (입력하는 동안 확인용 — 다른 사람 정보는 안 보여 줌)
create or replace function username_available(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from profiles
    where lower(username) = lower(trim(p_name))
      and id is distinct from auth.uid()
  )
$$;

-- 내 아이디 정하기 / 바꾸기
create or replace function claim_username(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare n text := trim(p_name);
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if n !~ '^[A-Za-z0-9가-힣_.]{2,16}$' then
    raise exception '아이디는 2~16자, 한글 · 영문 · 숫자 · _ . 만 쓸 수 있어요';
  end if;
  if not username_available(n) then raise exception '이미 있는 아이디예요'; end if;
  update profiles set username = n, name = n where id = auth.uid();
  -- 들어가 있는 그룹의 내 이름도 같이
  update group_members set name = n where user_id = auth.uid();
  return n;
exception when unique_violation then
  raise exception '이미 있는 아이디예요';
end $$;

-- 그룹 · 챗에 쓰는 내 이름 = 아이디
create or replace function my_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(username, ''), name) from profiles where id = auth.uid()), '')
$$;

-- ---------------------------------------------------------------------
-- 실시간 (다른 사람이 바꾸면 바로 보이게)
-- 접속자 · 캐릭터 위치는 표 없이 Realtime Presence 채널로
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['notices', 'profiles', 'groups', 'group_members', 'group_messages', 'group_space', 'room_shares'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- ✏️ 소유자 Gmail — 아래 주소를 내 Gmail 로 바꾸고 실행
-- ---------------------------------------------------------------------
insert into app_settings (owner_email) values ('YOUR_GMAIL@gmail.com')
on conflict (id) do update set owner_email = excluded.owner_email;
