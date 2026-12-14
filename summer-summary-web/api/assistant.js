// Vercel 서버 함수: POST /api/assistant
// 앱의 'AI로 분석하기'·빠른 질문·캡처 읽기·붙여넣기 읽기를 받아 AI에 대신 물어보고 JSON만 돌려준다.
// - AI는 둘 중 하나: Anthropic(ANTHROPIC_API_KEY) 또는 Google Gemini(GEMINI_API_KEY, 기본 gemini-2.5-flash).
//   둘 다 있으면 Anthropic을 쓰고, AI_PROVIDER=gemini|anthropic 으로 직접 고를 수 있다.
// - AI 키는 Vercel 환경변수에만 있다. 브라우저·저장소에 넣지 않는다.
// - 로그인한 사용자만: 요청의 Supabase 토큰을 Supabase에 확인한다.
// - 키가 없으면 503 → 앱은 'AI를 사용할 수 없어 기본 분석을 보여드려요'로 바뀌고 규칙 기반 분석을 쓴다.
// - 앱은 요약 숫자만 보낸다(거래 원문·계좌번호 없음). 이 함수는 요청 내용을 저장하거나 로그로 남기지 않는다.
// - 예외: 사용자가 직접 고른 결제내역 캡처(images, 최대 3장)는 그 한 번의 분석에만 쓰고 어디에도 저장하지 않는다.
const MAX_PROMPT = 40000;
const MAX_IMAGES = 3, MAX_IMAGE_B64 = 1_400_000, MAX_BODY = 4_400_000; // Vercel 요청 크기 한도(4.5MB) 안쪽
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 30;
const hits = new Map(); // 같은 서버 인스턴스 안에서만 세는 간단한 제한
const SYSTEM = '너는 개인 가계부 앱의 분석 도우미야. 모든 문장은 자연스러운 한국어로 써. 사용자 메시지(와 첨부 이미지)에 있는 데이터만 근거로, 요청한 형식의 JSON 객체 하나만 답해. 설명 문장이나 코드 블록 표시는 붙이지 마. 특정 종목의 매수·매도를 권하지 마. 카드번호·계좌번호·승인번호·전화번호는 결과에 절대 옮겨 적지 마.';

/** 어떤 AI를 쓸지: AI_PROVIDER가 있으면 그것, 없으면 Anthropic 키 → Gemini 키 순서. 키가 없으면 null */
export function pickProvider(env) {
  const want = String(env.AI_PROVIDER || '').trim().toLowerCase();
  if (want === 'gemini') return env.GEMINI_API_KEY ? 'gemini' : null;
  if (want === 'anthropic' || want === 'claude') return env.ANTHROPIC_API_KEY ? 'anthropic' : null;
  return env.ANTHROPIC_API_KEY ? 'anthropic' : env.GEMINI_API_KEY ? 'gemini' : null;
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > MAX_BODY) throw new Error('too_large'); }
  return JSON.parse(raw || '{}');
}

export function parseJsonText(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}

/** 캡처 이미지 검사: [{type, data(base64)}] → Anthropic 이미지 블록. 형식이 틀리면 null */
export function imageBlocks(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || list.length > MAX_IMAGES) return null;
  const out = [];
  for (const im of list) {
    const type = String((im && im.type) || ''), data = String((im && im.data) || '');
    if (!IMAGE_TYPES.has(type) || !data || data.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
    out.push({ type: 'image', source: { type: 'base64', media_type: type, data } });
  }
  return out;
}

export async function handler(req, res, env = process.env, fetchImpl = fetch) {
  // GET: 어떤 AI가 연결돼 있는지만 알려 준다 (설정 화면 표시용 · 키 값은 절대 보내지 않음)
  if (req.method === 'GET') {
    const p = pickProvider(env);
    return json(res, 200, { ready: !!p, provider: p, model: p === 'gemini' ? geminiModel(env, false) : p === 'anthropic' ? (env.ANTHROPIC_MODEL || 'claude-sonnet-5-5') : null });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const provider = pickProvider(env), sbUrl = (env.SUPABASE_URL || '').replace(/\/$/, ''), anon = env.SUPABASE_ANON_KEY;
  if (!provider) return json(res, 503, { error: 'unavailable' });
  if (!sbUrl || !anon) return json(res, 503, { error: 'unavailable' });

  const auth = String(req.headers.authorization || '');
  if (!/^Bearer\s+\S+$/.test(auth)) return json(res, 401, { error: 'unauthenticated' });
  const who = await fetchImpl(sbUrl + '/auth/v1/user', { headers: { apikey: anon, authorization: auth } }).catch(() => null);
  if (!who || !who.ok) return json(res, 401, { error: 'unauthenticated' });
  const user = await who.json().catch(() => null);
  if (!user || !user.id) return json(res, 401, { error: 'unauthenticated' });

  const now = Date.now(), h = (hits.get(user.id) || []).filter((t) => now - t < WINDOW_MS);
  if (h.length >= MAX_PER_WINDOW) return json(res, 429, { error: 'rate_limited' });
  h.push(now); hits.set(user.id, h);

  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { error: 'bad_request' }); }
  const prompt = String((body && body.prompt) || '');
  if (!prompt || prompt.length > MAX_PROMPT) return json(res, 400, { error: 'bad_request' });
  const imgs = imageBlocks(body.images);
  if (imgs === null) return json(res, 400, { error: 'bad_image' });
  const quick = body.tier === 'quick' && !imgs.length;
  const out = provider === 'gemini' ? await askGemini(env, fetchImpl, prompt, imgs, quick) : await askAnthropic(env, fetchImpl, prompt, imgs, quick);
  if (out.error) return json(res, out.error === 'rate_limited' ? 429 : 503, { error: out.error });
  const text = out.text;
  const result = parseJsonText(text);
  if (!result || typeof result !== 'object') return json(res, 502, { error: out.truncated ? 'truncated' : 'invalid_json' });
  return json(res, 200, { result });
}

/** Anthropic Messages API → { text } 또는 { error } */
async function askAnthropic(env, fetchImpl, prompt, imgs, quick) {
  const model = quick ? (env.ANTHROPIC_MODEL_QUICK || env.ANTHROPIC_MODEL || 'claude-haiku-5-5') : (env.ANTHROPIC_MODEL || 'claude-sonnet-5-5');
  const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model, max_tokens: quick ? 1200 : 4096, // 긴 혜택 안내글·캡처도 JSON이 중간에 끊기지 않게
      system: SYSTEM,
      messages: [{ role: 'user', content: imgs.length ? [...imgs, { type: 'text', text: prompt }] : prompt }],
    }),
  }).catch(() => null);
  if (!r) return { error: 'unavailable' };
  if (r.status === 429 || r.status === 529) return { error: 'rate_limited' };
  if (!r.ok) return { error: 'unavailable' };
  const data = await r.json().catch(() => null);
  return { text: data && Array.isArray(data.content) ? data.content.filter((c) => c.type === 'text').map((c) => c.text).join('') : '', truncated: !!(data && data.stop_reason === 'max_tokens') };
}

const geminiModel = (env, quick) => String((quick && env.GEMINI_MODEL_QUICK) || env.GEMINI_MODEL || 'gemini-2.5-flash').replace(/[^\w.-]/g, '');

/** Google Gemini generateContent → { text } 또는 { error }
 *  키는 주소(?key=)가 아니라 x-goog-api-key 헤더로 보낸다 (로그에 남지 않게).
 *  JSON으로만 답하게 하고(response_mime_type), 2.5 모델의 생각(thinking) 토큰까지 들어가도록 출력 한도를 넉넉히 둔다. */
async function askGemini(env, fetchImpl, prompt, imgs, quick) {
  const model = geminiModel(env, quick);
  const parts = [...imgs.map((b) => ({ inline_data: { mime_type: b.source.media_type, data: b.source.data } })), { text: prompt }];
  const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { response_mime_type: 'application/json', temperature: 0.2, maxOutputTokens: quick ? 4096 : 16384 },
    }),
  }).catch(() => null);
  if (!r) return { error: 'unavailable' };
  if (r.status === 429) return { error: 'rate_limited' };
  if (!r.ok) return { error: 'unavailable' };
  const data = await r.json().catch(() => null);
  const c = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
  const ps = c && c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
  return { text: ps.filter((x) => x && typeof x.text === 'string' && !x.thought).map((x) => x.text).join(''), truncated: !!(c && c.finishReason === 'MAX_TOKENS') };
}

export default function (req, res) { return handler(req, res); }
