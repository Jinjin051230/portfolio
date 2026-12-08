-- 고치기 3: 파일 저장소 (방에 올린 PDF · 이미지 → 다른 기기에서도 열림)
-- 사용법: Supabase → SQL Editor → New query → 이 파일 전체 붙여 넣고 Run
--
-- 'files' 저장소: files/<올린 사람 id>/<파일 id>
--   올리기 · 지우기: 승인된 캐릭터가 자기 폴더에만
--   열기: 승인된 캐릭터 (그룹 Meeting Room 에 올린 파일을 같은 그룹 사람도 열 수 있게)

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 20971520) -- 파일 하나 최대 20MB
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "캐릭터는 내 폴더에 파일 올리기" on storage.objects;
create policy "캐릭터는 내 폴더에 파일 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text and public.is_member());

drop policy if exists "내 파일 바꾸기" on storage.objects;
create policy "내 파일 바꾸기" on storage.objects for update to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "내 파일 지우기" on storage.objects;
create policy "내 파일 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "캐릭터는 파일 열기" on storage.objects;
create policy "캐릭터는 파일 열기" on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.is_member());
