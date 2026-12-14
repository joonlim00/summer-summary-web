\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
-- 건의사항 보관함 (supabase/03_feedback.sql) 규칙 검사 — app_docs_test.sql 뒤에 실행 (auth.users에 A·B가 있음)
create or replace function pg_temp.ok(c boolean, n text) returns void language plpgsql as $$ begin if not c then raise exception 'FAIL: %', n; end if; raise notice 'ok - %', n; end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.ok((submit_feedback('idea','제목','내용입니다',null,'setup',true)->>'ok')::boolean,'A 건의사항 저장');
select pg_temp.ok((select user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and emailed and page='setup' from feedback order by id desc limit 1),'본인 이름·메일 여부 저장');
select pg_temp.ok((submit_feedback('weird','','  둘째 내용  ')->>'ok')::boolean,'이상한 유형·빈 제목도 정리해서 저장');
select pg_temp.ok((select kind='other' and title='(제목 없음)' and message='둘째 내용' from feedback order by id desc limit 1),'유형 기타 · 제목 기본값 · 앞뒤 공백 정리');
-- 직접 쓰기 → 거절
do $$ begin insert into feedback(user_id,kind,title,message) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bug','x','y'); raise exception 'FAIL: 직접 INSERT'; exception when insufficient_privilege then raise notice 'ok - 직접 INSERT 거절'; end $$;
do $$ begin update feedback set emailed=false; raise exception 'FAIL: 직접 UPDATE'; exception when insufficient_privilege then raise notice 'ok - 직접 UPDATE 거절'; end $$;
-- 10분에 5건까지
select submit_feedback('bug','t','내용 3'); select submit_feedback('bug','t','내용 4'); select submit_feedback('bug','t','내용 5');
select pg_temp.ok((submit_feedback('bug','t','내용 6')->>'error')='rate_limited','10분에 6번째는 거절');
select pg_temp.ok((select count(*) from feedback)=5,'A에게 자기 건의사항 5건만 보임');
-- 사용자 B: A의 건의사항이 보이지 않음
set request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select pg_temp.ok((select count(*) from feedback)=0,'B에게 A의 건의사항 0건');
select pg_temp.ok((submit_feedback('question','B 질문','B 내용입니다')->>'ok')::boolean,'B도 자기 이름으로 저장');
-- 로그인 안 한 사람(anon): 함수 실행 불가
reset role; set role anon; reset request.jwt.claim.sub;
do $$ begin perform submit_feedback('bug','x','내용입니다'); raise exception 'FAIL: anon 저장됨'; exception when insufficient_privilege then raise notice 'ok - 로그인 없이 저장 거절'; end $$;
do $$ begin perform count(*) from feedback; raise exception 'FAIL: anon 읽기'; exception when insufficient_privilege then raise notice 'ok - 로그인 없이 읽기 거절'; end $$;
reset role;
