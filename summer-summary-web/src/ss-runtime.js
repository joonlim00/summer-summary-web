/* Summer Summary. 웹 런타임
   아티팩트 버전이 쓰던 claude.use('db' | 'user' | 'sample')를 같은 모양으로 만들어, app.js를 고치지 않고 Supabase에 저장한다.
   - db     : app_docs 표 하나에 문서(설정 · 거래 · 달별 기록)를 저장. 읽기는 RLS(내 행만), 쓰기는 put_doc() 함수만.
   - user   : Supabase 로그인 사용자 id
   - sample : /api/assistant 서버 함수 (AI 키는 서버 환경변수에만 있음)
   충돌 방지: 문서마다 '마지막으로 본 버전'을 함께 보내고, 그사이 다른 기기·탭에서 바뀌었으면 서버가 거절한다.
             거절되면 서버의 최신 내용으로 화면을 되돌리고 알려 준다 (오래 열어 둔 탭이 최신 설정을 덮어쓰지 못함).
   이 파일에는 키가 없다. 공개용 anon 키와 주소는 빌드 때 만들어지는 config.js에서 읽는다. */
(function () {
  'use strict';
  /** @type {Partial<SSConfig>} */
  const CFG = window.SS_CONFIG || {};
  const root = document.documentElement;
  const reveal = () => root.classList.remove('ss-wait');
  setTimeout(reveal, 5000);

  /* 체험 페이지: 계정 연결 없이 앱의 '이 브라우저에만 저장' 모드 + 예시 데이터 */
  if (window.SS_DEMO_PAGE) { reveal(); return; }

  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || !window.supabase || !window.supabase.createClient) {
    reveal();
    console.warn('[Summer Summary] config.js 또는 Supabase 라이브러리가 없어 이 브라우저에만 저장합니다.');
    return;
  }

  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  window.SS_SB = sb;

  const toLogin = () => {
    const next = location.pathname.replace(/^\//, '') || 'index.html';
    location.replace('login.html?next=' + encodeURIComponent(next));
    return new Promise(() => {});
  };
  const sessionP = sb.auth.getSession().then((r) => (r && r.data && r.data.session) || null, () => null);
  async function session() {
    const s = await sessionP;
    if (!s) return toLogin();
    return s;
  }
  sessionP.then((s) => { if (s) { reveal(); window.SS_ACCOUNT = { email: (s.user && s.user.email) || '' }; } else toLogin(); });
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.replace('login.html'); });
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('[data-signout]') : null;
    if (b) { e.preventDefault(); sb.auth.signOut().finally(() => location.replace('login.html')); }
  });

  /* ---------------- 알림 (앱의 #toast를 빌려 씀) ---------------- */
  let tT;
  function notice(msg) {
    const t = document.getElementById('toast');
    if (!t) { console.warn(msg); return; }
    const m = document.getElementById('tmsg') || t, act = document.getElementById('tact');
    m.textContent = msg; if (act) act.hidden = true; t.classList.add('show');
    clearTimeout(tT); tT = setTimeout(() => t.classList.remove('show'), 7000);
  }

  /* ---------------- 문서 저장소 ---------------- */
  const srv = new Map();   // path → 서버에서 확인한 {version, data, deleted, parent, id}
  const view = new Map();  // path → 화면에 보이는 값 (서버 + 아직 저장 중인 내 변경)
  const pend = new Map();  // path → 저장 중인 쓰기 수
  const chains = new Map();
  const docSubs = new Map(), colSubs = new Map();
  let uid = null, loadP = null, loaded = false, maxAt = null, channel = null, lastCatch = 0;
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const parentOf = (p) => p.split('/').slice(0, -1).join('/');
  const idOf = (p) => p.split('/').pop();

  function checkPath(p) {
    if (!uid || typeof p !== 'string' || !p.startsWith(`data/users/${uid}/`) || p.includes('..')) {
      throw Object.assign(new Error('허용되지 않은 저장 경로예요'), { code: 'permission-denied' });
    }
  }

  async function fetchRows(since) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from('app_docs').select('path,parent,doc_id,data,version,deleted,updated_at').eq('user_id', uid);
      if (since) q = q.gte('updated_at', since);
      const { data, error } = await q.order('path').range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }

  function applyRow(r) {
    if (!r || !r.path) return false;
    const cur = srv.get(r.path);
    if (cur && cur.version >= r.version) return false;
    const d = { version: r.version, data: r.deleted ? null : r.data, deleted: !!r.deleted, parent: r.parent || parentOf(r.path), id: r.doc_id || idOf(r.path) };
    srv.set(r.path, d);
    if (r.updated_at && (!maxAt || r.updated_at > maxAt)) maxAt = r.updated_at;
    if (!pend.get(r.path)) { view.set(r.path, d); dirty(r.path, d.parent); }
    return true;
  }

  function load() {
    if (loadP) return loadP;
    loadP = (async () => {
      const s = await session();
      uid = s.user.id;
      let err;
      for (let i = 0; i < 3; i++) {
        try { for (const r of await fetchRows(null)) applyRow(r); loaded = true; subscribe(); flushAll(); return; }
        catch (e) { err = e; await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); }
      }
      loadP = null;
      throw err;
    })();
    return loadP;
  }

  function subscribe() {
    if (channel) return;
    let broke = false;
    channel = sb.channel('ss-docs-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'user_id=eq.' + uid }, (p) => applyRow(p.new))
      .subscribe((st) => {
        if (st === 'SUBSCRIBED') { if (broke) catchUp(true); broke = false; }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') broke = true;
      });
  }

  /* 화면을 다시 열었을 때·인터넷이 돌아왔을 때 놓친 변경만 가져옴 */
  async function catchUp(force) {
    if (!loaded || (!force && Date.now() - lastCatch < 15000)) return;
    lastCatch = Date.now();
    const since = maxAt ? new Date(Date.parse(maxAt) - 10000).toISOString() : null;
    try { for (const r of await fetchRows(since)) applyRow(r); } catch (e) { /* 다음 기회에 */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') catchUp(); });
  window.addEventListener('online', () => catchUp(true));

  /* 변경 알림은 모아서 한 번에 (실시간 이벤트가 몰려도 화면은 한 번만 다시 그림) */
  const dirtyDocs = new Set(), dirtyCols = new Set();
  let flushT = null;
  function dirty(path, parent) {
    dirtyDocs.add(path); if (parent) dirtyCols.add(parent);
    if (!flushT) flushT = setTimeout(flush, 30);
  }
  function flushAll() {
    for (const p of docSubs.keys()) dirtyDocs.add(p);
    for (const p of colSubs.keys()) dirtyCols.add(p);
    flush();
  }
  function flush() {
    flushT = null;
    if (!loaded) return;
    const ds = [...dirtyDocs], cs = [...dirtyCols];
    dirtyDocs.clear(); dirtyCols.clear();
    for (const p of ds) for (const s of docSubs.get(p) || []) s.cb(docSnap(p));
    for (const p of cs) for (const s of colSubs.get(p) || []) s.cb(colSnap(p));
  }
  const meta = (p) => ({ fromCache: false, hasPendingWrites: p ? !!pend.get(p) : [...pend.values()].some(Boolean) });
  function docSnap(path) {
    const d = view.get(path), ex = !!(d && !d.deleted && d.data != null);
    return { id: idOf(path), exists: ex, data: () => (ex ? clone(d.data) : undefined), metadata: meta(path) };
  }
  function colSnap(cp) {
    const docs = [];
    for (const [p, d] of view) if (d.parent === cp && !d.deleted && d.data != null) docs.push({ id: d.id, exists: true, data: () => clone(d.data) });
    docs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { docs, size: docs.length, empty: !docs.length, metadata: meta(null), forEach: (f) => docs.forEach(f) };
  }
  function listen(map, key, cb, err) {
    const s = { cb: (x) => { try { cb(x); } catch (e) { console.error(e); } } };
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(s);
    load().then(() => { if (map === docSubs) s.cb(docSnap(key)); else s.cb(colSnap(key)); },
      (e) => { console.error(e); if (err) err(e); });
    return () => map.get(key) && map.get(key).delete(s);
  }

  /* ---------------- 쓰기 ---------------- */
  function codeOf(e) {
    const m = String((e && (e.message || e.code)) || '');
    if (/quota_exceeded|app_docs_size/.test(m)) return 'quota_exceeded';
    if (/not_signed_in|JWT|jwt|401/.test(m)) return 'unauthenticated';
    if (/bad_path|42501|permission/.test(m)) return 'permission-denied';
    return 'unavailable';
  }
  function put(path, data, deleted) {
    checkPath(path);
    const parent = parentOf(path), id = idOf(path);
    const body = deleted ? null : clone(data);
    pend.set(path, (pend.get(path) || 0) + 1);
    view.set(path, { version: (srv.get(path) || {}).version || 0, data: body, deleted: !!deleted, parent, id });
    dirty(path, parent);
    const run = async () => {
      const base = (srv.get(path) || {}).version || 0;
      let res;
      try {
        let r = await sb.rpc('put_doc', { p_path: path, p_parent: parent, p_doc_id: id, p_data: body, p_base: base, p_deleted: !!deleted });
        if (r.error && codeOf(r.error) === 'unauthenticated') {
          await sb.auth.refreshSession();
          r = await sb.rpc('put_doc', { p_path: path, p_parent: parent, p_doc_id: id, p_data: body, p_base: base, p_deleted: !!deleted });
        }
        if (r.error) throw r.error;
        res = r.data;
      } catch (e) {
        settle(path);
        const c = codeOf(e);
        if (c === 'unauthenticated') { toLogin(); }
        throw Object.assign(new Error((e && e.message) || '저장하지 못했어요'), { code: c });
      }
      if (res && res.ok) {
        srv.set(path, { version: res.version, data: body, deleted: !!deleted, parent, id });
        settle(path);
        return;
      }
      /* 거절: 그사이 다른 기기·탭에서 먼저 바뀜 → 서버 내용으로 되돌리고 알림 (덮어쓰지 않음) */
      srv.set(path, { version: res ? res.version : 0, data: res ? res.data : null, deleted: res ? !!res.deleted : true, parent, id });
      settle(path);
      window.dispatchEvent(new CustomEvent('ss-conflict', { detail: { path } }));
      notice(path.endsWith('/ledger')
        ? '다른 기기나 탭에서 설정이 먼저 바뀌어, 방금 바꾼 설정은 저장하지 않고 최신 내용을 불러왔어요. 다시 확인해 주세요.'
        : '다른 기기나 탭에서 먼저 바뀐 기록이 있어 최신 내용을 불러왔어요. 방금 고친 내용을 다시 확인해 주세요.');
    };
    const prev = chains.get(path) || Promise.resolve();
    const p = prev.then(run, run);
    chains.set(path, p.catch(() => {}));
    return p;
  }
  function settle(path) {
    const n = (pend.get(path) || 1) - 1;
    if (n > 0) { pend.set(path, n); return; }
    pend.delete(path);
    const s = srv.get(path);
    if (s) view.set(path, s); else view.delete(path);
    dirty(path, parentOf(path));
  }

  function docRef(path) {
    return {
      id: idOf(path), path,
      collection: (name) => colRef(path + '/' + name),
      onSnapshot: (cb, err) => listen(docSubs, path, cb, err),
      get: async () => { await load(); return docSnap(path); },
      set: async (data) => { await load(); return put(path, data, false); },
      delete: async () => { await load(); return put(path, null, true); },
    };
  }
  function colRef(path) {
    return {
      id: idOf(path), path,
      doc: (id) => docRef(path + '/' + String(id)),
      onSnapshot: (cb, err) => listen(colSubs, path, cb, err),
      get: async () => { await load(); return colSnap(path); },
    };
  }
  const dbApi = { doc: (p) => docRef(String(p)), collection: (p) => colRef(String(p)) };

  /* ---------------- AI (서버 함수) ---------------- */
  /* 캡처 이미지(Blob) → {type, data(base64)}. 앱이 미리 줄여서 넘기지만, 너무 크면 보내지 않는다. */
  async function toB64(blob) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 0x8000)));
    return { type: blob.type || 'image/jpeg', data: btoa(bin) };
  }
  const sampleApi = {
    async limits() { return { images: CFG.ai !== false }; },
    async json(prompt, opts) {
      if (CFG.ai === false) throw { code: 'unavailable' };
      const s = await session();
      const imgs = opts && Array.isArray(opts.images) ? opts.images.slice(0, 3) : [];
      let images;
      try { images = await Promise.all(imgs.map(toB64)); } catch (e) { throw { code: 'bad_image' }; }
      if (images.some((x) => x.data.length > 1400000)) throw { code: 'too_large' };
      let r;
      try {
        r = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + s.access_token },
          body: JSON.stringify({ prompt: String(prompt || ''), tier: (opts && opts.modelTier) || 'default', ...(images.length ? { images } : {}) }),
          signal: opts && opts.signal,
        });
      } catch (e) { throw { code: 'unavailable' }; }
      if (r.status === 400 && images.length) throw { code: 'bad_image' };
      if (r.status === 429) throw { code: 'rate_limited' };
      if (r.status === 502) { const e = await r.json().catch(() => null); throw { code: e && e.error === 'truncated' ? 'truncated' : 'invalid_json' }; }
      if (!r.ok) throw { code: 'unavailable' };
      const j = await r.json().catch(() => null);
      if (!j || typeof j.result !== 'object' || j.result === null) throw { code: 'invalid_json' };
      return j.result;
    },
  };

  /* 건의사항 보내기 → /api/feedback (메일 + Supabase 보관은 서버가 처리, 받는 주소는 서버 환경변수에만 있음) */
  window.SS_FEEDBACK = {
    async send(payload) {
      const s = await session();
      let r;
      try {
        r = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + s.access_token },
          body: JSON.stringify(payload || {}),
        });
      } catch (e) { throw { code: 'unavailable' }; }
      if (r.status === 429) throw { code: 'rate_limited' };
      if (r.status === 400) throw { code: 'bad_request' };
      if (!r.ok) throw { code: 'unavailable' };
      const j = await r.json().catch(() => null);
      if (!j || !j.ok) throw { code: 'unavailable' };
      return { stored: !!j.stored, emailed: !!j.emailed };
    },
  };

  window.claude = {
    async use(name) {
      if (name === 'db') { await session(); return dbApi; }
      if (name === 'user') { const s = await session(); return { id: async () => s.user.id }; }
      if (name === 'sample') return CFG.ai === false ? null : sampleApi;
      return null;
    },
  };

  /* 저장된 종가 읽기 어댑터 설정 (closes-adapter.js가 사용, 종가 기능을 켰을 때만) */
  if (CFG.closes) {
    window.SS_SUPABASE = {
      url: CFG.supabaseUrl,
      anonKey: CFG.supabaseAnonKey,
      getAccessToken: async () => { const r = await sb.auth.getSession(); return r.data.session && r.data.session.access_token; },
    };
  }
})();
