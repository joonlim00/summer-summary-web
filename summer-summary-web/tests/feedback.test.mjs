// npm test — 건의사항 서버 함수 (외부 호출 없음: 메일·Supabase는 가짜 fetch)
import test from 'node:test';
import assert from 'node:assert/strict';
import { handler, normFeedback, mailOf } from '../api/feedback.js';

function mockRes() { const r = { statusCode: 0, headers: {}, body: '' }; r.setHeader = (k, v) => (r.headers[k] = v); r.end = (b) => (r.body = b); return r; }
const req = (body, auth = 'Bearer tok') => ({ method: 'POST', headers: { authorization: auth }, body });
const base = { SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_ANON_KEY: 'anon' };
const OWNER = 'owner@example.com';
let n = 0;
/** 가짜 fetch: 로그인 확인 · Resend · submit_feedback */
function fake({ mailOk = true, rpcOk = true, rpcBody = { ok: true, id: 1 } } = {}) {
  const calls = [], uid = 'u' + ++n;
  const f = async (url, o = {}) => {
    calls.push({ url, o, body: o.body ? JSON.parse(o.body) : null });
    if (url.endsWith('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: uid, email: 'user@example.com' }) };
    if (url.includes('api.resend.com')) return { ok: mailOk, status: mailOk ? 200 : 500, json: async () => ({}) };
    if (url.includes('/rest/v1/rpc/submit_feedback')) return { ok: rpcOk, status: rpcOk ? 200 : 500, json: async () => rpcBody };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { f, calls };
}
const good = { kind: 'idea', title: '납부 알림', message: '반복 주기를 더 고를 수 있으면 좋겠어요.', contact: 'me@example.com', page: 'setup' };

test('건의사항: Supabase 설정이 없으면 503', async () => {
  const res = mockRes(); await handler(req(good), res, {}); assert.equal(res.statusCode, 503);
});

test('건의사항: 로그인 토큰이 없으면 401, 메일·저장 안 함', async () => {
  const { f, calls } = fake(); const res = mockRes();
  await handler(req(good, ''), res, { ...base, RESEND_API_KEY: 're_x', FEEDBACK_TO_EMAIL: OWNER }, f);
  assert.equal(res.statusCode, 401); assert.equal(calls.length, 0);
});

test('건의사항: 내용이 너무 짧으면 400', async () => {
  const { f } = fake(); const res = mockRes();
  await handler(req({ message: '짧음' }), res, base, f); assert.equal(res.statusCode, 400);
});

test('건의사항: 메일 키·받는 주소가 있으면 메일 + Supabase 보관 (받는 주소는 환경변수에서만)', async () => {
  const { f, calls } = fake(); const res = mockRes();
  await handler(req({ ...good, message: '<script>x</script> 버튼이 안 눌려요' }), res, { ...base, RESEND_API_KEY: 're_x', FEEDBACK_TO_EMAIL: `${OWNER}, second@example.com` }, f);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true, stored: true, emailed: true });
  const mail = calls.find((c) => c.url.includes('resend')).body;
  assert.deepEqual(mail.to, [OWNER, 'second@example.com']);
  assert.equal(mail.reply_to, 'me@example.com');
  assert.match(mail.subject, /개선 아이디어 · 납부 알림/);
  assert.doesNotMatch(mail.html, /<script>/);
  assert.match(mail.text, /보낸 계정: user@example\.com/);
  const rpc = calls.find((c) => c.url.includes('submit_feedback'));
  assert.equal(rpc.o.headers.authorization, 'Bearer tok', '사용자 본인 토큰으로 저장');
  assert.equal(rpc.body.p_emailed, true);
  assert.doesNotMatch(res.body, new RegExp(OWNER), '응답에 받는 주소 없음');
});

test('건의사항: 메일 키가 아직 없으면 Supabase에만 저장하고 성공', async () => {
  const { f, calls } = fake(); const res = mockRes();
  await handler(req(good), res, { ...base, FEEDBACK_TO_EMAIL: OWNER }, f);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true, stored: true, emailed: false });
  assert.ok(!calls.some((c) => c.url.includes('resend')));
  assert.equal(calls.find((c) => c.url.includes('submit_feedback')).body.p_emailed, false);
});

test('건의사항: 저장이 안 돼도 메일이 가면 성공, 둘 다 안 되면 503', async () => {
  let x = fake({ rpcOk: false }), res = mockRes();
  await handler(req(good), res, { ...base, RESEND_API_KEY: 're_x', FEEDBACK_TO_EMAIL: OWNER }, x.f);
  assert.equal(res.statusCode, 200); assert.deepEqual(JSON.parse(res.body), { ok: true, stored: false, emailed: true });
  x = fake({ rpcOk: false, mailOk: false }); res = mockRes();
  await handler(req(good), res, { ...base, RESEND_API_KEY: 're_x', FEEDBACK_TO_EMAIL: OWNER }, x.f);
  assert.equal(res.statusCode, 503);
});

test('건의사항: 데이터베이스가 사용량을 막으면 429', async () => {
  const { f } = fake({ rpcBody: { ok: false, error: 'rate_limited' } }); const res = mockRes();
  await handler(req(good), res, base, f); assert.equal(res.statusCode, 429);
});

test('건의사항: 같은 사용자가 10분에 6번째로 보내면 429', async () => {
  const { f } = fake(); let last;
  for (let i = 0; i < 6; i++) { last = mockRes(); await handler(req(good), last, base, f); }
  assert.equal(last.statusCode, 429);
});

test('건의사항 입력 정리: 유형·길이·제목 기본값', () => {
  const x = normFeedback({ kind: 'weird', message: '  첫 줄 내용입니다\n둘째 줄  ', page: '#setup!' });
  assert.equal(x.kind, 'other'); assert.equal(x.title, '첫 줄 내용입니다'); assert.equal(x.page, 'setup');
  assert.equal(normFeedback({ message: 'a'.repeat(5000) }).message.length, 3000);
  assert.equal(normFeedback(null), null);
  assert.match(mailOf(x, '').text, /보낸 계정: \(알 수 없음\)/);
});
