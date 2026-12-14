"""결제 방식 구분(카드 결제 / 계좌 자동이체 / 계좌이체·현금) · 지출 탭 빠른 이동 · 가맹점 순위(변동지출만) 검증 (가짜 Supabase)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_v5_tests.py"""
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
def go(p, h): p.evaluate(f"location.hash='#{h}'"); p.wait_for_timeout(500)
def close_popup(p):
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
def open_sheet(p):
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible')
def chips(p): return p.evaluate("[...document.querySelectorAll('#sPays [data-sp]')].map(b=>({id:b.dataset.sp,t:b.textContent.trim(),on:b.getAttribute('aria-pressed')==='true'}))")
def pick_cat(p): p.evaluate("(()=>{const b=document.querySelector('#sCats button[data-sc]');b&&b.click()})()")
def submit(p): p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(800)
def pm_pressed(p): return p.evaluate("(document.querySelector('#sPm [aria-pressed=true]')||{}).dataset?.pm||''")
def find_entry(p, place, tries=20):
    for _ in range(tries):
        r = [e for e in entries(p) if e['place'] == place]
        if r: return r
        p.wait_for_timeout(200)
    return []
def put(p, e):
    p.evaluate("e=>SS_AI_TEST.put(Object.assign({ex:false,feel:'',tags:[],at:Date.now(),place:''},e))", e); p.wait_for_timeout(250)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = new_page(ctx, errs); login(p); close_popup(p)
    month = p.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})()")
    day = lambda d: f'{month}-{d:02d}'

    # ---------- 1) 결제수단 추가: 같은 은행 이름도 계좌·카드로 구분 ----------
    open_sheet(p)
    check('기록하기(지출)에 결제 방식 구분 칸', p.locator('#sPm').is_visible() and p.locator('#sPm [data-pm]').count() == 3 and '계좌 자동이체' in p.inner_text('#sPm'))
    p.click('[data-pmx]'); p.wait_for_selector('#pmxList')
    p.fill('#pmxName', '카카오뱅크')
    check('새 수단 이름 "카카오뱅크" → 종류를 계좌로 맞춤', p.input_value('#pmxKind') == 'bank', p.input_value('#pmxKind'))
    p.click('[data-pmxadd]'); p.wait_for_timeout(700)
    p.fill('#pmxName', '카카오뱅크 체크카드')
    check('새 수단 이름 "카카오뱅크 체크카드" → 종류를 카드로 맞춤', p.input_value('#pmxKind') == 'card', p.input_value('#pmxKind'))
    p.click('[data-pmxadd]'); p.wait_for_timeout(700)
    pays = {x['name']: x for x in L(p)['pays']}
    bank = pays.get('카카오뱅크', {}); card = pays.get('카카오뱅크 체크카드', {})
    check('같은 은행 이름이라도 계좌·카드 두 수단으로 따로 저장', bank.get('kind') == 'bank' and card.get('kind') == 'card' and bank.get('id') != card.get('id'), [bank, card])
    p.click('[data-pmxclose]') if p.locator('[data-pmxclose]').count() else p.click('[data-pmx]')
    p.wait_for_timeout(200)

    # ---------- 계좌 자동이체로 기록 ----------
    p.fill('#sAmt', '55000'); p.fill('#sPlace', '관리비'); pick_cat(p)
    p.click('#sPm [data-pm="auto"]'); p.wait_for_timeout(150)
    c = chips(p); sel = [x for x in c if x['on']]
    check('계좌 자동이체를 고르면 계좌가 앞에 오고 계좌가 선택됨', sel and sel[0]['id'] == bank['id'] and c[0]['id'] == bank['id'], c)
    check('계좌 칩에 "계좌" 표시', any(x['id'] == bank['id'] and '계좌' in x['t'] for x in c), c)
    hint = p.inner_text('#sPmHint'); sheet_txt = p.inner_text('#sheet')
    check('계좌 선택 시 "카드 연동"·"결제수단 확인" 경고 없음', '연동' not in sheet_txt and '결제수단을 확인' not in sheet_txt and '카드 실적에는 들어가지 않아요' in hint and '카카오뱅크' in hint, hint)
    check('계좌 선택 시 카드 실적 제외 칸·할부 칸 숨김', not p.locator('#sExRow').is_visible() and not p.locator('#sInst').is_visible())
    submit(p)
    e_auto = find_entry(p, '관리비')
    check('계좌 자동이체 기록 저장 (pm=auto, 계좌 수단)', e_auto and e_auto[0].get('pm') == 'auto' and e_auto[0]['pay'] == bank['id'], e_auto)
    check('계좌 자동이체 기록은 결제수단 확인 대상 아님', p.evaluate(f"SS_AI_TEST.needsPay('{e_auto[0]['id']}')") is False)
    check('계좌 자동이체 기록은 카드 실적에 안 잡힘', p.evaluate(f"SS_AI_TEST.cardSpent('{card['id']}')") == 0)

    # ---------- 카드 결제로 기록 ----------
    open_sheet(p); p.fill('#sAmt', '12000'); p.fill('#sPlace', '스타벅스'); pick_cat(p)
    p.click('#sPm [data-pm="card"]'); p.wait_for_timeout(150)
    c = chips(p); sel = [x for x in c if x['on']]
    check('카드 결제를 고르면 카드가 앞에 옴 (계좌는 더보기로)', c and all(x['id'] != bank['id'] for x in c) and sel and sel[0]['id'] != bank['id'], c)
    p.click(f'#sPays [data-sp="{card["id"]}"]') if p.locator(f'#sPays [data-sp="{card["id"]}"]').count() else (p.click('#sPays [data-allp]'), p.click(f'#sPays [data-sp="{card["id"]}"]'))
    c = chips(p)
    check('같은 은행 이름의 계좌가 있으면 카드 칩에 "카드" 표시', any(x['id'] == card['id'] and x['t'] == '카카오뱅크 체크카드카드' for x in c), c)
    check('카드 선택 시 카드 실적 안내·실적 제외 칸', '카드 실적·혜택에 반영돼요' in p.inner_text('#sPmHint') and p.locator('#sExRow').is_visible())
    submit(p)
    e_card = (find_entry(p, '스타벅스') or [{}])[0]
    check('카드 결제 기록 저장 (pm=card) → 카드 실적 집계', e_card.get('pm') == 'card' and e_card['pay'] == card['id'] and p.evaluate(f"SS_AI_TEST.cardSpent('{card['id']}')") == 12000, e_card)

    # 계좌 칩을 누르면 결제 방식이 계좌이체로 바뀌고, 카드 칩을 누르면 카드 결제로
    open_sheet(p); p.click('#sPm [data-pm="card"]'); p.click('#sPays [data-allp]') if p.locator('#sPays [data-allp]').count() else None
    p.click(f'#sPays [data-sp="{bank["id"]}"]'); p.wait_for_timeout(100)
    check('카드 결제 중 계좌 칩을 누르면 계좌이체·현금으로 전환', pm_pressed(p) == 'xfer', pm_pressed(p))
    p.click('#sPays [data-allp]') if p.locator('#sPays [data-allp]').count() else None
    p.click(f'#sPays [data-sp="{card["id"]}"]'); p.wait_for_timeout(100)
    check('계좌 중 카드 칩을 누르면 카드 결제로 전환', pm_pressed(p) == 'card', pm_pressed(p))
    p.evaluate("document.getElementById('sheet').close()")

    # 내역 수정 화면도 같은 구분
    go(p, 'expense')
    p.click(f'#view tr[data-ed="{e_auto[0]["id"]}"] td:nth-child(3)'); p.wait_for_selector('#sheet', state='visible')
    check('내역 수정 화면에도 결제 방식 구분 (계좌 자동이체 선택됨)', p.inner_text('#sTitle') == '내역 수정' and pm_pressed(p) == 'auto', pm_pressed(p))
    p.evaluate("document.getElementById('sheet').close()")

    # ---------- 예전 기록(pm 없음) 하위 호환 ----------
    cats = p.evaluate("SS_AI_TEST.catIds('var')"); fcats = p.evaluate("SS_AI_TEST.catIds('fix')")
    put(p, {'id': 'e_old_bank', 'date': day(3), 'type': 'var', 'cat': cats[0], 'pay': bank['id'], 'place': '예전 계좌 지출', 'amount': 7000})
    put(p, {'id': 'e_old_card', 'date': day(3), 'type': 'var', 'cat': cats[0], 'pay': card['id'], 'place': '예전 카드 지출', 'amount': 3000})
    check('예전 계좌 기록(pm 없음) → 계좌이체로 읽음 · 경고 없음', p.evaluate("SS_AI_TEST.pmOf('e_old_bank')") == 'xfer' and p.evaluate("SS_AI_TEST.needsPay('e_old_bank')") is False)
    check('예전 카드 기록(pm 없음) → 카드 결제로 읽음 · 실적 그대로', p.evaluate("SS_AI_TEST.pmOf('e_old_card')") == 'card' and p.evaluate(f"SS_AI_TEST.cardSpent('{card['id']}')") == 15000)
    go(p, 'setup'); go(p, 'expense')
    rows = p.evaluate("Object.fromEntries([...document.querySelectorAll('#view tr[data-ed]')].map(r=>[r.dataset.ed,r.textContent]))")
    check('지출 내역: 계좌 자동이체 → "자동이체" 배지', '자동이체' in rows.get(e_auto[0]['id'], ''), rows.get(e_auto[0]['id']))
    check('지출 내역: 계좌이체 → "계좌" 배지, 카드 결제는 배지 없음', '계좌' in rows.get('e_old_bank', '') and '자동이체' not in rows.get(e_card['id'], '') and '계좌' not in rows.get(e_card['id'], '').replace('카카오뱅크', ''), [rows.get('e_old_bank'), rows.get(e_card['id'])])
    check('지출 내역: 계좌 지출에 "결제수단 확인" 없음', '결제수단 확인' not in rows.get(e_auto[0]['id'], '') + rows.get('e_old_bank', ''))

    # ---------- 3) 가장 많이 사용한 가맹점: 변동지출만 ----------
    put(p, {'id': 'e_rent', 'date': day(1), 'type': 'fix', 'cat': fcats[0], 'pay': bank['id'], 'place': '월세', 'amount': 900000})
    put(p, {'id': 'e_ins', 'date': day(2), 'type': 'fix', 'cat': fcats[0], 'pay': bank['id'], 'place': '보험료', 'amount': 120000})
    put(p, {'id': 'e_ccp', 'date': day(2), 'type': 'var', 'cat': cats[0], 'pay': bank['id'], 'place': '신한카드 대금', 'amount': 500000})
    put(p, {'id': 'e_send', 'date': day(2), 'type': 'var', 'cat': cats[0], 'pay': bank['id'], 'place': '친구 송금', 'amount': 200000})
    put(p, {'id': 'e_cp', 'date': day(4), 'type': 'var', 'cat': cats[0], 'pay': card['id'], 'place': '쿠팡', 'amount': 30000})
    put(p, {'id': 'e_sb2', 'date': day(5), 'type': 'var', 'cat': cats[0], 'pay': card['id'], 'place': '스타벅스', 'amount': 6000})
    top = p.evaluate("SS_AI_TEST.topPlaces()"); names = [q['p'] for q in top]
    check('가맹점 순위: 고정지출(월세·보험료) 제외', '월세' not in names and '보험료' not in names, names)
    check('가맹점 순위: 카드대금·송금(이체성) 제외', not any('대금' in n or '송금' in n for n in names), names)
    sb = [q for q in top if q['p'] == '스타벅스']
    check('가맹점 순위: 변동지출만 합산·횟수 (스타벅스 2회 18,000원)', sb and sb[0]['v'] == 18000 and sb[0]['n'] == 2 and names[0] == '관리비', top)
    go(p, 'setup'); go(p, 'expense')
    mer = p.evaluate("(()=>{const s=[...document.querySelectorAll('#view section.c')].find(x=>/가장 많이 사용한 가맹점/.test(x.querySelector('h2')?.textContent||''));return s?{h:s.querySelector('h2').textContent,t:s.textContent}:null})()")
    check('가맹점 카드 제목 옆 "변동지출만" 표기', mer and '변동지출만' in mer['h'] and '고정지출' in mer['t'] and '제외' in mer['t'], mer)
    check('가맹점 카드 화면에 월세·카드대금 없음', mer and '월세' not in mer['t'] and '신한카드 대금' not in mer['t'] and '쿠팡' in mer['t'], mer and mer['t'][:200])
    ctxtop = p.evaluate("SS_AI_TEST.ctxTop()")
    check('AI 비서 데이터도 같은 기준(변동지출만)', ctxtop and all(q['place'] not in ('월세', '보험료', '신한카드 대금', '친구 송금') for q in ctxtop) and ctxtop[0]['place'] == '관리비', ctxtop)

    # ---------- 2) 지출 탭 빠른 이동 (데스크톱) ----------
    p.evaluate("scrollTo(0,0)"); p.wait_for_timeout(300)
    nav = p.evaluate("(()=>{const n=document.getElementById('xnav');if(!n)return null;const cs=getComputedStyle(n);return{pos:cs.position,labels:[...n.querySelectorAll('a')].map(a=>a.textContent),r:n.getBoundingClientRect().left,w:innerWidth}})()")
    check('지출 탭 옆에 빠른 이동 목차 (sticky, 오른쪽)', nav and nav['pos'] == 'sticky' and nav['r'] > nav['w'] * 0.7, nav)
    check('목차에 주요 섹션 (요약·납부 마감·분류별·가맹점·상세 거래)', nav and all(any(k in l for l in nav['labels']) for k in ('요약', '납부', '분류별', '가맹점 순위', '상세 거래 내역')), nav and nav['labels'])
    check('처음엔 "요약"이 현재 위치로 표시', p.evaluate("document.querySelector('#xnav a.on')?.textContent") == '요약')
    lid = p.evaluate("[...document.querySelectorAll('#xnav a')].find(a=>a.textContent==='가맹점 순위').dataset.xgo")
    p.click(f'#xnav a[data-xgo="{lid}"]'); p.wait_for_timeout(1600)
    pos = p.evaluate(f"(()=>{{const s=document.getElementById('{lid}').getBoundingClientRect();const n=document.getElementById('xnav').getBoundingClientRect();return{{top:s.top,ny:n.top,nb:n.bottom,h:innerHeight,y:scrollY}}}})()")
    check('목차 클릭 → 가맹점 순위 섹션으로 이동', pos['y'] > 300 and 0 <= pos['top'] < 200, pos)
    check('스크롤해도 목차가 화면에 따라옴', 0 <= pos['ny'] < pos['h'] and pos['nb'] > 0, pos)
    check('이동한 섹션이 활성 표시', p.evaluate("SS_AI_TEST.xnavActive()") == lid and p.evaluate("document.querySelector('#xnav a.on')?.dataset.xgo") == lid)
    tid = p.evaluate("[...document.querySelectorAll('#xnav a')].find(a=>a.textContent==='상세 거래 내역').dataset.xgo")
    p.evaluate(f"(()=>{{const s=document.getElementById('{tid}');scrollTo(0,s.getBoundingClientRect().top+scrollY-90)}})()"); p.wait_for_timeout(500)
    act = p.evaluate("document.querySelector('#xnav a.on')?.textContent")
    check('직접 스크롤하면 지금 보는 섹션으로 활성 표시가 바뀜', act in ('상세 거래 내역', '가져오기·내보내기'), act)
    p.evaluate("scrollTo(0,0)"); p.wait_for_timeout(500)
    check('맨 위로 올리면 다시 "요약"', p.evaluate("document.querySelector('#xnav a.on')?.textContent") == '요약')
    go(p, 'cards')
    check('다른 탭에는 빠른 이동 목차 없음', p.locator('#xnav').count() == 0)
    check('콘솔 오류 없음 (데스크톱)', not errs, errs[:3])
    p.close()

    # ---------- 좁은 화면: 위쪽 칩 바 ----------
    mctx = br.new_context(viewport={'width': 390, 'height': 820}, locale='ko-KR', is_mobile=True, has_touch=True); setup(mctx); merrs = []
    m = new_page(mctx, merrs); login(m); close_popup(m)
    for e in ({'id': 'm1', 'type': 'var', 'place': '편의점', 'amount': 4000}, {'id': 'm2', 'type': 'fix', 'place': '월세', 'amount': 800000}):
        t = e['type']; cid = m.evaluate(f"SS_AI_TEST.catIds('{t}')")[0]
        put(m, dict(e, date=day(6), cat=cid, pay=''))
    go(m, 'expense'); m.wait_for_timeout(300)
    mn = m.evaluate("(()=>{const n=document.getElementById('xnav');const ol=n.querySelector('ol');const cs=getComputedStyle(ol);return{pos:getComputedStyle(n).position,dir:cs.flexDirection,h:n.offsetHeight,over:document.documentElement.scrollWidth-innerWidth}})()")
    check('모바일: 빠른 이동이 위쪽 가로 칩 바로 (본문 안 가림)', mn['pos'] == 'sticky' and mn['dir'] == 'row' and mn['h'] < 70 and mn['over'] <= 1, mn)
    mid = m.evaluate("[...document.querySelectorAll('#xnav a')].find(a=>a.textContent==='상세 거래 내역').dataset.xgo")
    m.click(f'#xnav a[data-xgo="{mid}"]'); m.wait_for_timeout(1600)
    mp = m.evaluate(f"(()=>{{const s=document.getElementById('{mid}').getBoundingClientRect(),n=document.getElementById('xnav').getBoundingClientRect();return{{top:s.top,nb:n.bottom,nt:n.top}}}})()")
    check('모바일: 칩 누르면 섹션으로 이동 · 칩 바가 제목을 가리지 않음', mp['top'] >= mp['nb'] - 2 and mp['top'] < 260 and mp['nt'] >= 0, mp)
    check('모바일: 이동한 섹션 칩이 활성', m.evaluate("document.querySelector('#xnav a.on')?.dataset.xgo") == mid)
    mer = m.evaluate("(()=>{const s=[...document.querySelectorAll('#view section.c')].find(x=>/가장 많이 사용한 가맹점/.test(x.querySelector('h2')?.textContent||''));return s?s.textContent:''})()")
    check('모바일: 가맹점 순위도 변동지출만 (월세 없음)', '변동지출만' in mer and '편의점' in mer and '월세' not in mer, mer[:200])
    check('콘솔 오류 없음 (모바일)', not merrs, merrs[:3])
    mctx.close()

    # ---------- 체험 화면 ----------
    dctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(dctx); derrs = []
    d = new_page(dctx, derrs); d.goto(BASE + '/demo.html'); d.wait_for_timeout(1800); close_popup(d)
    go(d, 'expense')
    check('체험: 지출 탭 빠른 이동 · 변동지출만 표시', d.locator('#xnav a').count() >= 8 and '변동지출만' in d.inner_text('#view'))
    d.click('.rec[data-open]'); d.wait_for_selector('#sheet', state='visible')
    check('체험: 기록하기 결제 방식 구분 작동', d.locator('#sPm').is_visible() and (d.click('#sPm [data-pm="xfer"]') or True) and pm_pressed(d) == 'xfer')
    check('체험: 콘솔 오류 없음', not derrs, derrs[:3])
    br.close()

ok = sum(1 for _, r in results if r)
print(f'\n{ok}/{len(results)} 통과')
sys.exit(0 if ok == len(results) else 1)
