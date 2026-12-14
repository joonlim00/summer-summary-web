// npm test — 빌드 결과와 AI 서버 함수 (외부 호출 없음)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../scripts/build.mjs';
import { handler, parseJsonText, imageBlocks } from '../api/assistant.js';

const fakeJwt = (role) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.sig';

test('빌드: config.js에는 공개용 값만, 체험 페이지는 서버 연결 없음', () => {
  build({ SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: fakeJwt('anon'), ANTHROPIC_API_KEY: 'sk-secret', GEMINI_API_KEY: 'sk-secret-g', SUPABASE_SERVICE_ROLE_KEY: 'srk-secret' }, { quiet: true });
  const cfg = readFileSync('public/config.js', 'utf8');
  assert.match(cfg, /abcd\.supabase\.co/);
  assert.doesNotMatch(cfg, /sk-secret|srk-secret/);
  for (const f of ['app.js', 'index.html', 'demo.html', 'login.html', 'ss-runtime.js']) assert.doesNotMatch(readFileSync('public/' + f, 'utf8'), /sk-secret|srk-secret/);
  const demo = readFileSync('public/demo.html', 'utf8');
  assert.match(demo, /SS_DEMO_PAGE=true/);
  assert.doesNotMatch(demo, /supabase-js|config\.js|ss-runtime/);
  const index = readFileSync('public/index.html', 'utf8');
  assert.ok(index.indexOf('ss-runtime.js') < index.indexOf('app.js'), '런타임이 app.js보다 먼저');
});

test('빌드: 건의사항 받는 주소와 메일 키는 브라우저 파일에 들어가지 않음', () => {
  build({ SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: fakeJwt('anon'), FEEDBACK_TO_EMAIL: 'owner-secret@example.com', RESEND_API_KEY: 're_secret' }, { quiet: true });
  for (const f of ['app.js', 'config.js', 'index.html', 'demo.html', 'login.html', 'ss-runtime.js']) assert.doesNotMatch(readFileSync('public/' + f, 'utf8'), /owner-secret|re_secret/);
});

test('빌드: v3 AI 보조 기능이 app.js에 들어감 (캡처 스캔 · 카테고리 · 혜택 붙여넣기 · 납부 마감 · 건의사항)', () => {
  build({}, { quiet: true });
  const app = readFileSync('public/app.js', 'utf8'), html = readFileSync('public/index.html', 'utf8');
  for (const s of ['function openScan', 'function catGenHTML', 'function cpBoxHTML', 'function duesCell', 'function dueAuto', 'function feedbackCell', 'dues:(Array.isArray(d.dues)']) assert.ok(app.includes(s), s);
  assert.match(html, /<button type="button" class="sheetlink" data-scan>/);
  assert.ok(app.indexOf('function dueAuto') < app.indexOf('route();init();'), 'AI 기능 코드가 앱 시작보다 먼저');
});

test('빌드: anon 자리에 service_role 키를 넣으면 멈춤', () => {
  assert.throws(() => build({ SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: fakeJwt('service_role') }, { quiet: true }), /service_role/);
});

test('빌드: Vercel에서 환경변수가 없으면 멈춤', () => {
  assert.throws(() => build({ VERCEL: '1' }, { quiet: true }), /SUPABASE_URL/);
});

test('빌드: 앱 코드에 개인 초기값 일괄 등록 기능이 없음', () => {
  build({}, { quiet: true });
  const app = readFileSync('public/app.js', 'utf8');
  assert.match(app, /const seedCell=\(\)=>''/);
  assert.match(app, /const MERGE_RULES=\[\];/);
});

test('빌드: v2 기능이 app.js에 들어감 (예산 기준 · 설정 카드 저장 · 사용법 · 비밀번호)', () => {
  build({}, { quiet: true });
  const app = readFileSync('public/app.js', 'utf8'), html = readFileSync('public/index.html', 'utf8'), login = readFileSync('public/login.html', 'utf8');
  assert.match(app, /const varBaseK=/);
  assert.match(app, /function monthBaseVar\(k\)\{return varBaseK\(k\)\}/);
  assert.match(app, /guide:pGuide/);
  for (const b of ['data-catsave', 'data-savsave', 'data-mksave', 'data-impsave', 'data-wssave', 'data-aisave', 'data-pwsave']) assert.ok(app.includes(b), b);
  assert.doesNotMatch(app, /id="sSave"/);
  assert.ok(app.indexOf('function pGuide') < app.indexOf('const PAGES='), '사용법 페이지가 PAGES보다 먼저 정의');
  assert.match(html, /href="#guide" data-p="guide"/);
  assert.match(login, /signInWithPassword/);
  assert.match(app, /auth\.updateUser\(\{password:p1\}\)/);
});

function mockRes() { const r = { statusCode: 0, headers: {}, body: '' }; r.setHeader = (k, v) => (r.headers[k] = v); r.end = (b) => (r.body = b); return r; }
const req = (body, auth = 'Bearer tok') => ({ method: 'POST', headers: { authorization: auth }, body });
const env = { ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: 'anon' };

test('AI 함수: 키가 없으면 503 (앱은 기본 분석으로)', async () => {
  const res = mockRes(); await handler(req({ prompt: 'x' }), res, { ...env, ANTHROPIC_API_KEY: '' });
  assert.equal(res.statusCode, 503);
});

test('AI 함수: 로그인 토큰이 없거나 틀리면 401, Anthropic은 부르지 않음', async () => {
  let called = 0;
  const f = async (url) => { if (url.includes('anthropic')) called++; return { ok: false, status: 401, json: async () => ({}) }; };
  let res = mockRes(); await handler(req({ prompt: 'x' }, ''), res, env, f); assert.equal(res.statusCode, 401);
  res = mockRes(); await handler(req({ prompt: 'x' }), res, env, f); assert.equal(res.statusCode, 401);
  assert.equal(called, 0);
});

test('AI 함수: 로그인 사용자 → JSON 결과만 돌려줌, 키는 응답에 없음', async () => {
  let sent;
  const f = async (url, o) => {
    if (url.includes('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: 'u1' }) };
    sent = { url, o };
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '```json\n{"answer":["좋아요"]}\n```' }] }) };
  };
  const res = mockRes(); await handler(req({ prompt: '질문', tier: 'quick' }), res, env, f);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { result: { answer: ['좋아요'] } });
  assert.equal(JSON.parse(sent.o.body).model, 'claude-haiku-5-5');
  assert.doesNotMatch(res.body, /"k"|x-api-key/);
});

test('AI 함수: 사용량 초과는 429', async () => {
  const f = async (url) => url.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'u2' }) } : { ok: false, status: 429, json: async () => ({}) };
  const res = mockRes(); await handler(req({ prompt: 'x' }), res, env, f);
  assert.equal(res.statusCode, 429);
});

test('AI 함수: 캡처 이미지는 이미지 블록으로 Anthropic에 전달, 응답에 이미지·키 없음', async () => {
  let sent;
  const f = async (url, o) => {
    if (url.includes('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: 'u3' }) };
    sent = JSON.parse(o.body);
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"items":[]}' }] }) };
  };
  const res = mockRes(); await handler(req({ prompt: '읽어 줘', tier: 'quick', images: [{ type: 'image/png', data: 'iVBORw0KGgo=' }] }), res, env, f);
  assert.equal(res.statusCode, 200);
  const c = sent.messages[0].content;
  assert.equal(c[0].type, 'image'); assert.equal(c[0].source.media_type, 'image/png'); assert.equal(c[1].type, 'text');
  assert.equal(sent.model, 'claude-sonnet-5-5', '이미지는 기본 모델로');
  assert.match(sent.system, /카드번호/);
  assert.doesNotMatch(res.body, /iVBORw0KGgo/);
});

test('AI 함수: 이미지 형식이 틀리거나 4장 이상이면 400, Anthropic은 부르지 않음', async () => {
  let called = 0;
  const f = async (url) => { if (url.includes('anthropic')) called++; return { ok: true, status: 200, json: async () => ({ id: 'u4' }) }; };
  for (const images of [[{ type: 'text/html', data: 'aGk=' }], [{ type: 'image/png', data: 'not base64!' }], Array(4).fill({ type: 'image/png', data: 'aGk=' })]) {
    const res = mockRes(); await handler(req({ prompt: 'x', images }), res, env, f); assert.equal(res.statusCode, 400);
  }
  assert.equal(called, 0);
  assert.deepEqual(imageBlocks(undefined), []);
});

test('JSON 꺼내기: 코드 블록·앞뒤 문장 처리', () => {
  assert.deepEqual(parseJsonText('결과: {"a":1} 끝'), { a: 1 });
  assert.equal(parseJsonText('없음'), null);
});

const genv = { GEMINI_API_KEY: 'gk-secret', SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: 'anon' };
const gemOk = (text, calls) => async (url, o) => {
  if (url.includes('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: 'g' + Math.random() }) };
  calls.push({ url, o, body: JSON.parse(o.body) });
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '생각 중', thought: true }, { text }] }, finishReason: 'STOP' }] }) };
};

test('AI 함수: Gemini 키만 있으면 gemini-2.5-flash로 묻고 JSON만 돌려줌 (키는 헤더로, 응답에 없음)', async () => {
  const calls = []; const res = mockRes();
  await handler(req({ prompt: '분석해 줘', tier: 'quick' }), res, genv, gemOk('{"answer":["좋아요"]}', calls));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { result: { answer: ['좋아요'] } }, '생각(thought) 부분은 빼고 답만');
  const c = calls[0];
  assert.match(c.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:generateContent$/);
  assert.doesNotMatch(c.url, /key=/, '키를 주소에 넣지 않음');
  assert.equal(c.o.headers['x-goog-api-key'], 'gk-secret');
  assert.equal(c.body.generationConfig.response_mime_type, 'application/json');
  assert.match(c.body.system_instruction.parts[0].text, /카드번호/);
  assert.equal(c.body.contents[0].parts.at(-1).text, '분석해 줘');
  assert.doesNotMatch(res.body, /gk-secret/);
});

test('AI 함수: Gemini에도 캡처 이미지가 inline_data로 전달됨', async () => {
  const calls = []; const res = mockRes();
  await handler(req({ prompt: '읽어 줘', images: [{ type: 'image/jpeg', data: 'aGVsbG8=' }] }), res, { ...genv, GEMINI_MODEL: 'gemini-2.5-flash' }, gemOk('```json\n{"items":[{"amount":5600}]}\n```', calls));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body).result.items[0].amount, 5600);
  const parts = calls[0].body.contents[0].parts;
  assert.deepEqual(parts[0], { inline_data: { mime_type: 'image/jpeg', data: 'aGVsbG8=' } });
  assert.equal(parts[1].text, '읽어 줘');
});

test('AI 함수: Gemini 사용량 초과는 429, 다른 오류는 503', async () => {
  for (const [st, want] of [[429, 429], [500, 503], [400, 503]]) {
    const f = async (url) => url.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'q' + st }) } : { ok: false, status: st, json: async () => ({}) };
    const res = mockRes(); await handler(req({ prompt: 'x' }), res, genv, f); assert.equal(res.statusCode, want);
  }
});

test('AI 함수: 어떤 AI를 쓸지 고르기', async () => {
  const { pickProvider } = await import('../api/assistant.js');
  assert.equal(pickProvider({}), null);
  assert.equal(pickProvider({ GEMINI_API_KEY: 'g' }), 'gemini');
  assert.equal(pickProvider({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' }), 'anthropic');
  assert.equal(pickProvider({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g', AI_PROVIDER: 'gemini' }), 'gemini');
  assert.equal(pickProvider({ ANTHROPIC_API_KEY: 'a', AI_PROVIDER: 'gemini' }), null);
});

test('AI 함수: GET은 연결된 AI 종류만 알려 주고 키는 보내지 않음', async () => {
  let res = mockRes(); await handler({ method: 'GET', headers: {} }, res, genv);
  assert.deepEqual(JSON.parse(res.body), { ready: true, provider: 'gemini', model: 'gemini-2.5-flash' });
  assert.doesNotMatch(res.body, /gk-secret/);
  res = mockRes(); await handler({ method: 'GET', headers: {} }, res, {});
  assert.deepEqual(JSON.parse(res.body), { ready: false, provider: null, model: null });
});

test('AI 함수: 시스템 지시에 한국어 답변 요구 (Gemini · Anthropic 공통)', async () => {
  const calls = []; const res = mockRes();
  await handler(req({ prompt: 'x' }), res, genv, gemOk('{"a":1}', calls));
  assert.match(calls[0].body.system_instruction.parts[0].text, /한국어/);
});

test('AI 함수: 출력 한도에 걸려 JSON이 끊기면 502 truncated (Gemini · Anthropic)', async () => {
  const fG = async (url) => url.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'tr1' }) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"benefits":[{"name":"도서 할' }] }, finishReason: 'MAX_TOKENS' }] }) };
  let res = mockRes(); await handler(req({ prompt: 'x' }), res, genv, fG);
  assert.equal(res.statusCode, 502); assert.deepEqual(JSON.parse(res.body), { error: 'truncated' });
  const fA = async (url) => url.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'tr2' }) } : { ok: true, status: 200, json: async () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"a":[1,' }] }) };
  res = mockRes(); await handler(req({ prompt: 'x' }), res, { ...env }, fA);
  assert.deepEqual(JSON.parse(res.body), { error: 'truncated' });
});

test('AI 함수: 기본 등급은 긴 답(Anthropic 4096 · Gemini 16384 토큰)을 받을 수 있음', async () => {
  const calls = []; const res = mockRes();
  await handler(req({ prompt: 'x', tier: 'default' }), res, genv, gemOk('{"a":1}', calls));
  assert.equal(calls[0].body.generationConfig.maxOutputTokens, 16384);
});
