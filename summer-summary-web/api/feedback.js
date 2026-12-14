// Vercel 서버 함수: POST /api/feedback
// 앱의 '건의사항 보내기'를 받아 (1) 내 메일로 보내고 (2) Supabase feedback 표에 남긴다.
// - 받는 주소는 코드에 없다. Vercel 환경변수 FEEDBACK_TO_EMAIL에서만 읽는다(쉼표로 여러 개 가능).
// - 메일 발송은 Resend(RESEND_API_KEY). 키가 아직 없으면 메일은 건너뛰고 Supabase에만 저장한다.
// - 저장은 로그인한 사용자 본인 토큰으로 submit_feedback()을 부른다(supabase/03_feedback.sql). service_role 키는 쓰지 않는다.
// - 메일·저장 둘 다 실패해야 503. 하나라도 되면 성공으로 알려 준다.
const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 5;
const hits = new Map();
export const KINDS = { bug: '버그 신고', idea: '개선 아이디어', question: '질문', other: '기타' };
const LIMITS = { title: 80, message: 3000, contact: 120, page: 30 };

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
  for await (const c of req) { raw += c; if (raw.length > 20000) throw new Error('too_large'); }
  return JSON.parse(raw || '{}');
}

const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}$/.test(s);

/** 요청 본문 검사 → { kind, title, message, contact, page } 또는 null */
export function normFeedback(b) {
  if (!b || typeof b !== 'object') return null;
  const kind = KINDS[b.kind] ? b.kind : 'other';
  const message = clean(b.message, LIMITS.message);
  if (message.length < 5) return null;
  const title = clean(b.title, LIMITS.title) || message.split('\n')[0].slice(0, 40);
  return { kind, title, message, contact: clean(b.contact, LIMITS.contact), page: clean(b.page, LIMITS.page).replace(/[^a-z0-9_-]/gi, '') };
}

/** 메일 내용 (텍스트 + HTML). 사용자가 쓴 글은 모두 이스케이프한다. */
export function mailOf(f, account) {
  const subject = `[Summer Summary 건의] ${KINDS[f.kind]} · ${f.title}`.slice(0, 140);
  const rows = [['유형', KINDS[f.kind]], ['제목', f.title], ['보낸 계정', account || '(알 수 없음)'], ['답변받을 연락처', f.contact || '(적지 않음)'], ['보낸 화면', f.page || '-']];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + f.message;
  const html = `<div style="font-family:sans-serif;font-size:14px;line-height:1.6"><table style="border-collapse:collapse;margin-bottom:14px">${rows.map(([k, v]) => `<tr><td style="color:#777;padding:2px 14px 2px 0">${escHtml(k)}</td><td>${escHtml(v)}</td></tr>`).join('')}</table><div style="white-space:pre-wrap;border-top:1px solid #ddd;padding-top:12px">${escHtml(f.message)}</div></div>`;
  return { subject, text, html };
}

export async function handler(req, res, env = process.env, fetchImpl = fetch) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const sbUrl = (env.SUPABASE_URL || '').replace(/\/$/, ''), anon = env.SUPABASE_ANON_KEY;
  if (!sbUrl || !anon) return json(res, 503, { error: 'unavailable' });

  const auth = String(req.headers.authorization || '');
  if (!/^Bearer\s+\S+$/.test(auth)) return json(res, 401, { error: 'unauthenticated' });
  const who = await fetchImpl(sbUrl + '/auth/v1/user', { headers: { apikey: anon, authorization: auth } }).catch(() => null);
  if (!who || !who.ok) return json(res, 401, { error: 'unauthenticated' });
  const user = await who.json().catch(() => null);
  if (!user || !user.id) return json(res, 401, { error: 'unauthenticated' });

  const now = Date.now(), h = (hits.get(user.id) || []).filter((t) => now - t < WINDOW_MS);
  if (h.length >= MAX_PER_WINDOW) return json(res, 429, { error: 'rate_limited' });

  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { error: 'bad_request' }); }
  const f = normFeedback(body);
  if (!f) return json(res, 400, { error: 'bad_request' });
  h.push(now); hits.set(user.id, h);

  // 1) 메일 (키와 받는 주소가 모두 있을 때만)
  const to = String(env.FEEDBACK_TO_EMAIL || '').split(',').map((s) => s.trim()).filter(isEmail);
  let emailed = false;
  if (env.RESEND_API_KEY && to.length) {
    const m = mailOf(f, user.email);
    const r = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({ from: env.FEEDBACK_FROM_EMAIL || 'Summer Summary <onboarding@resend.dev>', to, subject: m.subject, text: m.text, html: m.html, ...(isEmail(f.contact) ? { reply_to: f.contact } : {}) }),
    }).catch(() => null);
    emailed = !!(r && r.ok);
  }

  // 2) Supabase 보관 (사용자 본인 토큰으로, 표 직접 쓰기 대신 함수)
  let stored = false, limited = false;
  const r2 = await fetchImpl(sbUrl + '/rest/v1/rpc/submit_feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: anon, authorization: auth },
    body: JSON.stringify({ p_kind: f.kind, p_title: f.title, p_message: f.message, p_contact: f.contact || null, p_page: f.page || null, p_emailed: emailed }),
  }).catch(() => null);
  if (r2 && r2.ok) {
    const j = await r2.json().catch(() => null);
    stored = !!(j && j.ok);
    limited = !!(j && j.error === 'rate_limited');
  }

  if (!stored && !emailed) return json(res, limited ? 429 : 503, { error: limited ? 'rate_limited' : 'unavailable' });
  return json(res, 200, { ok: true, stored, emailed });
}

export default function (req, res) { return handler(req, res); }
