/* 테스트 전용 가짜 Supabase (브라우저 안). 서버 = localStorage, 실시간 = BroadcastChannel.
   put_doc은 supabase/01_app_docs.sql과 같은 규칙(경로 소유 · 버전 확인 · 삭제 표시)을 따른다. */
(function () {
  const K = 'mock-db', S = 'mock-session';
  const load = () => JSON.parse(localStorage.getItem(K) || '{}');
  const save = (d) => localStorage.setItem(K, JSON.stringify(d));
  const bc = new BroadcastChannel('mock-rt');
  const listeners = [];
  bc.onmessage = (e) => { if (!window.MOCK_RT_OFF) for (const l of listeners) l(e.data); };
  window.MOCK = { rpcCalls: 0, rejectNext: 0 };
  function createClient() {
    const sess = () => JSON.parse(localStorage.getItem(S) || 'null');
    const auth = {
      getSession: async () => ({ data: { session: sess() } }),
      refreshSession: async () => ({ data: { session: sess() } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { localStorage.removeItem(S); return {}; },
      signInWithOtp: async () => ({ error: null }),
      signInWithPassword: async ({ email, password }) => {
        const pw = localStorage.getItem('mock-pw') || 'temp-pass-1';
        if (email !== 'tester@example.com' || password !== pw) return { data: {}, error: { message: 'Invalid login credentials' } };
        localStorage.setItem(S, JSON.stringify({ access_token: 't', user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email } }));
        return { data: {}, error: null };
      },
      updateUser: async ({ password }) => {
        if (!sess()) return { error: { message: 'not signed in' } };
        if (password === (localStorage.getItem('mock-pw') || 'temp-pass-1')) return { error: { message: 'New password should be different from the old password.' } };
        localStorage.setItem('mock-pw', password); return { data: {}, error: null };
      },
      verifyOtp: async ({ token }) => { if (token !== '123456') return { error: { message: 'bad' } }; localStorage.setItem(S, JSON.stringify({ access_token: 't', user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'tester@example.com' } })); return { error: null }; },
    };
    function from(table) {
      const f = { eq: {}, gte: null, lo: 0, hi: 1e9 };
      const b = {
        select() { return b; }, eq(k, v) { f.eq[k] = v; return b; }, gte(k, v) { f.gte = [k, v]; return b; }, order() { return b; },
        range(lo, hi) { f.lo = lo; f.hi = hi; return b; },
        then(ok, no) {
          const u = sess();
          if (!u) return Promise.resolve({ data: [], error: null }).then(ok, no);
          let rows = Object.values(load()).filter((r) => r.user_id === u.user.id && (!f.eq.user_id || r.user_id === f.eq.user_id));
          if (f.gte) rows = rows.filter((r) => r[f.gte[0]] >= f.gte[1]);
          rows.sort((a, b) => (a.path < b.path ? -1 : 1));
          return Promise.resolve({ data: rows.slice(f.lo, f.hi + 1).map((r) => JSON.parse(JSON.stringify(r))), error: null }).then(ok, no);
        },
      };
      return b;
    }
    async function rpc(name, a) {
      await new Promise((r) => setTimeout(r, 5));
      window.MOCK.rpcCalls++;
      const u = sess(); if (!u) return { data: null, error: { message: 'not_signed_in' } };
      if (window.MOCK.failNext) { window.MOCK.failNext--; throw new TypeError('Failed to fetch'); }
      const uid = u.user.id;
      if (name !== 'put_doc') return { data: null, error: { message: 'unknown rpc' } };
      if (!a.p_path.startsWith(`data/users/${uid}/`) || a.p_path.includes('..')) return { data: null, error: { message: 'bad_path', code: '42501' } };
      const db = load(), k = uid + '|' + a.p_path, cur = db[k];
      let res;
      if (cur) {
        if (a.p_base != null && cur.version !== a.p_base) return { data: { ok: false, version: cur.version, data: cur.data, deleted: cur.deleted }, error: null };
        Object.assign(cur, { data: a.p_deleted ? null : a.p_data, deleted: !!a.p_deleted, version: cur.version + 1, updated_at: new Date().toISOString(), parent: a.p_parent, doc_id: a.p_doc_id });
        res = { ok: true, version: cur.version };
      } else {
        if (a.p_base) return { data: { ok: false, version: 0, data: null, deleted: true }, error: null };
        if (a.p_deleted) return { data: { ok: true, version: 0 }, error: null };
        db[k] = { user_id: uid, path: a.p_path, parent: a.p_parent, doc_id: a.p_doc_id, data: a.p_data, version: 1, deleted: false, updated_at: new Date().toISOString() };
        res = { ok: true, version: 1 };
      }
      save(db);
      const row = JSON.parse(JSON.stringify(db[k]));
      bc.postMessage(row);
      if (!window.MOCK_RT_OFF) setTimeout(() => { for (const l of listeners) l(row); }, 15);
      return { data: res, error: null };
    }
    function channel() {
      const c = {
        on(_t, _f, cb) { listeners.push((row) => cb({ new: row })); return c; },
        subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; },
      };
      return c;
    }
    return { auth, from, rpc, channel };
  }
  window.supabase = { createClient };
})();
