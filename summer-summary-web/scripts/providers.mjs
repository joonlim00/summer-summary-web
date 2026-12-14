// 공급자 어댑터. 모두 같은 모양으로 돌려준다:
//   getDailyClose({symbol, market, providerSymbol}) → DailyMarketClose | null
//   한도 초과는 LimitError를 던진다(호출하는 쪽이 반복 요청을 멈춘다).
// 키는 인자로만 받는다. 코드·로그에 키를 남기지 않는다.

export class LimitError extends Error { constructor(msg) { super(msg); this.code = 'LIMIT'; } }
export class ProviderError extends Error { constructor(msg) { super(msg); this.code = 'PROVIDER'; } }

const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace(/[,%\s]/g, '')); return Number.isFinite(n) ? n : null; };
// 로그용: URL에서 키 값을 가린다
export const redact = (url) => String(url).replace(/(apikey|serviceKey|api_key|token)=[^&]+/gi, '$1=***');

export function makeClose(o) {
  const pc = o.previousClose ?? null, now = new Date().toISOString();
  return {
    symbol: o.symbol, provider_symbol: o.providerSymbol || o.symbol, market: o.market, trading_date: o.tradingDate,
    close_price: o.closePrice, adjusted_close: o.adjustedClose ?? null, currency: o.currency,
    previous_close: pc, change_amount: pc ? +(o.closePrice - pc).toFixed(6) : null,
    change_percent: pc ? +((o.closePrice / pc - 1) * 100).toFixed(6) : null,
    provider: o.provider, fetched_at: now, status: 'ok', is_manual: false, updated_at: now,
  };
}

/* ---------- Alpha Vantage: GLOBAL_QUOTE (무료 키는 장 마감 기준 데이터) ----------
   무료 키: 하루 25회. 종목 1개 = 1회. '07. latest trading day'가 가격 기준일. */
export function alphaVantage({ apiKey, fetchImpl = fetch }) {
  if (!apiKey) throw new ProviderError('MARKET_DATA_API_KEY가 없어요');
  return {
    id: 'alpha-vantage',
    async getDailyClose(it) {
      const sym = it.providerSymbol || it.symbol;
      const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(sym)}&apikey=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(url);
      if (res.status === 429) throw new LimitError('Alpha Vantage 429');
      if (!res.ok) throw new ProviderError(`Alpha Vantage HTTP ${res.status}`);
      const j = await res.json();
      const info = j.Note || j.Information || '';
      if (info && /rate limit|requests per day|call frequency|premium/i.test(info)) throw new LimitError('Alpha Vantage 한도');
      if (j['Error Message']) return null;
      const q = j['Global Quote'] || {};
      const close = num(q['05. price']), day = q['07. latest trading day'];
      if (!(close > 0) || !/^\d{4}-\d\d-\d\d$/.test(day || '')) return null;
      return makeClose({ symbol: it.symbol, providerSymbol: sym, market: it.market, tradingDate: day, closePrice: close,
        previousClose: num(q['08. previous close']), currency: 'USD', provider: 'alpha-vantage' });
    },
  };
}

/* ---------- 공공데이터포털 금융위원회 주식시세정보 · 증권상품시세정보(ETF) ----------
   기준일 다음 영업일 오후 1시 이후 공개 → 가장 최근 basDt의 clpr(종가)를 쓴다.
   공공누리 제4유형(출처표시 · 상업적 이용금지 · 변경금지). 화면에 출처를 표시한다.
   엔드포인트는 활용신청 화면의 '서비스 URL'과 같은지 확인하고, 다르면 환경변수로 바꾼다. */
export const DATA_GO_KR_STOCK_URL = process.env.DATA_GO_KR_STOCK_URL || 'https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2';
export const DATA_GO_KR_ETF_URL = process.env.DATA_GO_KR_ETF_URL || 'https://apis.data.go.kr/1160100/GetSecuritiesProductInfoService_V2/getETFPriceInfo_V2';
export function dataGoKr({ serviceKey, fetchImpl = fetch, sinceDays = 14 }) {
  if (!serviceKey) throw new ProviderError('DATA_GO_KR_SERVICE_KEY가 없어요');
  const begin = () => { const d = new Date(Date.now() - sinceDays * 864e5); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
  async function query(base, code) {
    const url = `${base}?serviceKey=${encodeURIComponent(serviceKey)}&resultType=json&numOfRows=20&pageNo=1&likeSrtnCd=${encodeURIComponent(code)}&beginBasDt=${begin()}`;
    const res = await fetchImpl(url);
    if (res.status === 429) throw new LimitError('공공데이터포털 트래픽 초과');
    if (!res.ok) throw new ProviderError(`공공데이터포털 HTTP ${res.status}`);
    const text = await res.text();
    if (/LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS|트래픽/.test(text)) throw new LimitError('공공데이터포털 트래픽 초과');
    let j; try { j = JSON.parse(text); } catch { throw new ProviderError('공공데이터포털 응답을 읽지 못했어요 (인증키·URL 확인)'); }
    let items = j?.response?.body?.items?.item || [];
    if (!Array.isArray(items)) items = [items];
    return items.filter((x) => String(x.srtnCd || '').replace(/^A/, '') === code);
  }
  return {
    id: 'data-go-kr',
    async getDailyClose(it) {
      let rows = await query(DATA_GO_KR_STOCK_URL, it.symbol);
      if (!rows.length) rows = await query(DATA_GO_KR_ETF_URL, it.symbol); // ETF는 증권상품시세정보
      if (!rows.length) return null;
      rows.sort((a, b) => String(b.basDt).localeCompare(String(a.basDt)));
      const r = rows[0], close = num(r.clpr), vs = num(r.vs);
      const d = String(r.basDt || ''); if (!(close > 0) || !/^\d{8}$/.test(d)) return null;
      const prev = rows[1] && num(rows[1].clpr) > 0 ? num(rows[1].clpr) : vs !== null ? close - vs : null;
      return makeClose({ symbol: it.symbol, market: it.market, tradingDate: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`,
        closePrice: close, previousClose: prev, currency: 'KRW', provider: 'data-go-kr' });
    },
  };
}

/* ---------- 환율: Frankfurter (키 없음) · 유럽중앙은행 기준 환율 ---------- */
export function frankfurter({ fetchImpl = fetch, providers = process.env.FX_PROVIDERS || 'ECB' } = {}) {
  return {
    id: 'frankfurter',
    async getRate(base = 'USD', quote = 'KRW') {
      const res = await fetchImpl(`https://api.frankfurter.dev/v2/rate/${base}/${quote}${providers ? `?providers=${encodeURIComponent(providers)}` : ''}`);
      if (!res.ok) throw new ProviderError(`Frankfurter HTTP ${res.status}`);
      const j = await res.json();
      const rate = num(j.rate);
      if (!(rate > 0) || !/^\d{4}-\d\d-\d\d$/.test(j.date || '')) throw new ProviderError('환율 응답 형식이 달라요');
      return { base_currency: base, quote_currency: quote, rate_date: j.date, rate, provider: 'frankfurter', fetched_at: new Date().toISOString(), status: 'ok' };
    },
  };
}

// 실험용(비공식) 공급자 자리: 운영 기본 공급자로 쓰지 않는다. 쓰려면 이 파일 밖 별도 어댑터로 만들고
// providers 맵에 'experimental-*' 이름으로만 등록한다. HTML 스크래핑은 하지 않는다.
