\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','a@example.com'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','b@example.com');
create or replace function pg_temp.ok(c boolean, n text) returns void language plpgsql as $$ begin if not c then raise exception 'FAIL: %', n; end if; raise notice 'ok - %', n; end $$;

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
-- 새 문서 (base 0) → 버전 1
select pg_temp.ok((put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger',null,'ledger','{"ver":2,"pays":[1,2,3]}',0)->>'version')::int=1,'새 설정 문서 v1');
-- 최신 버전 기준으로 저장 → v2
select pg_temp.ok((put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger',null,'ledger','{"ver":2,"pays":[1,2,3,4]}',1)->>'version')::int=2,'v1 기준 저장 → v2');
-- 오래된 탭(v1 기준)이 덮어쓰기 시도 → 거절, 서버 내용 유지
select pg_temp.ok((put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger',null,'ledger','{"ver":2,"pays":[]}',1)->>'ok')::boolean=false,'오래된 버전 덮어쓰기 거절');
select pg_temp.ok((select jsonb_array_length(data->'pays') from app_docs where doc_id='ledger')=4,'거절 뒤에도 설정 4개 유지');
-- 거래 저장·삭제(표시만)
select put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger/entries/e1','data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger/entries','e1','{"amount":1000}',0);
select pg_temp.ok((put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger/entries/e1','data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/ledger/entries','e1',null,1,true)->>'version')::int=2,'거래 삭제 = deleted 표시');
select pg_temp.ok((select deleted and data is null from app_docs where doc_id='e1'),'삭제된 거래는 내용 비움');
-- 남의 경로에 쓰기 → 거절
do $$ begin perform put_doc('data/users/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/ledger',null,'ledger','{}',0); raise exception 'FAIL: 남의 경로 저장됨'; exception when insufficient_privilege then raise notice 'ok - 남의 경로 쓰기 거절'; end $$;
do $$ begin perform put_doc('data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/../bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/ledger',null,'x','{}',0); raise exception 'FAIL: .. 경로'; exception when insufficient_privilege then raise notice 'ok - .. 경로 거절'; end $$;
-- 표에 직접 쓰기 → 거절
do $$ begin insert into app_docs(user_id,path,doc_id,data) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','data/users/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/x','x','{}'); raise exception 'FAIL: 직접 INSERT'; exception when insufficient_privilege then raise notice 'ok - 직접 INSERT 거절'; end $$;
do $$ begin update app_docs set version=99; raise exception 'FAIL: 직접 UPDATE'; exception when insufficient_privilege then raise notice 'ok - 직접 UPDATE 거절'; end $$;

-- 사용자 B: A의 행이 보이지 않음
set request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select pg_temp.ok((select count(*) from app_docs)=0,'B에게 A의 문서 0건');
select put_doc('data/users/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/ledger',null,'ledger','{"ver":2}',0);
select pg_temp.ok((select count(*) from app_docs)=1,'B는 자기 문서 1건만');
-- 로그인 안 함
reset request.jwt.claim.sub;
do $$ begin perform put_doc('data/users/x/ledger',null,'ledger','{}',0); raise exception 'FAIL: 비로그인 저장'; exception when invalid_authorization_specification then raise notice 'ok - 비로그인 저장 거절'; end $$;
select pg_temp.ok((select count(*) from app_docs)=0,'비로그인은 0건');
reset role;
set role anon;
do $$ begin perform 1 from app_docs; raise exception 'FAIL: anon 읽기'; exception when insufficient_privilege then raise notice 'ok - anon 표 읽기 거절'; end $$;
do $$ begin perform put_doc('data/users/x/ledger',null,'ledger','{}',0); raise exception 'FAIL: anon 실행'; exception when insufficient_privilege then raise notice 'ok - anon 함수 실행 거절'; end $$;
reset role;

-- 종목 동기화
set role authenticated; set request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.ok(sync_my_symbols('[{"symbol":"AAPL","market":"NASDAQ"},{"symbol":"005930","market":"KRX"},{"symbol":"bad sym;","market":"KRX"}]')=2,'종목 2개 저장, 이상한 코드 제외');
do $$ begin perform 1 from symbols_to_fetch; raise exception 'FAIL: 사용자 전체목록 읽기'; exception when insufficient_privilege then raise notice 'ok - 전체 종목 목록은 사용자에게 안 보임'; end $$;
reset role;
set role service_role;
select pg_temp.ok((select count(*) from symbols_to_fetch)=2,'예약 작업은 전체 목록 2개 읽음');
reset role;
\echo ALL SQL TESTS PASSED
