-- 고치기 1: 그룹 암호 함수 (gen_salt · crypt 는 Supabase 에서 extensions 스키마에 있음)
-- 사용법: Supabase → SQL Editor → New query → 이 파일 전체 붙여 넣고 Run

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
