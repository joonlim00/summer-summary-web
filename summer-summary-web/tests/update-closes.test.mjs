// npm test   (외부 호출 없이 가짜 fetch·가짜 DB로 검증)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { alphaVantage, dataGoKr, frankfurter, LimitError, redact } from '../scripts/providers.mjs';
import { runJob, supabaseClient } from '../scripts/update-closes.mjs';

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
const avQuote = (sym, price, day, prev) => ({ 'Global Quote': { '01. symbol': sym, '05. price': String(price), '07. latest trading day': day, '08. previous close': String(prev) } });

function fakeDb(tracked, { fetchedToday = [], callsToday = 0 } = {}) {
  const closes = new Map(), logs = [], rates = [];
  return {
    closes, logs, rates,
    trackedSymbols: async () => tracked,
    closesFetchedSince: async () => fetchedToday,
    callsSince: async () => (callsToday ? [{ api_calls: callsToday }] : []),
    upsertCloses: async (rows) => { for (const r of rows) closes.set(`${r.symbol}|${r.market}|${r.trading_date}|${r.provider}`, r); },
    upsertRate: async (r) => rates.push(r),
    log: async (r) => logs.push(r),
  };
}
const noDelay = async () => {};
const quiet = { log() {} };

test('Alpha Vantage: 종가와 가격 기준일, 전 거래일 종가를 읽음', async () => {
  const av = alphaVantage({ apiKey: 'k', fetchImpl: async () => json(avQuote('AAPL', 231.65, '2026-12-04', 230)) });
  const c = await av.getDailyClose({ symbol: 'AAPL', market: 'NASDAQ' });
  assert.equal(c.close_price, 231.65); assert.equal(c.trading_date, '2026-12-04'); assert.equal(c.previous_close, 230); assert.equal(c.currency, 'USD');
});

test('Alpha Vantage: 한도 안내 응답은 LimitError', async () => {
  const av = alphaVantage({ apiKey: 'k', fetchImpl: async () => json({ Information: 'We have detected your API key ... standard API rate limit is 25 requests per day.' }) });
  await assert.rejects(() => av.getDailyClose({ symbol: 'AAPL', market: 'NASDAQ' }), (e) => e instanceof LimitError);
});

test('공공데이터포털: 가장 최근 basDt의 clpr를 쓰고 주식에 없으면 ETF 서비스에서 찾음', async () => {
  const calls = [];
  const fetchImpl = async (url) => { calls.push(url); if (url.includes('GetStockSecuritiesInfoService')) return json({ response: { body: { items: '' } } });
    return json({ response: { body: { items: { item: [{ basDt: '20261203', srtnCd: '360750', clpr: '21500', vs: '100' }, { basDt: '20261204', srtnCd: '360750', clpr: '21650', vs: '150' }] } } } }); };
  const c = await dataGoKr({ serviceKey: 'k', fetchImpl }).getDailyClose({ symbol: '360750', market: 'KRX' });
  assert.equal(c.trading_date, '2026-12-04'); assert.equal(c.close_price, 21650); assert.equal(c.previous_close, 21500); assert.equal(calls.length, 2);
});

test('Frankfurter: v2 rate 응답 {date, base, quote, rate}', async () => {
  const r = await frankfurter({ fetchImpl: async () => json({ date: '2026-12-04', base: 'USD', quote: 'KRW', rate: 1384.2 }) }).getRate('USD', 'KRW');
  assert.equal(r.rate, 1384.2); assert.equal(r.rate_date, '2026-12-04');
});

test('같은 종목을 여러 번 등록해도 API 요청은 한 번 · 일부 실패해도 성공분 저장', async () => {
  const seen = [];
  const db = fakeDb([{ symbol: 'AAPL', market: 'NASDAQ', provider: 'alpha-vantage' }, { symbol: 'AAPL', market: 'NASDAQ', provider: 'alpha-vantage' }, { symbol: 'SCHD', market: 'NYSE', provider: 'alpha-vantage' }]);
  const ad = { async getDailyClose(it) { seen.push(it.symbol); if (it.symbol === 'SCHD') return null; return { symbol: it.symbol, market: it.market, trading_date: '2026-12-04', provider: 'alpha-vantage', close_price: 1 }; } };
  const r = await runJob({ db, adapters: { 'alpha-vantage': ad }, markets: ['US'], delay: noDelay, logger: quiet });
  assert.deepEqual(seen, ['AAPL', 'SCHD']); assert.equal(db.closes.size, 1); assert.equal(r.summary[0].failed.length, 1); assert.equal(db.logs[0].success_count, 1); assert.equal(db.logs[0].failure_count, 1);
});

test('다시 실행해도 같은 종목·같은 거래일은 한 줄 (upsert)', async () => {
  const db = fakeDb([{ symbol: 'AAPL', market: 'NASDAQ', provider: 'alpha-vantage' }]);
  const ad = { async getDailyClose(it) { return { symbol: it.symbol, market: it.market, trading_date: '2026-12-04', provider: 'alpha-vantage', close_price: 2 }; } };
  await runJob({ db, adapters: { 'alpha-vantage': ad }, markets: ['US'], delay: noDelay, logger: quiet });
  await runJob({ db, adapters: { 'alpha-vantage': ad }, markets: ['US'], delay: noDelay, logger: quiet });
  assert.equal(db.closes.size, 1);
});

test('오늘 이미 받은 종목은 외부 API를 다시 부르지 않음', async () => {
  let n = 0;
  const db = fakeDb([{ symbol: 'AAPL', market: 'NASDAQ', provider: 'alpha-vantage' }], { fetchedToday: [{ symbol: 'AAPL', market: 'NASDAQ', provider: 'alpha-vantage' }] });
  await runJob({ db, adapters: { 'alpha-vantage': { async getDailyClose() { n++; return null; } } }, markets: ['US'], delay: noDelay, logger: quiet });
  assert.equal(n, 0);
});

test('한도 초과: 반복 요청을 멈추고 남은 종목은 다음 실행으로 · 기존 종가 삭제 없음', async () => {
  let n = 0;
  const db = fakeDb(['A', 'B', 'C'].map((s) => ({ symbol: s, market: 'NYSE', provider: 'alpha-vantage' })));
  db.closes.set('OLD', { close_price: 9 });
  const ad = { async getDailyClose(it) { n++; if (n >= 2) throw new LimitError('x'); return { symbol: it.symbol, market: it.market, trading_date: '2026-12-04', provider: 'alpha-vantage', close_price: 1 }; } };
  const r = await runJob({ db, adapters: { 'alpha-vantage': ad }, markets: ['US'], delay: noDelay, logger: quiet });
  assert.equal(n, 2); assert.deepEqual(r.summary[0].limited, ['NYSE:B', 'NYSE:C']); assert.equal(db.logs[0].limit_hit, true); assert.ok(db.closes.has('OLD')); assert.equal(db.logs[0].api_calls, 1);
});

test('하루 25회 중 이미 쓴 호출은 빼고 남은 만큼만 요청', async () => {
  let n = 0;
  const db = fakeDb(['A', 'B', 'C'].map((s) => ({ symbol: s, market: 'NYSE', provider: 'alpha-vantage' })), { callsToday: 24 });
  await runJob({ db, adapters: { 'alpha-vantage': { async getDailyClose(it) { n++; return { symbol: it.symbol, market: it.market, trading_date: '2026-12-04', provider: 'alpha-vantage', close_price: 1 }; } } }, markets: ['US'], delay: noDelay, logger: quiet });
  assert.equal(n, 1); assert.equal(db.logs[0].failed_symbols.length, 2);
});

test('환율 실패해도 작업은 계속되고 기존 환율을 지우지 않음', async () => {
  const db = fakeDb([]);
  const r = await runJob({ db, adapters: {}, markets: ['US'], fx: { async getRate() { throw new Error('down'); } }, delay: noDelay, logger: quiet });
  assert.ok(r.fx.error); assert.equal(db.rates.length, 0);
});

test('Supabase 클라이언트는 DELETE를 하지 않음 · upsert는 on_conflict + merge-duplicates', async () => {
  const reqs = [];
  const db = supabaseClient({ url: 'https://x.supabase.co', key: 'secret', fetchImpl: async (u, o) => { reqs.push({ u, o }); return { ok: true, status: 201, text: async () => '' }; } });
  await db.upsertCloses([{ symbol: 'A' }]);
  assert.match(reqs[0].u, /on_conflict=symbol,market,trading_date,provider/); assert.match(reqs[0].o.headers.Prefer, /merge-duplicates/); assert.equal(reqs[0].o.method, 'POST');
});

test('로그용 URL에서 키를 가림', () => {
  assert.equal(redact('https://a/q?function=X&apikey=abc123&symbol=A'), 'https://a/q?function=X&apikey=***&symbol=A');
  assert.equal(redact('https://a/q?serviceKey=zz%2F&x=1'), 'https://a/q?serviceKey=***&x=1');
});

test('코드에 실제 키·하드코딩된 비밀값이 없음', () => {
  const root = new URL('..', import.meta.url).pathname, files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { if (f === 'node_modules' || f === '.git' || f === 'tests') continue; const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
  walk(root);
  for (const f of files.filter((x) => /\.(mjs|js|yml)$/.test(x))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /(apikey|api_key|serviceKey|service_role_key|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*['"][A-Za-z0-9_\-]{12,}['"]/i, f);
    assert.doesNotMatch(s, /eyJ[A-Za-z0-9_-]{20,}\./, f); // JWT 모양
  }
});
