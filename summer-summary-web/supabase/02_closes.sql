-- Summer Summary. · 평일 1일 1회 종가 저장용 Supabase 스키마
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다(IF NOT EXISTS).
-- 이 스키마에는 계좌번호·카드번호·보유 수량·매입가를 넣지 않습니다. 종목 코드와 종가만 저장합니다.

-- 1) 예약 작업이 조회할 종목 (앱의 '예약 작업용 종목 목록'을 붙여 넣는 표)
create table if not exists public.tracked_symbols (
  symbol          text not null,               -- 앱 내부 표준 코드: 005930, AAPL
  market          text not null check (market in ('KRX','KOSDAQ','NYSE','NASDAQ','OTHER')),
  provider        text not null check (provider in ('alpha-vantage','data-go-kr','manual')),
  provider_symbol text,                         -- 공급자 전용 코드가 다를 때만 (예: BRK.B → BRK-B)
  currency        text not null default 'KRW',
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  primary key (symbol, market)
);

-- 2) DailyMarketClose: 종목·시장·거래일·공급자 조합이 고유 키 → 다시 실행해도 중복 저장되지 않음(upsert)
create table if not exists public.daily_market_close (
  id               bigint generated always as identity,
  symbol           text not null,
  provider_symbol  text,
  market           text not null,
  trading_date     date not null,              -- 가격 기준일 (종가가 나온 거래일)
  close_price      numeric(20,6) not null check (close_price > 0),
  adjusted_close   numeric(20,6),
  currency         text not null,
  previous_close   numeric(20,6),
  change_amount    numeric(20,6),
  change_percent   numeric(12,6),
  provider         text not null,
  fetched_at       timestamptz not null,       -- 동기화 시각 (앱이 데이터를 가져온 시각)
  status           text not null default 'ok',
  is_manual        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (id),
  unique (symbol, market, trading_date, provider)
);
create index if not exists daily_market_close_lookup on public.daily_market_close (market, symbol, trading_date desc);

-- 종목마다 가장 최근 거래일 종가 하나 (같은 날이면 직접 입력이 아닌 값 우선)
create or replace view public.latest_market_close as
  select distinct on (market, symbol) *
  from public.daily_market_close
  where status = 'ok'
  order by market, symbol, trading_date desc, is_manual asc, updated_at desc;

-- 3) 환율 (마지막 정상 값 유지: 실패해도 기존 행을 지우지 않음)
create table if not exists public.exchange_rate (
  id             bigint generated always as identity primary key,
  base_currency  text not null,
  quote_currency text not null,
  rate_date      date not null,
  rate           numeric(20,8) not null check (rate > 0),
  provider       text not null,
  fetched_at     timestamptz not null,
  status         text not null default 'ok',
  unique (base_currency, quote_currency, rate_date, provider)
);
create or replace view public.latest_exchange_rate as
  select distinct on (base_currency, quote_currency) *
  from public.exchange_rate where status = 'ok'
  order by base_currency, quote_currency, rate_date desc, fetched_at desc;

-- 4) QuoteFetchLog: 실행마다 한 줄. 실패·한도 초과 종목은 다음 실행에서 다시 시도
create table if not exists public.quote_fetch_log (
  id                bigint generated always as identity primary key,
  run_id            text,
  market_group      text,                      -- US / KR
  provider          text not null,
  requested_symbols text[] not null default '{}',
  success_count     int not null default 0,
  failure_count     int not null default 0,
  failed_symbols    text[] not null default '{}',
  limit_hit         boolean not null default false,
  api_calls         int not null default 0,
  started_at        timestamptz not null,
  finished_at       timestamptz,
  error_message     text
);
create index if not exists quote_fetch_log_recent on public.quote_fetch_log (provider, started_at desc);

-- 5) AssetSnapshot: 앱이 하루 하나 upsert (앱을 외부 호스팅으로 옮긴 뒤 사용)
create table if not exists public.asset_snapshot (
  user_id             uuid not null default auth.uid(),
  snapshot_date       date not null,
  total_assets        numeric(20,2) not null,
  total_liabilities   numeric(20,2) not null,
  net_worth           numeric(20,2) not null,
  cash_amount         numeric(20,2),
  saving_amount       numeric(20,2),
  investment_amount   numeric(20,2),
  investment_gain_loss numeric(20,2),
  holding_count       int,
  price_date          date,                    -- 적용된 가격 기준일
  auto_count          int,
  manual_count        int,
  need_price_count    int,
  updated_at          timestamptz not null default now(),
  primary key (user_id, snapshot_date)
);

-- 보안: 모든 표에 RLS. 예약 작업은 service_role 키(RLS 우회)로 쓰고, 앱은 로그인한 사용자로 읽기만.
-- 종가 데이터는 공급자 약관(개인·비상업용, 공공누리 제4유형)상 외부에 공개하지 않도록 anon 읽기를 열지 않습니다.
alter table public.tracked_symbols    enable row level security;
alter table public.daily_market_close enable row level security;
alter table public.exchange_rate      enable row level security;
alter table public.quote_fetch_log    enable row level security;
alter table public.asset_snapshot     enable row level security;

drop policy if exists "read closes (signed in)" on public.daily_market_close;
create policy "read closes (signed in)" on public.daily_market_close for select to authenticated using (true);
drop policy if exists "read fx (signed in)" on public.exchange_rate;
create policy "read fx (signed in)" on public.exchange_rate for select to authenticated using (true);
drop policy if exists "read log (signed in)" on public.quote_fetch_log;
create policy "read log (signed in)" on public.quote_fetch_log for select to authenticated using (true);
drop policy if exists "own snapshots" on public.asset_snapshot;
create policy "own snapshots" on public.asset_snapshot for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 뷰는 기본 표의 RLS를 따르도록
alter view public.latest_market_close set (security_invoker = on);
alter view public.latest_exchange_rate set (security_invoker = on);

-- 6) 사용자별 보유 종목 코드 (앱이 자동으로 맞춤 · 수량·매입가 없음). 예약 작업은 아래 뷰로 전체 목록을 읽습니다.
create table if not exists public.user_symbols (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  symbol     text not null,
  market     text not null check (market in ('KRX','KOSDAQ','NYSE','NASDAQ','OTHER')),
  updated_at timestamptz not null default now(),
  primary key (user_id, symbol, market)
);
alter table public.user_symbols enable row level security;
drop policy if exists "own symbols" on public.user_symbols;
create policy "own symbols" on public.user_symbols for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.user_symbols from anon, authenticated;

-- 내 종목 목록을 통째로 바꿈 (최대 40개 · 공급자 무료 한도 보호)
create or replace function public.sync_my_symbols(p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 40 then raise exception 'too_many_symbols'; end if;
  delete from public.user_symbols where user_id = uid;
  insert into public.user_symbols (user_id, symbol, market)
  select distinct uid, left(x->>'symbol', 20), x->>'market'
    from jsonb_array_elements(p_items) x
   where x->>'market' in ('KRX','KOSDAQ','NYSE','NASDAQ') and coalesce(x->>'symbol','') ~ '^[A-Za-z0-9.\-]{1,20}$';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.sync_my_symbols(jsonb) from public, anon;
grant execute on function public.sync_my_symbols(jsonb) to authenticated;

-- 예약 작업이 읽는 전체 목록: 직접 넣은 tracked_symbols + 사용자 보유 종목 (중복 제거)
create or replace view public.symbols_to_fetch as
  select symbol, market, provider, provider_symbol from public.tracked_symbols where active
  union
  select distinct u.symbol, u.market,
         case when u.market in ('KRX','KOSDAQ') then 'data-go-kr' else 'alpha-vantage' end, null::text
    from public.user_symbols u
   where not exists (select 1 from public.tracked_symbols t where t.symbol = u.symbol and t.market = u.market);
revoke all on public.symbols_to_fetch from anon, authenticated;
grant select on public.symbols_to_fetch to service_role;
