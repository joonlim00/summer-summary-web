#!/usr/bin/env node
// 평일 하루 1회 종가 갱신 작업 (GitHub Actions에서 실행)
//   node scripts/update-closes.mjs --markets US     ← 미국 장 마감 뒤
//   node scripts/update-closes.mjs --markets KR     ← 한국 (공공데이터포털은 다음 영업일 오후 1시 이후 공개)
// 하는 일: 활성 종목 조회 → 시장·종목 중복 제거 → 공급자별 분류 → 하루 한도 확인 → 순차 조회(지연)
//         → 최근 거래일 종가 upsert → 환율 → 결과 로그. 기존 종가는 지우지 않는다(DELETE 없음).
// 보유 수량·평가액·총자산·스냅샷은 Summer Summary. 앱이 저장된 종가를 읽어 계산한다.
import { alphaVantage, dataGoKr, frankfurter, LimitError, redact } from './providers.mjs';

const REGION = { KRX: 'KR', KOSDAQ: 'KR', NYSE: 'US', NASDAQ: 'US' };
const LIMITS = { 'alpha-vantage': { perDay: Number(process.env.AV_DAILY_LIMIT || 25), delayMs: Number(process.env.AV_DELAY_MS || 13000) },
  'data-go-kr': { perDay: Number(process.env.DATA_GO_KR_DAILY_LIMIT || 5000), delayMs: Number(process.env.DATA_GO_KR_DELAY_MS || 300) } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function supabaseClient({ url, key, fetchImpl = fetch }) {
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY가 없어요');
  const base = url.replace(/\/$/, '') + '/rest/v1';
  const h = { apikey: key, 'Content-Type': 'application/json' };
if (/^eyJ/.test(key)) h.Authorization = `Bearer ${key}`;
  async function call(method, path, body, extra = {}) {
    if (method === 'DELETE') throw new Error('이 작업은 삭제를 하지 않아요');
    const res = await fetchImpl(base + path, { method, headers: { ...h, ...extra }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]} → HTTP ${res.status}`);
    const t = await res.text(); return t ? JSON.parse(t) : null;
  }
  return {
    trackedSymbols: () => call('GET', '/symbols_to_fetch?select=symbol,market,provider,provider_symbol'),
    closesFetchedSince: (iso) => call('GET', `/daily_market_close?select=symbol,market,provider,trading_date&fetched_at=gte.${encodeURIComponent(iso)}`),
    callsSince: (provider, iso) => call('GET', `/quote_fetch_log?select=api_calls&provider=eq.${encodeURIComponent(provider)}&started_at=gte.${encodeURIComponent(iso)}`),
    upsertCloses: (rows) => rows.length ? call('POST', '/daily_market_close?on_conflict=symbol,market,trading_date,provider', rows, { Prefer: 'resolution=merge-duplicates,return=minimal' }) : null,
    upsertRate: (row) => call('POST', '/exchange_rate?on_conflict=base_currency,quote_currency,rate_date,provider', [row], { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    log: (row) => call('POST', '/quote_fetch_log', [row], { Prefer: 'return=minimal' }),
  };
}

/* 핵심 로직: 외부 의존(공급자·DB·시계)을 인자로 받아 테스트할 수 있게 둔다 */
export async function runJob({ db, adapters, markets = ['US', 'KR'], fx, now = () => new Date(), delay = sleep, logger = console }) {
  const startedAt = now().toISOString(), todayUTC = startedAt.slice(0, 10) + 'T00:00:00Z', runId = startedAt;
  // 1·2·3 활성 종목 → 시장·종목 중복 제거 → 대상 시장만
  const rows = (await db.trackedSymbols()) || [];
  const uniq = new Map();
  for (const r of rows) { const region = REGION[r.market]; if (!region || !markets.includes(region) || r.provider === 'manual') continue; uniq.set(`${r.market}:${r.symbol}`, { symbol: r.symbol, market: r.market, provider: r.provider, providerSymbol: r.provider_symbol || null, region }); }
  // 오늘 이미 받은 종목은 다시 부르지 않음 (재실행·수동 실행 시 호출 낭비 방지)
  const done = new Set(((await db.closesFetchedSince(todayUTC)) || []).map((c) => `${c.market}:${c.symbol}:${c.provider}`));
  // 4 공급자별 분류
  const groups = {};
  for (const it of uniq.values()) { if (done.has(`${it.market}:${it.symbol}:${it.provider}`)) continue; (groups[it.provider] ||= []).push(it); }
  const summary = [];
  for (const [pid, items] of Object.entries(groups)) {
    const ad = adapters[pid];
    const res = { provider: pid, requested: items.map((i) => `${i.market}:${i.symbol}`), ok: [], failed: [], limited: [], calls: 0, error: '' };
    if (!ad) { res.failed = res.requested; res.error = '공급자 설정 없음'; summary.push(res); continue; }
    // 5 하루 한도: 오늘 이미 쓴 호출 수를 빼고 남은 만큼만
    const used = ((await db.callsSince(pid, todayUTC)) || []).reduce((t, r) => t + (r.api_calls || 0), 0);
    let left = Math.max(0, (LIMITS[pid]?.perDay ?? Infinity) - used);
    // 6·7 순차 조회 (분당 한도를 넘지 않게 지연)
    for (const [i, it] of items.entries()) {
      const key = `${it.market}:${it.symbol}`;
      if (left <= 0) { res.limited.push(key); continue; }
      if (i > 0) await delay(LIMITS[pid]?.delayMs ?? 1000);
      try { left--; res.calls++; const c = await ad.getDailyClose(it); if (c) res.ok.push(c); else res.failed.push(key); }
      catch (e) {
        if (e instanceof LimitError || e?.code === 'LIMIT') { res.calls--; left = 0; res.limited.push(key); res.error = '오늘의 API 한도를 사용했어요'; }
        else { res.failed.push(key); res.error = redact(e.message || String(e)); }
      }
    }
    // 8 upsert (같은 종목·거래일·공급자는 한 줄). 일부 실패해도 성공분은 저장
    await db.upsertCloses(res.ok);
    // 15 결과 기록
    await db.log({ run_id: runId, market_group: markets.join(','), provider: pid, requested_symbols: res.requested, success_count: res.ok.length,
      failure_count: res.failed.length + res.limited.length, failed_symbols: [...res.failed, ...res.limited], limit_hit: res.limited.length > 0,
      api_calls: res.calls, started_at: startedAt, finished_at: now().toISOString(), error_message: res.error || null });
    summary.push(res);
  }
  // 10 환율 (실패해도 기존 값은 그대로)
  let fxResult = null;
  if (fx && markets.includes('US')) { try { fxResult = await fx.getRate('USD', 'KRW'); await db.upsertRate(fxResult); } catch (e) { fxResult = { error: redact(e.message) }; } }
  for (const s of summary) logger.log(`[${s.provider}] 성공 ${s.ok.length} · 실패 ${s.failed.length} · 한도 초과 ${s.limited.length} · 호출 ${s.calls}${s.error ? ` · ${s.error}` : ''}`);
  if (fxResult) logger.log(fxResult.error ? `[환율] 실패 · 기존 값 유지 (${fxResult.error})` : `[환율] USD/KRW ${fxResult.rate} (${fxResult.rate_date})`);
  if (!summary.length) logger.log('조회할 종목이 없거나 오늘 이미 받았어요.');
  return { summary, fx: fxResult, skipped: done.size };
}

function argMarkets() { const i = process.argv.indexOf('--markets'); const v = (i > 0 ? process.argv[i + 1] : process.env.MARKETS) || 'US,KR'; return v.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean); }

async function main() {
  const env = process.env, markets = argMarkets();
  const db = supabaseClient({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY });
  const adapters = {};
  if (markets.includes('US') && (env.MARKET_DATA_PROVIDER || 'alpha-vantage') === 'alpha-vantage' && env.MARKET_DATA_API_KEY) adapters['alpha-vantage'] = alphaVantage({ apiKey: env.MARKET_DATA_API_KEY });
  if (markets.includes('KR') && env.DATA_GO_KR_SERVICE_KEY) adapters['data-go-kr'] = dataGoKr({ serviceKey: env.DATA_GO_KR_SERVICE_KEY });
  const fx = env.FX_ENABLED === 'false' ? null : frankfurter();
  const r = await runJob({ db, adapters, markets, fx });
  const ok = r.summary.reduce((t, s) => t + s.ok.length, 0), bad = r.summary.reduce((t, s) => t + s.failed.length + s.limited.length, 0);
  if (env.GITHUB_STEP_SUMMARY) { const fs = await import('node:fs'); fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `### 종가 갱신 (${markets.join(', ')})\n- 성공 ${ok}개 · 실패 ${bad}개\n${r.summary.map((s) => `- ${s.provider}: 성공 ${s.ok.length}, 실패 ${s.failed.length}, 한도 초과 ${s.limited.length}${s.error ? ` (${s.error})` : ''}`).join('\n')}\n`); }
  console.log(`완료 · 성공 ${ok}개 · 실패 ${bad}개`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error('작업 실패:', redact(e.message || String(e))); process.exit(1); });
