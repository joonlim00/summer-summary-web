-- Summer Summary. 웹 버전 · 가계부 저장소
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 앱 화면은 Claude 아티팩트 버전과 같은 코드를 쓰고, 저장만 이 표 하나로 바뀝니다.
--   data/users/<내 id>/ledger                 → 설정 문서 (카테고리·결제수단·자산 설정 …)
--   data/users/<내 id>/ledger/entries/<id>    → 거래 1건
--   data/users/<내 id>/ledger/months/<YYYY-MM> → 달별 예산·복지 기록
-- 보안
--   · RLS: 로그인한 사용자는 자기 user_id 행만 읽을 수 있고, 다른 사람의 행은 존재 자체가 보이지 않습니다.
--   · 쓰기는 put_doc() 함수로만 합니다(표에 직접 INSERT/UPDATE/DELETE 권한 없음).
--   · put_doc()은 "내가 마지막으로 본 버전"을 함께 받아, 그사이 다른 기기에서 바뀌었으면 덮어쓰지 않고 거절합니다.
--     오래 열어 둔 탭이 최신 설정을 옛 내용으로 덮어쓰는 사고를 막기 위한 장치입니다.
--   · 삭제는 행을 지우지 않고 deleted=true로 표시합니다(실시간 동기화가 RLS 안에서 동작하도록).

create table if not exists public.app_docs (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  path       text        not null,
  parent     text,                       -- 모음 경로 (설정 문서는 null)
  doc_id     text        not null,
  data       jsonb,
  version    bigint      not null default 1,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, path),
  constraint app_docs_path_owner check (path like 'data/users/' || user_id::text || '/%'),
  constraint app_docs_size check (data is null or octet_length(data::text) <= 2000000)
);
create index if not exists app_docs_parent on public.app_docs (user_id, parent);
create index if not exists app_docs_updated on public.app_docs (user_id, updated_at);

alter table public.app_docs enable row level security;
alter table public.app_docs replica identity full;

drop policy if exists "read own docs" on public.app_docs;
create policy "read own docs" on public.app_docs for select to authenticated using (user_id = auth.uid());
-- INSERT/UPDATE/DELETE 정책은 일부러 만들지 않습니다 → 직접 쓰기는 모두 거절, put_doc()만 허용
revoke insert, update, delete, truncate on public.app_docs from anon, authenticated;
revoke all on public.app_docs from anon;
grant select on public.app_docs to authenticated;

create or replace function public.put_doc(
  p_path text, p_parent text, p_doc_id text, p_data jsonb,
  p_base bigint default null,      -- 내가 마지막으로 본 버전 (0 = 아직 없던 문서, null = 확인 안 함)
  p_deleted boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cur public.app_docs%rowtype;
  nv bigint;
begin
  if uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_path is null or p_path not like 'data/users/' || uid::text || '/%' or p_path like '%..%' then
    raise exception 'bad_path' using errcode = '42501';
  end if;
  if p_data is not null and octet_length(p_data::text) > 2000000 then
    raise exception 'quota_exceeded' using errcode = '54000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || '|' || p_path, 0));
  select * into cur from public.app_docs where user_id = uid and path = p_path;
  if found then
    if p_base is not null and cur.version <> p_base then
      return jsonb_build_object('ok', false, 'version', cur.version, 'data', cur.data, 'deleted', cur.deleted);
    end if;
    nv := cur.version + 1;
    update public.app_docs
       set data = case when p_deleted then null else p_data end, deleted = p_deleted,
           version = nv, updated_at = now(), parent = p_parent, doc_id = p_doc_id
     where user_id = uid and path = p_path;
  else
    if p_base is not null and p_base <> 0 then
      return jsonb_build_object('ok', false, 'version', 0, 'data', null, 'deleted', true);
    end if;
    if p_deleted then return jsonb_build_object('ok', true, 'version', 0); end if;
    nv := 1;
    insert into public.app_docs (user_id, path, parent, doc_id, data, version)
    values (uid, p_path, p_parent, p_doc_id, p_data, nv);
  end if;
  return jsonb_build_object('ok', true, 'version', nv);
end $$;

revoke all on function public.put_doc(text, text, text, jsonb, bigint, boolean) from public, anon;
grant execute on function public.put_doc(text, text, text, jsonb, bigint, boolean) to authenticated;

-- 실시간 동기화 (다른 기기·탭에서 바뀐 내용 바로 반영). 이미 추가돼 있으면 건너뜁니다.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_docs') then
    alter publication supabase_realtime add table public.app_docs;
  end if;
end $$;
