// 빌드: src/ 조각을 public/으로 합치고, 환경변수에서 config.js를 만든다.
//   node scripts/build.mjs
// 필요한 환경변수 (Vercel → Settings → Environment Variables)
//   SUPABASE_URL        https://프로젝트ID.supabase.co
//   SUPABASE_ANON_KEY   공개용 anon 키 (브라우저에 들어가도 되는 키. RLS가 데이터를 지킴)
// 선택
//   SS_CLOSES=on        평일 종가 자동 갱신(02_closes.sql + GitHub Actions)을 설정했을 때
//   SS_AI=off           AI 분석 버튼을 끄고 기본 규칙 분석만 쓸 때
//   SS_SIGNUP=off       로그인 화면에서 새 계정 만들기를 막을 때 (Supabase에서 가입도 꺼 두세요)
// service_role 키 · AI 키 · 시세 API 키는 여기서 절대 읽지 않는다 (브라우저로 나가면 안 되므로).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src'), OUT = join(ROOT, 'public');
export const ORDER = ['js1_core', 'js1b_card', 'js1c_pay', 'js1d_cardben', 'js1e_assets', 'js1f_close', 'js2_assist', 'js3a_base', 'js3i_design', 'js3b_pages', 'js3c_cc', 'js3d_set', 'js3e_bud', 'js3f_assets', 'js3j_settings', 'js4a_reuse', 'js4b_ui', 'js5_ai', 'js6_more', 'js4c_ui'];
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';

export function build(env = process.env, { quiet = false } = {}) {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anon = (env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (anon && /service_role/.test(Buffer.from((anon.split('.')[1] || ''), 'base64url').toString())) {
    throw new Error('SUPABASE_ANON_KEY에 service_role 키가 들어 있어요. 공개용 anon 키를 넣어 주세요.');
  }
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) {
    throw new Error('SUPABASE_URL 형식이 이상해요: https://프로젝트ID.supabase.co');
  }
  if (!url || !anon) {
    if (env.VERCEL) throw new Error('SUPABASE_URL과 SUPABASE_ANON_KEY 환경변수를 넣어 주세요.');
    if (!quiet) console.warn('! SUPABASE_URL / SUPABASE_ANON_KEY가 없어 로그인 없이 이 브라우저에만 저장되는 빌드를 만들어요 (로컬 확인용).');
  }

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const js = ORDER.map((n) => readFileSync(join(SRC, n + '.js'), 'utf8')).join('\n');
  writeFileSync(join(OUT, 'app.js'), js);
  for (const f of ['app.css', 'ss-runtime.js', 'closes-adapter.js', 'login.html', 'favicon.svg']) if (existsSync(join(SRC, f))) copyFileSync(join(SRC, f), join(OUT, f));

  const cfg = { supabaseUrl: url.replace(/\/$/, ''), supabaseAnonKey: anon, closes: /^(on|true|1)$/i.test(env.SS_CLOSES || ''), ai: !/^(off|false|0)$/i.test(env.SS_AI || ''), allowSignup: !/^(off|false|0)$/i.test(env.SS_SIGNUP || '') };
  writeFileSync(join(OUT, 'config.js'), `/* 빌드 때 환경변수에서 만들어진 파일 — 공개용 값만 들어 있어요 */\nwindow.SS_CONFIG=${JSON.stringify(cfg)};\n`);

  const html = readFileSync(join(SRC, 'index.html'), 'utf8');
  const live = `<script src="config.js"></script>\n<script src="${SUPABASE_JS}"></script>\n<script src="ss-runtime.js"></script>\n<script src="closes-adapter.js"></script>`;
  writeFileSync(join(OUT, 'index.html'), html.replace('<!--SS:RUNTIME-->', live));
  const demo = html
    .replace('<html lang="ko" class="ss-wait">', '<html lang="ko">')
    .replace(/<title>[^<]*<\/title>/, '<title>Summer Summary. 체험</title>')
    .replace('<!--SS:RUNTIME-->', `<script>window.SS_DEMO_PAGE=true</script>`);
  writeFileSync(join(OUT, 'demo.html'), demo);
  if (!quiet) console.log(`✓ public/ 빌드 완료 (app.js ${(js.length / 1024).toFixed(0)}KB · 저장: ${url ? 'Supabase' : '이 브라우저'} · 종가: ${cfg.closes ? '켜짐' : '꺼짐'} · AI: ${cfg.ai ? '켜짐' : '꺼짐'})`);
  return cfg;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) build();
