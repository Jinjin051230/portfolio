-- 고치기 2: 내가 정하는 아이디 (겹치면 못 씀)
-- 사용법: Supabase → SQL Editor → New query → 이 파일 전체 붙여 넣고 Run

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
