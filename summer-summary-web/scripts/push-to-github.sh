#!/bin/bash
# 이 폴더(summer-summary-web)의 최신 코드를 GitHub 저장소에 올리는 스크립트 (Mac 터미널용)
#   사용: cd ~/Downloads/summer-summary-web && bash scripts/push-to-github.sh
# - 저장소를 임시 폴더에 받아 구조를 먼저 확인합니다.
#     · 저장소 안에 summer-summary-web/ 폴더가 있으면 → 그 폴더에 덮어씀 (Vercel Root Directory = summer-summary-web)
#     · 저장소 맨 위에 package.json이 있으면     → 맨 위에 덮어씀
#     · 저장소가 비어 있으면                      → summer-summary-web/ 폴더를 새로 만듦
# - 올리기 전에 바뀌는 파일 목록을 보여 주고, y를 눌러야 push 합니다.
# - .env, node_modules, public(빌드 결과), .DS_Store, 개인 용어 목록은 올리지 않습니다.
set -euo pipefail
REPO_URL="${REPO_URL:-https://github.com/hajiyeon0705/summer-summary-web.git}"
SUB="${SUB:-summer-summary-web}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$SRC/package.json" ] && [ -f "$SRC/scripts/build.mjs" ] || { echo "이 스크립트는 summer-summary-web 폴더 안의 scripts/에서 실행해 주세요."; exit 1; }

if command -v node >/dev/null 2>&1; then
  echo "▶ 개인정보 검사"; (cd "$SRC" && node scripts/check-privacy.mjs) || { echo "개인정보 검사에서 걸린 내용이 있어 멈췄어요."; exit 1; }
else
  echo "! node가 없어 개인정보 검사를 건너뛰어요 (GitHub Actions의 ci에서 다시 검사해요)."
fi

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "▶ 저장소 받는 중: $REPO_URL"
git clone --quiet "$REPO_URL" "$TMP/repo"
cd "$TMP/repo"
BRANCH="$(git symbolic-ref --quiet --short HEAD 2>/dev/null || echo main)"

if [ -d "$SUB" ]; then TARGET="$SUB"; WHY="저장소 안의 $SUB/ 폴더"
elif [ -f package.json ] || [ -f vercel.json ]; then TARGET="."; WHY="저장소 맨 위"
elif [ -z "$(git ls-files | head -1)" ]; then TARGET="$SUB"; WHY="빈 저장소 → $SUB/ 새로 만듦"
else
  echo "저장소 구조를 알 수 없어요. 맨 위 파일:"; git ls-files | sed 's#/.*##' | sort -u | head -20
  echo "SUB=폴더이름 bash scripts/push-to-github.sh 처럼 대상 폴더를 정해 다시 실행해 주세요."; exit 1
fi
echo "▶ 올릴 위치: $WHY (브랜치 $BRANCH)"
mkdir -p "$TARGET"

EXCL=(--include '.env.example' --exclude .git/ --exclude node_modules/ --exclude public/ --exclude .vercel/ --exclude .DS_Store --exclude '.env' --exclude '.env.*' --exclude '.private-terms.txt' --exclude '*.private*')
if [ "$TARGET" = "." ]; then
  # 맨 위에 올릴 때는 저장소에만 있는 파일을 지우지 않음
  rsync -a "${EXCL[@]}" "$SRC/" ./
else
  # 하위 폴더는 이 폴더와 똑같이 맞춤 (여기서 지운 파일은 저장소에서도 지움)
  rsync -a --delete "${EXCL[@]}" "$SRC/" "$TARGET/"
fi
# GitHub Actions 설정은 저장소 맨 위 .github/workflows에 있어요 (이 폴더에는 두지 않아요).
# 예전처럼 이 폴더에 .github/workflows가 남아 있으면 맨 위로 복사해 줌 (하위 폴더에서는 동작하지 않기 때문)
if [ "$TARGET" != "." ] && [ -d "$TARGET/.github/workflows" ]; then
  mkdir -p .github/workflows
  for f in "$TARGET"/.github/workflows/*.yml; do
    n="$(basename "$f")"; cp "$f" ".github/workflows/$n"
    grep -q '^defaults:' ".github/workflows/$n" || printf '\ndefaults:\n  run:\n    working-directory: %s\n' "$TARGET" >> ".github/workflows/$n"
  done
fi

git add -A
if git diff --cached --quiet; then echo "✓ 바뀐 내용이 없어요. 이미 최신이에요."; exit 0; fi
echo "▶ 바뀌는 파일"; git diff --cached --stat | tail -40
read -r -p "이대로 GitHub에 올릴까요? (y/N) " OK
[ "$OK" = "y" ] || [ "$OK" = "Y" ] || { echo "올리지 않았어요."; exit 0; }
git -c user.name="${GIT_NAME:-$(git config user.name || echo 'Summer Summary')}" -c user.email="${GIT_EMAIL:-$(git config user.email || echo 'noreply@users.noreply.github.com')}" \
  commit --quiet -m "Summer Summary 웹 업데이트 ($(date '+%Y-%m-%d %H:%M'))"
git push origin "HEAD:$BRANCH"
echo "✓ 올렸어요. Vercel이 잠시 뒤 자동으로 다시 배포해요."
