"""계좌 간 이체 내역 보기 · 여러 건 등록 · 붙여넣기 · 수정/삭제 검증 (가짜 Supabase)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_v6_tests.py"""
import json, os, pathlib, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get('SS_BASE', 'http://localhost:8765')
MOCK = (pathlib.Path(__file__).parent / 'mock-supabase.js').read_text(encoding='utf-8')
UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
SESSION = json.dumps({'access_token': 't', 'user': {'id': UID, 'email': 'tester@example.com'}})
LEDGER = f'{UID}|data/users/{UID}/ledger'
results = []
def check(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('ok   ' if cond else 'FAIL ') + name + (f'  [{str(extra)[:300]}]' if extra and not cond else ''))

def setup(ctx):
    def route(r):
        u = r.request.url
        if 'supabase-js' in u: return r.fulfill(status=200, content_type='application/javascript', body=MOCK)
        if u.startswith(BASE + '/api/'): return r.fulfill(status=503, content_type='application/json', body='{"error":"unavailable"}') if r.request.method == 'POST' else r.fulfill(status=200, content_type='application/json', body='{"ready":false,"provider":null,"model":null}')
        if u.startswith(BASE): return r.continue_()
        return r.fulfill(status=200, body='')
    ctx.route('**/*', route)
def new_page(ctx, errs):
    p = ctx.new_page()
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'status of 5' not in m.text else None)
    return p
def login(p):
    p.goto(BASE + '/login.html'); p.evaluate(f"localStorage.setItem('mock-session',{json.dumps(SESSION)})")
    p.goto(BASE + '/index.html'); p.wait_for_selector('#view'); p.wait_for_timeout(1800)
db = lambda p: p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
L = lambda p: db(p)[LEDGER]['data']
entries = lambda p: [r['data'] for k, r in db(p).items() if '/ledger/entries/' in k and not r['deleted']]
xfers = lambda p: sorted([e for e in entries(p) if e['type'] == 'xfer'], key=lambda e: (e['date'], e['amount']))
def go(p, h): p.evaluate(f"location.hash='#{h}'"); p.wait_for_timeout(600)
def close_popup(p):
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
def close_drawer(p):
    if not p.evaluate("document.getElementById('drawer').open"): return
    p.click('#dClose'); p.wait_for_timeout(150)
    if p.locator('#drawer .mgbar').count(): p.click('#drawer [data-mgclose]'); p.wait_for_timeout(150)
def toast(p): return p.inner_text('#toast')
def rows(p): return p.locator('#xfRows .xfrow')
def setrow(p, i, frm=None, to=None, amt=None, date=None, memo=None):
    r = rows(p).nth(i)
    if frm: r.locator('select[name^="from"]').select_option(frm)
    if to: r.locator('select[name^="to"]').select_option(to)
    if amt is not None: r.locator('input[name^="amt"]').fill(str(amt))
    if date: r.locator('input[name^="date"]').fill(date)
    if memo is not None: r.locator('input[name^="memo"]').fill(memo)
def wait_count(p, n, tries=25):
    for _ in range(tries):
        if len(xfers(p)) == n: return True
        p.wait_for_timeout(200)
    return False
def cell_text(p): return p.evaluate("(()=>{const s=[...document.querySelectorAll('#view section.c')].find(x=>/계좌 간 이체 내역/.test(x.querySelector('h2')?.textContent||''));return s?s.innerText:''})()")
def table_rows(p): return p.evaluate("[...document.querySelectorAll('#view table.xft tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' '))")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = new_page(ctx, errs); login(p); close_popup(p)
    month = p.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})()")
    mm = int(month[5:])
    day = lambda d: f'{month}-{d:02d}'

    # 계좌 두 개 준비 (기록하기 → 수단 관리, 이름으로 계좌 종류가 잡힘)
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible'); p.click('[data-pmx]'); p.wait_for_selector('#pmxList')
    for n in ('생활비 통장', '비상금 통장'):
        p.fill('#pmxName', n); p.click('[data-pmxadd]'); p.wait_for_timeout(600)
    p.evaluate("document.getElementById('sheet').close()")
    pays = {x['name']: x['id'] for x in L(p)['pays'] if x.get('kind') == 'bank'}
    A, Bk = pays.get('생활비 통장'), pays.get('비상금 통장')
    check('준비: 계좌 두 개', A and Bk, pays)

    # ---------- 이체 내역 카드 ----------
    go(p, 'assets')
    t = cell_text(p)
    check('내 자산 탭에 "계좌 간 이체 내역" 카드', '계좌 간 이체 내역' in t and '여러 건 등록' in t and '이체 기록' in t, t[:200])
    check('이체가 없을 때 안내 문구', '이 달에 기록한 계좌 간 이체가 없어요' in t)

    # ---------- 한 건 기록 ----------
    p.click('#view [data-axfer=""]'); p.wait_for_selector('#xfF')
    check('한 건 기록 창: 줄 1개 · 줄 추가 버튼', rows(p).count() == 1 and p.locator('[data-axadd]').count() == 1)
    setrow(p, 0, frm=A, to=Bk, amt='100,000', date=day(2), memo='비상금 옮김')
    p.click('#dFoot [data-axsave]')
    check('한 건 저장 → 이체 기록 1건', wait_count(p, 1) and xfers(p)[0]['pay'] == A and xfers(p)[0]['to'] == Bk and xfers(p)[0]['amount'] == 100000, xfers(p))
    p.wait_for_timeout(400); tr = table_rows(p)
    check('이체 내역 표에 바로 보임 (보내는 계좌 → 받는 곳 · 메모 · 금액)', tr and '생활비 통장' in tr[0] and '비상금 통장' in tr[0] and '비상금 옮김' in tr[0] and '100,000' in tr[0], tr)
    check('이체는 수입·지출 통계에 안 들어감', '수입·지출 통계에는 들어가지 않아요' in cell_text(p) and p.evaluate("SS_AI_TEST.topPlaces().length") == 0)

    # ---------- 여러 건 등록 ----------
    p.click('#view [data-axfer="multi"]'); p.wait_for_selector('#xfF')
    check('여러 건 등록 창: 기본 3줄 · 번호 표시', rows(p).count() == 3 and p.inner_text('#xfRows .xfrow:nth-child(2) .xfno') == '2')
    setrow(p, 0, frm=A, to=Bk, amt=20000, date=day(3), memo='1번')
    setrow(p, 1, frm=Bk, to=A, amt=5000, date=day(4), memo='2번')
    setrow(p, 2, frm=A, to=A, amt=7000)
    p.click('#dFoot [data-axsave]'); p.wait_for_timeout(300)
    check('같은 계좌끼리 이체인 줄은 몇 번째 줄인지 알려 주고 저장 안 함', '3번째 줄' in toast(p) and len(xfers(p)) == 1 and p.evaluate("document.getElementById('drawer').open"), toast(p))
    rows(p).nth(2).locator('[data-axrm]').click(); p.wait_for_timeout(100)
    check('✕로 줄 지우기', rows(p).count() == 2)
    p.click('[data-axadd]'); p.wait_for_timeout(100)
    r3 = rows(p).nth(2)
    check('+ 줄 추가: 앞줄의 계좌·날짜를 이어받음', rows(p).count() == 3 and r3.locator('select[name^="from"]').input_value() == Bk and r3.locator('input[name^="date"]').input_value() == day(4))
    p.click('#dFoot [data-axsave]')
    check('여러 건 한 번에 저장 (빈 줄은 건너뜀) → 2건 추가', wait_count(p, 3), xfers(p))
    p.wait_for_timeout(300)
    check('저장 안내: "이체 2건을 기록했어요"', '이체 2건' in toast(p), toast(p))
    check('이체 내역 표에 3건', len(table_rows(p)) == 3, table_rows(p))

    # ---------- 붙여넣기로 채우기 ----------
    p.click('#view [data-axfer="multi"]'); p.wait_for_selector('#xfF')
    check('여러 건 창에는 붙여넣기 칸이 펼쳐져 있음', p.locator('.xfpaste[open] textarea').is_visible())
    p.fill('textarea[name=xfPaste]', f"{mm}/5 생활비 통장 → 비상금 통장 300,000 비상금\n{month}-06 비상금 통장에서 생활비 통장으로 5만원\n아무 내용 1000")
    p.click('[data-axfill]'); p.wait_for_timeout(200)
    vals = p.evaluate("[...document.querySelectorAll('#xfRows .xfrow')].map(r=>({f:r.querySelector('[name^=from]').value,t:r.querySelector('[name^=to]').value,a:r.querySelector('[name^=amt]').value,d:r.querySelector('[name^=date]').value,m:r.querySelector('[name^=memo]').value}))")
    check('붙여넣은 2줄 → 2줄로 채움 (빈 줄은 정리)', len(vals) == 2, vals)
    check('1줄: 날짜·보내는/받는 계좌·금액·메모', vals and vals[0] == {'f': A, 't': Bk, 'a': '300,000', 'd': day(5), 'm': '비상금'}, vals and vals[0])
    check('2줄: "에서/으로" 문장·만원 단위', len(vals) > 1 and vals[1]['f'] == Bk and vals[1]['t'] == A and vals[1]['a'] == '50,000' and vals[1]['d'] == day(6), vals[1:] )
    check('읽지 못한 줄은 몇 번째인지 안내', '3번째 줄' in toast(p), toast(p))
    p.click('#dFoot [data-axsave]')
    check('붙여넣은 이체 저장 → 5건', wait_count(p, 5), xfers(p))

    # ---------- 수정 · 삭제 ----------
    p.wait_for_timeout(400)
    x1 = [e for e in xfers(p) if e['amount'] == 100000][0]
    p.click(f'#view tr[data-axed="{x1["id"]}"] td:nth-child(3)'); p.wait_for_selector('#xfF')
    check('내역을 누르면 수정 창 (값이 채워짐 · 삭제 버튼)', p.inner_text('#dTitle') == '계좌 이체 수정' and rows(p).nth(0).locator('input[name^="amt"]').input_value() == '100,000' and p.locator('[data-axdel]').count() == 1)
    setrow(p, 0, amt=120000); p.click('#dFoot [data-axsave]'); p.wait_for_timeout(800)
    e1 = [e for e in xfers(p) if e['id'] == x1['id']]
    check('수정 저장: 같은 기록의 금액만 바뀜', e1 and e1[0]['amount'] == 120000 and len(xfers(p)) == 5 and e1[0]['place'] == '비상금 옮김', e1)
    p.click(f'#view tr[data-axed="{x1["id"]}"] td:nth-child(3)'); p.wait_for_selector('#xfF')
    p.click('[data-axdel]'); p.wait_for_timeout(100)
    check('삭제는 한 번 더 눌러야 함', p.inner_text('[data-axdel]') == '한 번 더 누르면 삭제' and len(xfers(p)) == 5)
    p.click('[data-axdel]')
    check('두 번 누르면 삭제', wait_count(p, 4))

    # ---------- 계좌로 거르기 · 월 이동 ----------
    p.wait_for_timeout(400)
    p.select_option('#view [data-xfa]', Bk); p.wait_for_timeout(500)
    t = cell_text(p)
    check('계좌로 거르기: 보냄·받음 합계', '보냄 55,000원' in t and '받음 320,000원' in t, t[:300])
    p.select_option('#view [data-xfa]', ''); p.wait_for_timeout(400)
    check('다음 달 버튼은 이번 달에서 막힘', p.locator('#view [data-xfm="1"]').is_disabled())
    p.click('#view [data-xfm="-1"]'); p.wait_for_timeout(400)
    check('이전 달로 이동: 그 달 내역만', len(table_rows(p)) == 0 and '이 달에 기록한' in cell_text(p))
    p.click('#view [data-xfm="1"]'); p.wait_for_timeout(400)
    check('다시 이번 달', len(table_rows(p)) == 4)

    # ---------- 작성 중 닫기 → 초안 복구 (줄 수까지) ----------
    p.click('#view [data-axfer="multi"]'); p.wait_for_selector('#xfF')
    p.click('[data-axadd]'); p.wait_for_timeout(100)
    setrow(p, 0, amt=11111); setrow(p, 3, amt=44444)
    p.wait_for_timeout(1500); close_drawer(p)
    p.click('#view [data-axfer="multi"]'); p.wait_for_selector('#xfF'); p.wait_for_timeout(200)
    has = p.locator('#drawer .mgdraft').count() == 1
    if has: p.click('[data-mgrestore]'); p.wait_for_timeout(200)
    amts = p.evaluate("[...document.querySelectorAll('#xfRows [name^=amt]')].map(i=>i.value)")
    check('작성 중 닫아도 초안 복구 (추가한 4번째 줄 포함)', has and len(amts) == 4 and amts[0] == '11,111' and amts[3] == '44,444', amts)
    close_drawer(p)

    # 총자산 영향 없음 · 콘솔
    check('이체 기록은 지출로 집계되지 않음', p.evaluate("SS_AI_TEST.topPlaces().length") == 0)
    check('콘솔 오류 없음', not errs, errs[:3])
    p.close(); ctx.close()

    # ---------- 좁은 화면 ----------
    mctx = br.new_context(viewport={'width': 390, 'height': 820}, locale='ko-KR', is_mobile=True, has_touch=True); setup(mctx); merrs = []
    m = new_page(mctx, merrs); m.goto(BASE + '/demo.html'); m.wait_for_timeout(1800); close_popup(m)
    go(m, 'assets')
    check('체험: 이체 내역 카드 표시', '계좌 간 이체 내역' in m.inner_text('#view'))
    m.evaluate("document.querySelector('#view [data-axfer=\"multi\"]').click()"); m.wait_for_selector('#xfF')
    over = m.evaluate("(()=>{const d=document.getElementById('dBody');return d.scrollWidth-d.clientWidth})()")
    check('모바일: 여러 건 등록 창이 가로로 넘치지 않음', rows(m).count() == 3 and over <= 1, over)
    setrow(m, 0, amt=1000); m.wait_for_timeout(500); m.evaluate("document.querySelector('#dFoot [data-axsave]').click()"); m.wait_for_timeout(300)
    check('체험: 저장은 막고 안내', '예시' in m.inner_text('#toast'))
    check('체험·모바일: 콘솔 오류 없음', not merrs, merrs[:3])
    br.close()

ok = sum(1 for _, r in results if r)
print(f'\n{ok}/{len(results)} 통과')
sys.exit(0 if ok == len(results) else 1)
