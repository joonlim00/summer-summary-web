-- Summer Summary. 웹 버전 · 건의사항 보관함
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 앱의 '건의사항 보내기'는 /api/feedback 서버 함수를 거쳐
--   1) 메일 API 키(RESEND_API_KEY)와 받는 주소(FEEDBACK_TO_EMAIL)가 있으면 내 메일로 보내고
--   2) 이 표에도 남깁니다. 메일 키를 넣기 전에 온 건의사항도 사라지지 않아요.
-- 보관된 건의사항은 Supabase → Table Editor → feedback 에서 볼 수 있어요.
-- 보안
--   · 쓰기는 submit_feedback() 함수로만 합니다(표에 직접 INSERT/UPDATE/DELETE 권한 없음).
--   · 로그인한 사용자 본인 이름으로만 저장되고, 10분에 5건까지만 받습니다.
--   · 사용자는 자기가 보낸 건의사항만 읽을 수 있습니다. 다른 사람 것은 보이지 않습니다.

create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  kind       text        not null check (kind in ('bug', 'idea', 'question', 'other')),
  title      text        not null check (char_length(title) between 1 and 80),
  message    text        not null check (char_length(message) between 1 and 3000),
  contact    text        check (contact is null or char_length(contact) <= 120),
  page       text        check (page is null or char_length(page) <= 30),
  emailed    boolean     not null default false,
  created_at timestamptz not null default now()
);
create index if not exists feedback_user_created on public.feedback (user_id, created_at);

alter table public.feedback enable row level security;
drop policy if exists "read own feedback" on public.feedback;
create policy "read own feedback" on public.feedback for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete, truncate on public.feedback from anon, authenticated;
revoke all on public.feedback from anon;
grant select on public.feedback to authenticated;

create or replace function public.submit_feedback(
  p_kind text, p_title text, p_message text,
  p_contact text default null, p_page text default null, p_emailed boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  recent int;
  new_id bigint;
begin
  if uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('feedback|' || uid::text, 0));
  select count(*) into recent from public.feedback where user_id = uid and created_at > now() - interval '10 minutes';
  if recent >= 5 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.feedback (user_id, kind, title, message, contact, page, emailed)
  values (uid,
          case when p_kind in ('bug', 'idea', 'question', 'other') then p_kind else 'other' end,
          left(coalesce(nullif(btrim(p_title), ''), '(제목 없음)'), 80),
          left(btrim(p_message), 3000),
          nullif(left(btrim(coalesce(p_contact, '')), 120), ''),
          nullif(left(btrim(coalesce(p_page, '')), 30), ''),
          coalesce(p_emailed, false))
  returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

revoke all on function public.submit_feedback(text, text, text, text, text, boolean) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text, text, boolean) to authenticated;
