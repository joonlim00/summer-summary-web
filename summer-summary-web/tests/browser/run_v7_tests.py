"""메뉴 11개·페이지(탭) 편집 · 흐름요약 · 여러 건 등록 · 이체 전 탭 편집 · 저축 연간 기록 · 설정 5개 소분류 · 개인화 옵션 검증 (가짜 Supabase)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_v7_tests.py"""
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
def login(p, hash=''):
    p.goto(BASE + '/login.html'); p.evaluate(f"localStorage.setItem('mock-session',{json.dumps(SESSION)})")
    p.goto(BASE + '/index.html' + hash); p.wait_for_selector('#view'); p.wait_for_timeout(1800)
db = lambda p: p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
L = lambda p: db(p)[LEDGER]['data']
entries = lambda p: [r['data'] for k, r in db(p).items() if '/ledger/entries/' in k and not r['deleted']]
def go(p, h): p.evaluate(f"location.hash='#{h}'"); p.wait_for_timeout(700)
def close_popup(p):
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
def close_drawer(p):
    if not p.evaluate("document.getElementById('drawer').open"): return
    p.click('#dClose'); p.wait_for_timeout(150)
    if p.locator('#drawer .mgbar').count(): p.click('#drawer [data-mgclose]'); p.wait_for_timeout(150)
def wait_until(p, fn, tries=25):
    for _ in range(tries):
        if fn(): return True
        p.wait_for_timeout(200)
    return False
side = lambda p: p.evaluate("[...document.querySelectorAll('.side .nav a')].map(a=>a.dataset.p+':'+a.querySelector('span:last-child').textContent.trim())")
side_ids = lambda p: p.evaluate("[...document.querySelectorAll('.side .nav a')].map(a=>a.dataset.p)")
bar_ids = lambda p: p.evaluate("[...document.querySelectorAll('.bnav a')].map(a=>a.dataset.p)")
vis_cards = lambda p: p.evaluate("[...document.querySelectorAll('#view [data-scard]')].filter(c=>!c.hidden).map(c=>c.dataset.scard)")
def put(p, e): p.evaluate("e=>SS_AI_TEST.put(Object.assign({ex:false,feel:'',tags:[],at:Date.now(),place:''},e))", e); p.wait_for_timeout(250)
def flow_rows(p): return p.evaluate("[...document.querySelectorAll('#view .flr')].map(b=>b.innerText.replace(/\\s+/g,' '))")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = new_page(ctx, errs); login(p); close_popup(p)
    month = p.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})()")
    year = month[:4]; day = lambda d: f'{month}-{d:02d}'

    # ---------- 1) 메뉴 기본 순서·이름 ----------
    names = [x.split(':', 1)[1] for x in side(p)]
    check('사이드바 기본 11개 순서·이름', names == ['홈', '수입', '지출', '저축', '내자산', '흐름요약', '복지', '카드혜택', '금융비서', '사용법', '설정'], names)
    check('모바일 하단 바 기본: 홈·지출·흐름요약·금융비서', bar_ids(p) == ['home', 'expense', 'flow', 'assistant'], bar_ids(p))

    # ---------- 5) 설정 5개 소분류 ----------
    go(p, 'setup')
    grp = p.evaluate("[...document.querySelectorAll('.sgrp [data-sgrp]')].map(b=>b.firstChild.textContent.trim())")
    check('설정 상단 5개 소분류', grp == ['화면 · 메뉴', '예산 · 카테고리', '계좌 · 수단 · 저축', '마감 · 복지 · AI', '데이터 · 계정'], grp)
    check('처음엔 화면 · 메뉴: 페이지(탭) 편집 + 화면 및 개인화', vis_cards(p) == ['tabs', 'ui'], vis_cards(p))
    want = {'bud': ['bud', 'catai', 'cats'], 'acct': ['pm', 'sav', 'mkt'], 'due': ['dues', 'wf', 'ai'], 'data': ['imp', 'seed', 'verify', 'pw', 'fb']}
    for g, ks in want.items():
        p.click(f'[data-sgrp="{g}"]'); p.wait_for_timeout(120)
        check(f'소분류 {g}: {", ".join(ks)}만 보임', vis_cards(p) == ks, vis_cards(p))
    p.fill('#setQ', '비밀번호'); p.wait_for_timeout(150)
    check('검색하면 소분류를 넘어 맞는 카드만 (비밀번호)', vis_cards(p) == ['pw'] and '모든 소분류' in p.inner_text('#setQn'), vis_cards(p))
    p.fill('#setQ', '하단 바'); p.wait_for_timeout(150)
    check('검색: "하단 바" → 페이지(탭) 편집 카드', 'tabs' in vis_cards(p), vis_cards(p))
    p.fill('#setQ', ''); p.wait_for_timeout(150)
    check('검색어를 지우면 마지막 소분류로 돌아옴', vis_cards(p) == ['imp', 'seed', 'verify', 'pw', 'fb'], vis_cards(p))
    # 저장하지 않은 입력이 소분류를 오가도 남는지
    p.click('[data-sgrp="bud"]'); p.wait_for_timeout(100)
    p.fill('#bTotal', '777,000'); p.click('[data-sgrp="view"]'); p.wait_for_timeout(100); p.click('[data-sgrp="bud"]'); p.wait_for_timeout(100)
    check('소분류를 오가도 저장 안 한 입력은 그대로', p.input_value('#bTotal') == '777,000' and p.evaluate("document.querySelector('[data-scard=bud]').classList.contains('is-dirty')"))
    p.click('[data-sgrp="view"]'); p.wait_for_timeout(100)

    # ---------- 1) 페이지(탭) 편집 ----------
    row = lambda k: f'#tabRows tr[data-tab="{k}"]'
    check('탭 편집 표: 11개 · 설정·홈은 숨김 스위치 잠김', p.locator('#tabRows tr').count() == 11 and p.is_disabled(f'{row("setup")} [data-tshow]') and p.is_disabled(f'{row("home")} [data-tshow]'))
    p.fill(f'{row("flow")} [data-tn]', 'Flow'); p.fill(f'{row("welfare")} [data-tn]', '회사복지')
    p.uncheck(f'{row("guide")} [data-tshow]')
    check('숨긴 탭은 하단 바 체크가 꺼지고 잠김', p.is_disabled(f'{row("guide")} [data-tbar]'))
    p.check(f'{row("income")} [data-tbar]')
    p.click(f'{row("savings")} [data-tbar]'); p.wait_for_timeout(100)
    check('하단 바는 5개까지만', p.locator('#tabRows [data-tbar]:checked').count() == 5 and not p.is_checked(f'{row("savings")} [data-tbar]'))
    # 키보드로 흐름요약을 맨 위에서 두 번째로 (⠿에서 ↑ 키)
    for _ in range(4):
        p.focus(f'{row("flow")} .dnd-h'); p.keyboard.press('ArrowUp')
    order = p.evaluate("[...document.querySelectorAll('#tabRows tr')].map(r=>r.dataset.tab)")
    check('⠿ 키보드로 순서 바꾸기', order[:3] == ['home', 'flow', 'income'], order)
    p.click('[data-tabsave]'); p.wait_for_timeout(900)
    nv = L(p).get('nav') or {}
    check('탭 설정 저장 (순서·이름·숨김·하단 바)', nv.get('order', [])[:2] == ['home', 'flow'] and nv.get('names') == {'flow': 'Flow', 'welfare': '회사복지'} and nv.get('hidden') == ['guide'] and nv.get('bar') == ['home', 'flow', 'income', 'expense', 'assistant'], nv)
    s2 = side(p)
    check('사이드바에 바로 반영: 순서·새 이름·숨김', s2[:2] == ['home:홈', 'flow:Flow'] and 'welfare:회사복지' in s2 and not any(x.startswith('guide:') for x in s2), s2)
    check('하단 바 반영 (5개, 메뉴 순서대로)', bar_ids(p) == ['home', 'flow', 'income', 'expense', 'assistant'], bar_ids(p))
    more = p.evaluate("[...document.querySelectorAll('.more a')].map(a=>a.dataset.p)")
    check('더보기에는 하단 바에 없는 탭 + 설정', 'savings' in more and 'setup' in more and 'flow' not in more and 'guide' not in more, more)
    go(p, 'guide')
    check('숨긴 탭도 주소로 열면 그대로 열림(데이터 보존)', '사용법' in p.inner_text('#view') or 'How' in p.inner_text('#view'))
    go(p, 'flow')
    check('흐름요약 머리표에도 바꾼 이름', 'Flow' in p.inner_text('#view .ptag'))
    # 초기화
    go(p, 'setup'); p.click('[data-tabreset]'); p.wait_for_timeout(900)
    check('기본 순서·이름으로 초기화', [x.split(':', 1)[1] for x in side(p)] == ['홈', '수입', '지출', '저축', '내자산', '흐름요약', '복지', '카드혜택', '금융비서', '사용법', '설정'] and bar_ids(p) == ['home', 'expense', 'flow', 'assistant'], side(p))

    # ---------- 계좌 준비 ----------
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible'); p.click('[data-pmx]'); p.wait_for_selector('#pmxList')
    for n in ('생활비 통장', '비상금 통장'):
        p.fill('#pmxName', n); p.click('[data-pmxadd]'); p.wait_for_timeout(600)
    # ---------- 3) 기록하기 → 여러 건 한 번에 (수입) ----------
    p.click('#sType [data-ty="in"]'); p.wait_for_timeout(100)
    p.click('#sheet [data-mlopen]'); p.wait_for_selector('#mlF')
    check('기록하기의 "여러 건 한 번에" → 수입 여러 건 등록 창', p.inner_text('#dTitle') == '수입 여러 건 등록' and p.locator('#mlRows .mlrow').count() == 3)
    pays = {x['name']: x['id'] for x in L(p)['pays'] if x.get('kind') == 'bank'}
    A, Bk = pays['생활비 통장'], pays['비상금 통장']
    incats = p.evaluate("SS_AI_TEST.catIds('in')")
    r = lambda i: p.locator('#mlRows .mlrow').nth(i)
    r(0).locator('[name^=date]').fill(day(1)); r(0).locator('[name^=place]').fill('회사'); r(0).locator('[name^=pay]').select_option(A); r(0).locator('[name^=amt]').fill('3,000,000')
    r(1).locator('[name^=cat]').select_option(incats[1]); r(1).locator('[name^=place]').fill('캐시백'); r(1).locator('[name^=pay]').select_option(A); r(1).locator('[name^=amt]').fill('12000')
    r(1).locator('[data-mldup]').click(); p.wait_for_timeout(100)
    check('⧉ 복제: 바로 아래에 같은 값 줄', p.locator('#mlRows .mlrow').count() == 4 and r(2).locator('[name^=place]').input_value() == '캐시백' and r(2).locator('[name^=amt]').input_value() == '12,000')
    r(2).locator('[name^=place]').fill('정산금'); r(2).locator('[name^=amt]').fill('45,000')
    r(3).locator('[data-mlrm]').click(); p.wait_for_timeout(100)
    check('✕로 줄 지우기 · 저장 버튼에 건수', p.locator('#mlRows .mlrow').count() == 3 and p.inner_text('#dFoot [data-mlsave]') == '3건 저장', p.inner_text('#dFoot [data-mlsave]'))
    p.click('#mlF [data-mlty="var"]'); p.wait_for_timeout(100)
    check('작성 중엔 유형 바꾸기 막고 안내', '작성 중인 줄' in p.inner_text('#toast') and p.inner_text('#dTitle') == '수입 여러 건 등록')
    # 닫았다 다시 열면 초안 복구
    p.wait_for_timeout(1500); close_drawer(p)
    p.evaluate("document.querySelector('[data-mlopen=\"in\"]')||0"); go(p, 'flow'); p.click('[data-mlopen="in"]'); p.wait_for_selector('#mlF'); p.wait_for_timeout(200)
    has = p.locator('#drawer .mgdraft').count() == 1
    if has: p.click('[data-mgrestore]'); p.wait_for_timeout(200)
    vals = p.evaluate("[...document.querySelectorAll('#mlRows [name^=amt]')].map(i=>i.value)")
    check('작성 중 닫아도 초안 복구 (복제한 줄 포함)', has and vals == ['3,000,000', '12,000', '45,000'], vals)
    p.click('#dFoot [data-mlsave]')
    check('수입 3건 일괄 저장', wait_until(p, lambda: len([e for e in entries(p) if e['type'] == 'in']) == 3))
    ins = sorted([e for e in entries(p) if e['type'] == 'in'], key=lambda e: e['amount'])
    check('각 줄 값 그대로 (날짜·출처·입금 계좌·카테고리)', [e['place'] for e in ins] == ['캐시백', '정산금', '회사'] and ins[2]['date'] == day(1) and ins[0]['cat'] == incats[1] and all(e['pay'] == A for e in ins), ins)

    # ---------- 2) 흐름요약 ----------
    vc = p.evaluate("SS_AI_TEST.catIds('var')"); fc = p.evaluate("SS_AI_TEST.catIds('fix')"); sc = [x['id'] for x in L(p)['cats']['sav'] if x.get('kind') != 'legacy']
    put(p, {'id': 'f_var', 'date': day(3), 'type': 'var', 'cat': vc[0], 'pay': A, 'place': '편의점', 'amount': 4500})
    put(p, {'id': 'f_fix', 'date': day(2), 'type': 'fix', 'cat': fc[0], 'pay': A, 'place': '월세', 'amount': 500000, 'pm': 'auto'})
    put(p, {'id': 'f_sav', 'date': day(4), 'type': 'sav', 'cat': sc[0], 'pay': A, 'place': '적금 납입', 'amount': 300000})
    p.click('[data-axfer=""]') if False else None
    go(p, 'flow'); p.click('#view [data-axfer="multi"]'); p.wait_for_selector('#xfF')
    xr = p.locator('#xfRows .xfrow').nth(0); xr.locator('select[name^=from]').select_option(A); xr.locator('select[name^=to]').select_option(Bk); xr.locator('input[name^=amt]').fill('100000'); xr.locator('input[name^=date]').fill(day(5)); xr.locator('input[name^=memo]').fill('비상금 옮김')
    p.click('#dFoot [data-axsave]'); wait_until(p, lambda: any(e['type'] == 'xfer' for e in entries(p))); p.wait_for_timeout(500)
    rows = flow_rows(p)
    check('흐름요약: 수입·지출·저축·이체 모두 시간순 한 목록 (7건)', len(rows) == 7 and '흐름 7건' in p.inner_text('#view'), rows)
    def find(t): return next((x for x in rows if t in x), '')
    check('수입 줄: 출처 → 입금 계좌 · +금액', '수입' in find('회사') and '회사 → 생활비 통장' in find('회사') and '+3,000,000원' in find('회사'), find('회사'))
    check('변동지출 줄: 결제수단 → 사용처 · 카테고리 · −금액', '변동지출' in find('편의점') and '생활비 통장 → 편의점' in find('편의점') and '−4,500원' in find('편의점'), find('편의점'))
    check('고정지출 줄: 자동이체 표시', '고정지출' in find('월세') and '자동이체' in find('월세'), find('월세'))
    check('저축 줄: 출금 계좌 → 저축 상품 · ⇄', '저축' in find('300,000') and '⇄300,000원' in find('300,000'), find('300,000'))
    check('계좌이체 줄: 생활비 통장 → 비상금 통장 · 메모 · ⇄', '계좌이체' in find('비상금 옮김') and '생활비 통장 → 비상금 통장' in find('비상금 옮김') and '⇄100,000원' in find('비상금 옮김'), find('비상금 옮김'))
    p.wait_for_timeout(1500); kv = p.evaluate("[...document.querySelectorAll('.flsum .kv')].map(x=>x.textContent)")
    check('흐름요약 위 요약: 수입·지출·저축·이체·남은 돈', kv == ['3,057,000원', '504,500원', '300,000원', '100,000원', '2,252,500원'], kv)
    days = p.evaluate("[...document.querySelectorAll('.fld b')].map(b=>b.textContent)")
    today = p.evaluate("(()=>{const d=new Date();return (d.getMonth()+1)+'월 '+d.getDate()+'일'})()")
    check('날짜별 묶음 · 최신 날짜부터', days[0] == today and days[-1] == f'{int(month[5:])}월 1일' and len(days) == len(set(days)), days)
    p.click('[data-flf="in"]'); p.wait_for_timeout(300)
    check('빠른 필터 수입', len(flow_rows(p)) == 3 and all('수입' in x for x in flow_rows(p)))
    p.click('[data-flf="out"]'); p.wait_for_timeout(300)
    check('빠른 필터 지출', len(flow_rows(p)) == 2)
    p.click('[data-flf="savx"]'); p.wait_for_timeout(300)
    check('빠른 필터 저축·이체', len(flow_rows(p)) == 2)
    p.click('[data-flf="all"]'); p.wait_for_timeout(300)
    p.select_option('[data-flacct]', Bk); p.wait_for_timeout(400)
    check('계좌·수단으로 거르기 (비상금 통장 → 이체 1건)', len(flow_rows(p)) == 1 and '비상금 옮김' in flow_rows(p)[0], flow_rows(p))
    p.select_option('[data-flacct]', ''); p.wait_for_timeout(300)
    p.fill('#flQ', '캐시'); p.wait_for_timeout(700)
    check('키워드 검색 (캐시 → 캐시백)', len(flow_rows(p)) == 1 and '캐시백' in flow_rows(p)[0] and p.evaluate("document.activeElement.id") == 'flQ', flow_rows(p))
    p.fill('#flQ', ''); p.wait_for_timeout(700)
    p.click('[data-flper="year"]'); p.wait_for_timeout(300)
    check('기간 연간', f'{year}년' in p.inner_text('#view .hero') and len(flow_rows(p)) == 7)
    p.click('[data-flper="all"]'); p.wait_for_timeout(300)
    check('기간 전체', '전체 기간' in p.inner_text('#view .hero') and len(flow_rows(p)) == 7)
    p.click('[data-flper="month"]'); p.wait_for_timeout(300)
    # 줄을 눌러 바로 수정 · 삭제
    p.click('#view .flr[data-ed="f_var"]'); p.wait_for_selector('#sheet', state='visible')
    check('지출 줄 누르면 내역 수정 창', p.inner_text('#sTitle') == '내역 수정' and p.input_value('#sAmt') == '4,500')
    p.fill('#sAmt', '5,500'); p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(900)
    check('수정하면 흐름요약에 바로 반영', '−5,500원' in find_ if (find_ := next((x for x in flow_rows(p) if '편의점' in x), '')) else False, flow_rows(p))
    xid = next(e['id'] for e in entries(p) if e['type'] == 'xfer')
    p.click(f'#view .flr[data-axed="{xid}"]'); p.wait_for_selector('#xfF')
    check('이체 줄 누르면 이체 수정 창', p.inner_text('#dTitle') == '계좌 이체 수정')
    close_drawer(p)
    p.click('#view .flr[data-ed="f_sav"]'); p.wait_for_selector('#sheet', state='visible')
    p.click('#sDel'); p.wait_for_timeout(200)
    if p.is_visible('#sDel') and '한 번 더' in p.inner_text('#sDel'): p.click('#sDel')
    check('흐름요약에서 저축 기록 삭제', wait_until(p, lambda: not any(e['id'] == 'f_sav' for e in entries(p))))
    p.wait_for_timeout(500)
    check('삭제하면 흐름요약에서도 사라짐', len(flow_rows(p)) == 6, flow_rows(p))

    # ---------- 3) 이체를 수입·지출·저축·자산 탭에서 보고 고치기 ----------
    for pg in ('income', 'expense', 'savings', 'assets'):
        go(p, pg)
        ok = p.locator(f'#view [data-axed="{xid}"]').count() >= 1
        check(f'{pg} 탭에서 같은 이체가 보이고 누를 수 있음', ok)
    go(p, 'income'); p.click(f'#view tr[data-axed="{xid}"] td:nth-child(3)'); p.wait_for_selector('#xfF')
    p.locator('#xfRows input[name^=amt]').fill('130,000'); p.click('#dFoot [data-axsave]'); p.wait_for_timeout(900)
    check('수입 탭에서 고친 이체 = 같은 기록 하나', [e['amount'] for e in entries(p) if e['type'] == 'xfer'] == [130000])
    go(p, 'flow'); p.wait_for_timeout(1500)
    check('고친 이체가 흐름요약에도 바로', any('⇄130,000원' in x for x in flow_rows(p)), flow_rows(p))
    kv = p.evaluate("[...document.querySelectorAll('.flsum .kv')].map(x=>x.textContent)")
    check('이체는 지출·순수입에 더해지지 않음', kv[1] == '505,500원' and kv[4] == '2,551,500원', kv)

    # ---------- 4) 저축 연간 기록 ----------
    put(p, {'id': 's_a', 'date': f'{year}-01-10', 'type': 'sav', 'cat': sc[0], 'pay': A, 'place': '1월 적금', 'amount': 200000})
    put(p, {'id': 's_b', 'date': f'{year}-03-10', 'type': 'sav', 'cat': sc[1], 'pay': A, 'place': '자유', 'amount': 50000})
    put(p, {'id': 's_c', 'date': f'{year}-03-20', 'type': 'sav', 'cat': sc[1], 'pay': '', 'place': '3월 이자', 'amount': 1200})
    put(p, {'id': 's_d', 'date': f'{int(year)-1}-12-10', 'type': 'sav', 'cat': sc[0], 'pay': A, 'place': '작년', 'amount': 200000})
    go(p, 'savings')
    sy = lambda: p.evaluate("(()=>{const s=[...document.querySelectorAll('#view section.c')].find(x=>/저축 기록 전체/.test(x.querySelector('h2')?.textContent||''));return s?{h:s.querySelector('h2').textContent,t:s.innerText,n:s.querySelectorAll('tbody tr').length}:null})()")
    o = sy()
    check('저축 탭 맨 아래 연간 저축 기록', o and f'{year}년 저축 기록 전체' in o['h'] and p.evaluate("(()=>{const c=[...document.querySelectorAll('#view>.g>section.c')];return /저축 기록 전체/.test(c[c.length-1].textContent)})()"), o)
    check('올해 기록 3건 · 납입/이자 합계', o and o['n'] == 3 and '납입 250,000원' in o['t'] and '이자 1,200원' in o['t'], o and o['t'][:300])
    check('구분: 정기 납입 · 자유 저축 · 이자', o and all(k in o['t'] for k in ('정기 납입', '자유 저축', '이자')), o and o['t'][:400])
    p.select_option('[data-svp]', sc[1]); p.wait_for_timeout(400)
    check('상품별 거르기', sy()['n'] == 2)
    p.select_option('[data-svp]', ''); p.wait_for_timeout(300)
    p.click('[data-svmb="01"]'); p.wait_for_timeout(400)
    check('월 막대 눌러 월별 거르기 (1월)', sy()['n'] == 1 and '1월 적금' in sy()['t'])
    p.click('[data-svmb="01"]'); p.wait_for_timeout(300)
    p.click('[data-svy="-1"]'); p.wait_for_timeout(400)
    check('이전 해로 바꾸기', f'{int(year)-1}년 저축 기록 전체' in sy()['h'] and sy()['n'] == 1)
    p.click('[data-svy="1"]'); p.wait_for_timeout(400)
    check('올해 다음 해는 막힘', p.locator('[data-svy="1"]').is_disabled())
    p.click('#view tr[data-ed="s_b"] td:nth-child(3)'); p.wait_for_selector('#sheet', state='visible')
    p.fill('#sAmt', '80,000'); p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(900)
    check('연간 목록에서 고치면 합계 다시 계산', '납입 280,000원' in sy()['t'], sy()['t'][:200])
    p.click('[data-svadd]'); p.wait_for_selector('#sheet', state='visible')
    check('+ 저축 기록 → 저축 유형으로 기록하기', p.evaluate("document.querySelector('#sType [aria-pressed=true]')?.dataset.ty") == 'sav' or p.evaluate("document.querySelector('#sType .on')?.dataset.ty") == 'sav')
    p.evaluate("document.getElementById('sheet').close()")

    # ---------- 6) 개인화 ----------
    go(p, 'setup')
    p.select_option('#uiF [name=land]', 'flow'); p.select_option('#uiF [name=amt]', 'short'); p.select_option('#uiF [name=dens]', 'compact'); p.select_option('#uiF [name=theme]', 'dark')
    p.click('#uiF .accc:has(input[value=coral])')
    p.uncheck('#hwList li[data-hw="ai"] [data-hwon]')
    for _ in range(2):
        p.focus('#hwList li[data-hw="dues"] .dnd-h'); p.keyboard.press('ArrowUp')
    p.click('[data-uisave]'); p.wait_for_timeout(900)
    u = L(p)['ui']
    check('개인화 저장: 시작 탭·축약·밀도·다크·코랄', u.get('land') == 'flow' and u.get('amt') == 'short' and u.get('dens') == 'compact' and u.get('theme') == 'dark' and u.get('accent') == 'coral', u)
    check('테마·밀도 바로 적용', p.evaluate("document.documentElement.dataset.theme") == 'dark' and p.evaluate("document.documentElement.classList.contains('dens-c')"))
    check('홈 블록 순서·표시 저장', [x['id'] for x in u.get('home', [])][:1] == ['dues'] and any(x['id'] == 'ai' and not x['on'] for x in u.get('home', [])), u.get('home'))
    go(p, 'home')
    ht = p.evaluate("[...document.querySelectorAll('#view .g.hw>section.c, #view .g.hw>.hgrid>section.c')].map(s=>s.querySelector('h2')?.textContent||'')")
    check('홈: 마감 임박 알림이 맨 앞 · 금융 비서 추천 숨김', ht and '마감 임박 알림' in ht[0] and not any('금융 비서 추천' in x for x in ht), ht)
    check('홈: 저축 달성률 · 주요 변동지출 블록', any('저축 달성률' in x for x in ht) and any('주요 변동지출' in x for x in ht), ht)
    hn = p.evaluate("[...document.querySelectorAll('#view .hnum')].map(x=>x.textContent)")
    check('요약 금액 축약 표기 (만 원)', any('만 원' in x for x in hn), hn)
    p.click('[data-ahide]'); p.wait_for_timeout(400)
    check('금액 숨김 버튼', all('••••••' in x for x in p.evaluate("[...document.querySelectorAll('#view .hnum')].map(x=>x.textContent)")))
    p.click('[data-ahide]'); p.wait_for_timeout(300)
    # 시작 탭 · 켤 때 금액 숨김
    go(p, 'setup'); p.check('#uiF [name=hideOpen]'); p.click('[data-uisave]'); p.wait_for_timeout(900)
    p.evaluate("localStorage.setItem('ss-hide','0')")
    p.goto(BASE + '/index.html'); p.wait_for_timeout(2200)
    check('첫 시작 페이지: 흐름요약으로 열림', p.evaluate("location.hash") == '#flow' and p.evaluate("document.body.dataset.page") == 'flow')
    check('앱 켤 때 금액 숨김 기본 적용', all('••••••' in x for x in p.evaluate("[...document.querySelectorAll('#view .kv')].map(x=>x.textContent)")), p.evaluate("[...document.querySelectorAll('#view .kv')].map(x=>x.textContent)"))
    p.goto(BASE + '/index.html#expense'); p.wait_for_timeout(1800)
    check('주소로 연 탭은 시작 탭보다 우선', p.evaluate("document.body.dataset.page") == 'expense')
    check('콘솔 오류 없음 (데스크톱)', not errs, errs[:3])
    p.close(); ctx.close()

    # ---------- 예전 사용자 데이터 (nav·ui 새 필드 없음) ----------
    ctx2 = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx2); e2 = []
    q = new_page(ctx2, e2); login(q); close_popup(q)
    q.evaluate(f"""(()=>{{const d=JSON.parse(localStorage.getItem('mock-db'));const r=d['{LEDGER}'];delete r.data.nav;r.data.ui={{name:'옛 가계부',theme:'light',accent:'green'}};localStorage.setItem('mock-db',JSON.stringify(d))}})()""")
    q.goto(BASE + '/index.html'); q.wait_for_timeout(2000)
    check('예전 데이터: 기본 메뉴 11개로 열림', len(side_ids(q)) == 11 and q.evaluate("document.body.dataset.page") == 'home')
    check('예전 데이터: 기존 개인화(이름·포인트 컬러) 유지', '옛 가계부' in q.inner_text('.side') and q.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()") != '')
    check('예전 데이터: 홈 블록 기본값으로 모두 표시', q.locator('#view .g.hw section.c').count() >= 7)
    check('콘솔 오류 없음 (예전 데이터)', not e2, e2[:3])
    ctx2.close()

    # ---------- 체험 화면 · 모바일 ----------
    mctx = br.new_context(viewport={'width': 390, 'height': 820}, locale='ko-KR', is_mobile=True, has_touch=True); setup(mctx); me = []
    m = new_page(mctx, me); m.goto(BASE + '/demo.html'); m.wait_for_timeout(1800); close_popup(m)
    check('체험·모바일: 하단 바 홈·지출·흐름요약·금융비서', bar_ids(m) == ['home', 'expense', 'flow', 'assistant'])
    m.click('.bnav a[data-p="flow"]'); m.wait_for_timeout(900)
    check('체험: 흐름요약 목록', m.locator('#view .flr').count() > 5 and m.evaluate("document.documentElement.scrollWidth") <= 391)
    go(m, 'setup')
    check('체험: 설정 소분류', m.locator('.sgrp [data-sgrp]').count() == 5 and vis_cards(m) == ['tabs', 'ui'])
    go(m, 'savings')
    check('체험: 저축 연간 기록', '저축 기록 전체' in m.inner_text('#view') and m.evaluate("document.documentElement.scrollWidth") <= 391)
    m.click('#moreBtn'); m.wait_for_timeout(200)
    mo = m.evaluate("[...document.querySelectorAll('.more a')].map(a=>a.dataset.p)")
    check('체험·모바일 더보기: 나머지 탭 전부', all(k in mo for k in ('income', 'savings', 'assets', 'welfare', 'cards', 'guide', 'setup')), mo)
    check('체험·모바일: 콘솔 오류 없음', not me, me[:3])
    br.close()

ok = sum(1 for _, r in results if r)
print(f'\n{ok}/{len(results)} 통과')
sys.exit(0 if ok == len(results) else 1)
