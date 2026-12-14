#!/usr/bin/env node
// 개인정보 차단 검사: 커밋하기 전에, 그리고 CI에서 자동으로 돌린다.
//   npm run check:privacy
// 1) 누구에게나 위험한 모양: 카드번호(13~19자리), 주민등록번호, 휴대폰 번호, 계좌번호 모양, example 도메인이 아닌 이메일, 키·토큰 모양
// 2) 나만 아는 단어: 저장소 밖에 두는 .private-terms.txt (한 줄에 하나: 실제 카드 이름, 은행 별칭, 회사명, 내 이름 …)
//    이 파일은 .gitignore에 들어 있어 커밋되지 않는다. 목록 자체가 개인정보이기 때문.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', '.vercel', 'out']);
const TEXT = /\.(ts|tsx|js|mjs|json|sql|md|yml|yaml|css|html|txt|csv|env\.example)$|^\.env\.example$/;

/** @type {Array<[string, RegExp, ((m: string) => boolean)?]>} */
const PATTERNS = [
  ['카드번호 모양', /\b(?:\d{4}[- ]?){3}\d{1,7}\b/g, (m) => luhn(m.replace(/\D/g, ''))],
  ['주민등록번호 모양', /\b\d{6}-[1-4]\d{6}\b/g],
  ['휴대폰 번호 모양', /\b01[016789]-?\d{3,4}-?\d{4}\b/g],
  ['계좌번호 모양', /\b\d{3,6}-\d{2,6}-\d{3,8}(?:-\d{1,4})?\b/g, (m) => !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(m) && m.replace(/\D/g, '').length >= 10],
  ['이메일 (example 도메인 아님)', /\b[\w.+-]+@(?!example\.(?:com|org|net)\b)[A-Za-z][\w-]*\.[A-Za-z]{2,}\b/g, (m) => !/@(?:supabase|vercel|github|users\.noreply|resend\.dev)/.test(m)],
  ['키·토큰 모양 (JWT)', /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g],
  ['service_role 키 하드코딩', /SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"]?[A-Za-z0-9._-]{20,}/g],
];
function luhn(d) { if (d.length < 13 || d.length > 19) return false; let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; }

const termsFile = [join(ROOT, '.private-terms.txt'), join(ROOT, '..', '.private-terms.txt')].find(existsSync);
const terms = termsFile ? readFileSync(termsFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#')) : [];

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { if (SKIP_DIRS.has(f)) continue; const p = join(d, f); const st = statSync(p); if (st.isDirectory()) walk(p); else if (TEXT.test(f) && f !== '.private-terms.txt' && st.size < 2_000_000) files.push(p); } })(ROOT);

const hits = [];
for (const f of files) {
  if (f.endsWith('check-privacy.mjs')) continue;
  const text = readFileSync(f, 'utf8');
  for (const [name, re, ok = () => true] of PATTERNS) for (const m of text.matchAll(re)) if (ok(m[0])) hits.push(`${relative(ROOT, f)}: ${name} → ${m[0].slice(0, 6)}…`);
  for (const t of terms) if (text.includes(t)) hits.push(`${relative(ROOT, f)}: 개인 용어 목록의 단어가 들어 있어요 (${t.length}글자)`);
}
console.log(`검사한 파일 ${files.length}개 · 개인 용어 ${terms.length}개${termsFile ? '' : ' (.private-terms.txt 없음)'}`);
if (hits.length) { console.error(`개인정보로 보이는 내용 ${hits.length}건:\n` + hits.map((h) => ' - ' + h).join('\n')); process.exit(1); }
console.log('개인정보로 보이는 내용이 없어요.');
