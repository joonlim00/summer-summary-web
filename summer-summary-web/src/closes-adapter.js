/* Summer Summary. 프런트엔드 조회 어댑터 — Supabase에 저장된 최신 종가·환율을 읽기만 한다.
   - 시세 공급자 API를 직접 부르지 않는다. 키도 없다. (anon 키는 공개용 키이고, 읽기는 로그인한 사용자만 RLS로 허용)
   - 웹 버전에서는 ss-runtime.js가 window.SS_SUPABASE를 채우고(종가 기능을 켰을 때만), 이 파일을 app.js보다 먼저 불러온다. */
(function () {
  const cfg = window.SS_SUPABASE;
  if (!cfg || !cfg.url || !cfg.anonKey) return; // 설정이 없으면 연결 안 됨 상태 그대로
  const base = cfg.url.replace(/\/$/, '') + '/rest/v1';
  async function get(path) {
    const token = (await (cfg.getAccessToken ? cfg.getAccessToken() : null)) || cfg.anonKey;
    const res = await fetch(base + path, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`종가를 읽지 못했어요 (HTTP ${res.status})`);
    return res.json();
  }
  /* DB의 snake_case → 앱의 DailyMarketClose 모양 */
  const toApp = (r) => ({
    id: 'c' + String(r.id), symbol: r.symbol, providerSymbol: r.provider_symbol || r.symbol, market: r.market, tradingDate: r.trading_date,
    closePrice: Number(r.close_price), adjustedClose: r.adjusted_close === null ? null : Number(r.adjusted_close), currency: r.currency,
    previousClose: r.previous_close === null ? null : Number(r.previous_close), changeAmount: r.change_amount === null ? null : Number(r.change_amount),
    changePercent: r.change_percent === null ? null : Number(r.change_percent), provider: r.provider, fetchedAt: Date.parse(r.fetched_at), status: r.status,
    isManual: !!r.is_manual, createdAt: Date.parse(r.created_at), updatedAt: Date.parse(r.updated_at),
  });
  /* 웹 버전: 내 보유 종목 코드(수량·매입가 없이)를 user_symbols에 맞춰 두면 예약 작업이 다음 실행부터 함께 받아 온다 */
  let lastSync = '';
  async function syncSymbols(symbols) {
    const items = symbols.filter((s) => ['KRX', 'KOSDAQ', 'NYSE', 'NASDAQ'].includes(s.market)).slice(0, 40)
      .map((s) => ({ symbol: String(s.symbol), market: s.market }));
    const key = JSON.stringify(items.map((x) => x.market + ':' + x.symbol).sort());
    if (key === lastSync) return;
    const token = (await (cfg.getAccessToken ? cfg.getAccessToken() : null)) || cfg.anonKey;
    const res = await fetch(base + '/rpc/sync_my_symbols', { method: 'POST', headers: { apikey: cfg.anonKey, Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_items: items }) });
    if (res.ok) lastSync = key;
  }
  window.SS_CLOSE_ADAPTER = {
    /* symbols: [{symbol, market}] — 앱이 가진 종목만 묻는다(수량·매입가는 보내지 않음) */
    async fetchLatest(symbols) {
      try { await syncSymbols(symbols); } catch (e) { /* 다음에 다시 */ }
      const list = symbols.map((s) => `${s.symbol}`).filter((v, i, a) => a.indexOf(v) === i);
      const closes = list.length ? await get(`/latest_market_close?select=*&symbol=in.(${list.map(encodeURIComponent).join(',')})`) : [];
      const fx = await get('/latest_exchange_rate?select=*&base_currency=eq.USD&quote_currency=eq.KRW');
      const run = await get('/quote_fetch_log?select=provider,success_count,failure_count,failed_symbols,limit_hit,api_calls,finished_at&order=started_at.desc&limit=4');
      return { closes: closes.map(toApp), fx: fx[0] ? { rate: Number(fx[0].rate), date: fx[0].rate_date, provider: fx[0].provider, at: Date.parse(fx[0].fetched_at) } : null, runs: run };
    },
  };
})();
