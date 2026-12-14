"""카드 통합 · 기록하기 안 결제수단 관리 · 드래그 정렬 · 회사 복지 (예시) 기본값 검증 (가짜 Supabase)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_v4_tests.py"""
import copy, json, os, pathlib, sys
sys_path_hack = __import__('sys').path.insert(0, __import__('os').path.dirname(__file__))
from setgrp import autoreveal, open_group_for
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
    p = autoreveal(ctx.new_page())
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'status of 5' not in m.text else None)
    return p
def login(p):
    p.goto(BASE + '/login.html'); p.evaluate(f"localStorage.setItem('mock-session',{json.dumps(SESSION)})")
    p.goto(BASE + '/index.html'); p.wait_for_selector('#view'); p.wait_for_timeout(1800)
db = lambda p: p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
L = lambda p: db(p)[LEDGER]['data']
entries = lambda p: [r['data'] for k, r in db(p).items() if '/ledger/entries/' in k and not r['deleted']]
def go(p, h): p.evaluate(f"location.hash='#{h}'"); p.wait_for_timeout(450)
def close_popup(p):
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
def close_drawer(p):
    if not p.evaluate("document.getElementById('drawer').open"): return
    p.click('#dClose'); p.wait_for_timeout(150)
    if p.locator('#drawer .mgbar').count(): p.click('#drawer [data-mgclose]'); p.wait_for_timeout(150)
def chips(p): return p.evaluate("[...document.querySelectorAll('#sPays [data-sp]')].map(b=>b.textContent.trim())")
def drag(p, handle, target, below=False):
    p.locator(target).scroll_into_view_if_needed(); p.locator(handle).scroll_into_view_if_needed(); p.wait_for_timeout(100)
    a = p.locator(handle).bounding_box(); b = p.locator(target).bounding_box()
    p.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2); p.mouse.down()
    ty = b['y'] + (b['height'] * 0.85 if below else b['height'] * 0.15)
    for i in range(1, 9): p.mouse.move(a['x'] + a['width'] / 2, a['y'] + (ty - a['y']) * i / 8); p.wait_for_timeout(15)
    p.mouse.up(); p.wait_for_timeout(150)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = new_page(ctx, errs); login(p); close_popup(p)

    # ---------- 4) 회사 복지 (예시) 기본값 ----------
    W = (L(p).get('welfareAll') or L(p)['welfare'])
    names = [w['name'] for w in W]
    check('복지 기본값: 새 가계부에 (예시) 복지 7개', len(W) == 7 and all(n.startswith('(예시)') for n in names), names)
    by = {w['id']: w for w in W}
    check('복지 기본값: 체력단련비 월 50,000원 · 매월 말일 마감', by.get('wx_fit', {}).get('limit') == 50000 and by['wx_fit']['frequency'] == 'monthly' and by['wx_fit']['deadlineDay'] == 31)
    check('복지 기본값: 건강검진비 연 1회 300,000원 · 연간 마감일', by.get('wx_checkup', {}).get('frequency') == 'oncePerYear' and by['wx_checkup']['limit'] == 300000 and by['wx_checkup']['deadline'] == '11-30')
    check('복지 기본값: 자기개발·도서 월 100,000원', by.get('wx_dev', {}).get('limit') == 100000 and by['wx_dev']['frequency'] == 'monthly')
    check('복지 기본값: 공연 관람 연 200,000원 · 12-15 마감', by.get('wx_show', {}).get('limit') == 200000 and by['wx_show']['frequency'] == 'yearly' and by['wx_show']['deadline'] == '12-15')
    check('복지 기본값: 생일 상품권 100,000원 + 당일 반차 메모', by.get('wx_bday', {}).get('kind') == 'grant' and by['wx_bday']['limit'] == 100000 and '당일 반차' in by['wx_bday']['desc'] and by['wx_bday']['deadline'])
    check('복지 기본값: 명절상여금 설·추석 각 300,000원 · 마감일', all(by.get(i, {}).get('limit') == 300000 and by[i]['kind'] == 'grant' and by[i]['deadline'] for i in ('wx_seol', 'wx_chuseok')))
    check('복지 기본값: 예시 복지는 접속 팝업을 띄우지 않음', not p.evaluate("!!(document.getElementById('dueDlg')||{}).open"))
    go(p, 'welfare'); v = p.inner_text('#view')
    check('복지 탭: (예시) 항목과 연간 마감 D-Day 표시', '(예시) 공연 관람 지원비' in v and p.evaluate("[...document.querySelectorAll('#view .dday')].some(b=>/D-|지남|완료/.test(b.textContent))"))
    # 사용자가 이름(예시 제거)·금액·마감일을 고칠 수 있음
    p.click('#view [data-wf="wx_show"]'); p.wait_for_selector('#wfF')
    p.fill('#wfF [name=name]', '공연 관람 지원비'); p.fill('#wfF [name=limit]', '150000'); p.fill('#wfF [name=deadline]', '12-20')
    p.click('#drawer [data-savewf]'); p.wait_for_timeout(700)
    w = [x for x in (L(p).get('welfareAll') or L(p)['welfare']) if x['id'] == 'wx_show'][0]
    check('복지: (예시) 제거·금액·마감일 수정 저장', w['name'] == '공연 관람 지원비' and w['limit'] == 150000 and w['deadline'] == '12-20', w)
    p.reload(); p.wait_for_timeout(1500); close_popup(p)
    check('복지: 다시 열어도 기존 복지를 덮어쓰지 않음', len(L(p).get('welfareAll') or L(p)['welfare']) == 7 and any(x['name'] == '공연 관람 지원비' for x in (L(p).get('welfareAll') or L(p)['welfare'])))

    # ---------- 1) 카드 통합 ----------
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#cardF')
    p.fill('[name=c_name]', '통합 테스트 카드'); p.select_option('[name=c_ctype]', 'credit'); p.click('[data-savecard]'); p.wait_for_timeout(800); close_drawer(p)
    cid = [x for x in L(p)['pays'] if x['name'] == '통합 테스트 카드'][0]['id']
    pg = L(p).get('payGroups') or {}
    check('카드 혜택 탭에서 만든 카드 → 결제수단(변동·고정) 목록에도', any(x['id'] == cid for x in pg.get('var', [])) and any(x['id'] == cid for x in pg.get('fix', [])), pg.get('var'))
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible')
    check('기록하기에 같은 카드가 바로 보임', '통합 테스트 카드' in chips(p), chips(p))
    p.evaluate("document.getElementById('sheet').close()")
    go(p, 'setup'); row = f'#pmrows tr[data-pid="{cid}"]'
    p.fill(f'{row} [data-pmname]', '통합 카드 (이름 변경)'); p.fill(f'{row} [data-pmbill]', '14')
    bank = p.evaluate(f"[...document.querySelectorAll('{row} [data-pmlink] option')].map(o=>o.value).filter(Boolean)[0]||''")
    if bank: p.select_option(f'{row} [data-pmlink]', bank)
    p.click('[data-pmsave="var"]'); p.wait_for_timeout(700)
    go(p, 'cards'); v = p.inner_text('#view')
    c = [x for x in L(p)['pays'] if x['id'] == cid][0]
    check('설정에서 바꾼 이름·결제일·결제 계좌 → 카드 혜택 탭에 그대로', '통합 카드 (이름 변경)' in v and c['billDay'] == 14 and (not bank or c['acct'] == bank), c)
    p.click(f'#view [data-card="{cid}"]'); p.wait_for_selector('#cardF'); p.fill('[name=c_name]', '통합 카드 B'); p.click('[data-savecard]'); p.wait_for_timeout(700); close_drawer(p)
    go(p, 'setup')
    check('카드 혜택 탭에서 바꾼 이름 → 결제수단 설정에 그대로', p.input_value(f'{row} [data-pmname]') == '통합 카드 B')
    # 기록 → 실적 집계 · 연결 계좌
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible'); p.fill('#sAmt', '23000')
    p.evaluate("(()=>{const b=document.querySelector('#sCats button[data-sc]');b&&b.click()})()"); p.click(f'#sPays [data-sp="{cid}"]')
    p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(800)
    spent = p.evaluate(f"SS_AI_TEST.cardSpent('{cid}')")
    check('이 카드로 기록한 지출 → 카드 실적에 바로 집계', spent == 23000, spent)
    # 삭제: 거래가 있으면 숨김(보관)
    go(p, 'cards'); p.click(f'#view [data-card="{cid}"]'); p.wait_for_selector('#cardF'); p.click(f'[data-delcard="{cid}"]'); p.click(f'[data-delcard="{cid}"]'); p.wait_for_timeout(700)
    c = [x for x in L(p)['pays'] if x['id'] == cid]
    check('거래가 있는 카드 삭제 → 숨김 처리, 과거 거래는 그대로', c and c[0].get('off') and any(e['pay'] == cid for e in entries(p)) and '통합 카드 B' not in p.inner_text('#view'))
    check('숨긴 카드는 결제수단 목록에서도 빠짐', not any(x['id'] == cid for x in L(p)['payGroups']['var']))

    # 자동 매칭 마이그레이션 (같은/비슷한 이름으로 따로 등록된 카드)
    entry0 = [e for e in entries(p) if e['pay'] == cid][0]
    D = db(p); led = D[LEDGER]['data']
    led['pays'].append({'id': 'p_dup_other', 'name': '예시 딥카드', 'kind': 'other', 'color': '', 'benefits': []})
    led['pays'].append({'id': 'k_dup_card', 'name': '예시 딥 신용카드', 'kind': 'card', 'ctype': 'credit', 'acct': '', 'billDay': 25, 'benefits': [{'id': 'b1', 'name': '커피 할인', 'kind': 'percent', 'rate': 10}]})
    led['payGroups']['var'].append({'id': 'p_dup_other', 'show': True}); led['mig8'] = False
    ek = [k for k in D if f'/ledger/entries/{entry0["id"]}' in k][0]
    ne = copy.deepcopy(D[ek]); ne['data'] = dict(ne['data'], id='e_migtest', pay='p_dup_other', amount=4100); ne['path'] = ne['path'].replace(entry0['id'], 'e_migtest'); ne['doc_id'] = 'e_migtest'
    D[ek.replace(entry0['id'], 'e_migtest')] = ne
    p.evaluate("d=>localStorage.setItem('mock-db',JSON.stringify(d))", D)
    p.reload(); p.wait_for_timeout(2500); close_popup(p)
    led = L(p); pays = {x['id']: x for x in led['pays']}
    me = [e for e in entries(p) if e['id'] == 'e_migtest']
    check('자동 매칭: 비슷한 이름의 결제수단(기타) → 카드 하나로 합침', 'p_dup_other' not in pays and 'k_dup_card' in pays and led.get('mig8') and led.get('payAlias', {}).get('p_dup_other') == 'k_dup_card', list(pays)[-4:])
    check('자동 매칭: 거래는 금액 그대로 카드로 옮김', me and me[0]['pay'] == 'k_dup_card' and me[0]['amount'] == 4100, me)
    check('자동 매칭: 기록 남김 + 결제수단 목록도 카드로', (led.get('cardLinkLog') or {}).get('merged') and any(x['id'] == 'k_dup_card' for x in led['payGroups']['var']) and not any(x['id'] == 'p_dup_other' for x in led['payGroups']['var']))

    # ---------- 2) 기록하기 창 안 결제수단 관리 ----------
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet', state='visible')
    p.fill('#sAmt', '7777'); p.fill('#sPlace', '수단 편집 중 입력')
    p.click('[data-pmx]'); p.wait_for_selector('#pmxList')
    check('기록하기 창에 [수단 관리] 편집 칸', p.locator('#pmxList li').count() >= 2)
    p.fill('#pmxName', '테스트 페이'); p.select_option('#pmxKind', 'pay'); p.click('[data-pmxadd]'); p.wait_for_timeout(600)
    newp = [x for x in L(p)['pays'] if x['name'] == '테스트 페이']
    check('새 결제수단 추가 → 칩에 생기고 바로 선택', newp and '테스트 페이' in chips(p) and p.evaluate("SS_AI_TEST.sheetPay()") == newp[0]['id'])
    check('추가해도 작성 중이던 금액·사용처 그대로', p.input_value('#sAmt').replace(',', '') == '7777' and p.input_value('#sPlace') == '수단 편집 중 입력')
    p.fill('#pmxName', '테스트 새 카드'); p.select_option('#pmxKind', 'card'); p.click('[data-pmxadd]'); p.wait_for_timeout(600)
    nc = [x for x in L(p)['pays'] if x['name'] == '테스트 새 카드']
    check('기록하기에서 추가한 카드 → 카드 혜택 탭 카드로도', nc and nc[0]['kind'] == 'card' and p.evaluate(f"SS_AI_TEST.isCard('{nc[0]['id']}')"))
    first = p.evaluate("document.querySelector('#pmxList li').dataset.pid")
    p.fill('#pmxList li:first-child [data-x=name]', '이름 바꾼 수단')
    last_li = '#pmxList li:last-child'
    drag(p, '#pmxList li:last-child .dnd-h', '#pmxList li:first-child')
    order = p.evaluate("[...document.querySelectorAll('#pmxList li')].map(l=>l.dataset.pid)")
    check('기록하기 수단 목록: 드래그로 순서 변경', order[0] != first and order[1] == first, order)
    p.click('[data-pmxsave]'); p.wait_for_timeout(700)
    g = [x['id'] for x in L(p)['payGroups']['var']]
    check('수정 저장: 이름·순서가 설정에도 반영', any(x['name'] == '이름 바꾼 수단' for x in L(p)['pays']) and g[:2] == order[:2], g[:3])
    check('수정 저장 뒤에도 입력값 유지', p.input_value('#sAmt').replace(',', '') == '7777')
    tid = newp[0]['id']
    p.click(f'[data-pmxdel="{tid}"]'); p.click(f'[data-pmxdel="{tid}"]'); p.wait_for_timeout(600)
    check('거래 없는 수단 삭제 → 완전히 삭제', not any(x['id'] == tid for x in L(p)['pays']) and '테스트 페이' not in chips(p))
    check('삭제해도 작성 중이던 값 유지 · 창 열림', p.input_value('#sPlace') == '수단 편집 중 입력' and p.evaluate("document.getElementById('sheet').open"))
    p.click('[data-pmxclose]')
    p.evaluate("(()=>{const b=document.querySelector('#sCats button[data-sc]');b&&b.click()})()"); p.click(f'#sPays [data-sp="{nc[0]["id"]}"]')
    p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(800)
    check('기록하기에서 만든 카드로 바로 저장', any(e['place'] == '수단 편집 중 입력' and e['pay'] == nc[0]['id'] and e['amount'] == 7777 for e in entries(p)))

    # ---------- 3) 드래그 정렬 (설정 카테고리) ----------
    go(p, 'setup')
    rows = "[data-sx='var'] tbody tr"
    open_group_for(p, rows)
    before = p.evaluate(f"[...document.querySelectorAll(\"{rows}\")].map(r=>r.dataset.id)")
    drag(p, f"[data-sx='var'] tbody tr:nth-child(4) .dnd-h", f"[data-sx='var'] tbody tr:nth-child(1)")
    after = p.evaluate(f"[...document.querySelectorAll(\"{rows}\")].map(r=>r.dataset.id)")
    check('카테고리: 마우스로 4번째를 맨 위로', after[0] == before[3] and after[1] == before[0], after[:4])
    check('카테고리: 드래그하면 저장 안 된 변경 표시', p.evaluate("document.querySelector('[data-scard=cats]').classList.contains('is-dirty')"))
    p.focus(f"[data-sx='var'] tbody tr:nth-child(1) .dnd-h"); p.keyboard.press('ArrowDown'); p.wait_for_timeout(100)
    k2 = p.evaluate(f"[...document.querySelectorAll(\"{rows}\")].map(r=>r.dataset.id)")
    check('카테고리: 손잡이에서 ↓ 키로도 이동', k2[1] == before[3], k2[:3])
    # 터치 드래그 (pointerType=touch)
    p.evaluate(f"""(()=>{{const rs=[...document.querySelectorAll("{rows}")],h=rs[2].querySelector('.dnd-h'),t=rs[0].getBoundingClientRect(),a=h.getBoundingClientRect();
      const ev=(type,y)=>new PointerEvent(type,{{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:a.left+4,clientY:y}});
      h.dispatchEvent(ev('pointerdown',a.top+4));for(let i=1;i<=6;i++)h.dispatchEvent(ev('pointermove',a.top+(t.top+2-a.top)*i/6));h.dispatchEvent(ev('pointerup',t.top+2))}})()""")
    k3 = p.evaluate(f"[...document.querySelectorAll(\"{rows}\")].map(r=>r.dataset.id)")
    check('카테고리: 터치 드래그로 맨 위로', k3[0] == k2[2], k3[:3])
    save = p.locator("[data-scard=cats] .pri").first; save.click(); p.wait_for_timeout(800)
    saved = [c['id'] for c in L(p)['cats']['var']]
    check('카테고리: 저장하면 바뀐 순서 그대로', saved[:3] == k3[:3], saved[:3])
    # 결제수단 설정 표 · 복지 정책 표도 손잡이
    check('결제수단 설정 표·복지 정책 표에도 ⠿ 손잡이', p.locator('#pmrows .dnd-h').count() > 0 and p.locator('#wprows .dnd-h').count() > 0)
    check('콘솔 오류 없음', not errs, errs[:3])
    ctx.close()

    # ---------- 기존 복지가 있는 계정: 자동으로 덮어쓰지 않음 · 버튼으로 빠진 예시만 ----------
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}); setup(ctx); errs = []
    p = new_page(ctx, errs)
    p.goto(BASE + '/login.html'); p.evaluate(f"localStorage.setItem('mock-session',{json.dumps(SESSION)})")
    p.goto(BASE + '/index.html'); p.wait_for_timeout(1800); close_popup(p)
    D = db(p); led = D[LEDGER]['data']; led['welfare'] = [{'id': 'w_mine', 'name': '우리 회사 식대', 'kind': 'claim', 'frequency': 'monthly', 'limit': 120000}]; led['welfareAll'] = led['welfare']; led['wfSeeded'] = False
    p.evaluate("d=>localStorage.setItem('mock-db',JSON.stringify(d))", D); p.reload(); p.wait_for_timeout(1800); close_popup(p)
    W = L(p).get('welfareAll') or L(p)['welfare']
    check('기존 복지가 있으면 예시를 자동으로 넣지 않음', [w['name'] for w in W] == ['우리 회사 식대'] and L(p).get('wfSeeded'), [w['name'] for w in W])
    go(p, 'setup'); p.click('[data-seed]'); p.wait_for_timeout(800)
    W = L(p).get('welfareAll') or L(p)['welfare']
    check('기본 예시 추가 버튼: 내 복지는 그대로 + 예시 7개 추가', W[0]['name'] == '우리 회사 식대' and W[0]['limit'] == 120000 and sum(1 for w in W if w['name'].startswith('(예시)')) == 7, [w['name'] for w in W])
    check('콘솔 오류 없음 (기존 계정)', not errs, errs[:3])
    ctx.close()

    # ---------- 체험 화면 ----------
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); setup(ctx); errs = []
    p = new_page(ctx, errs); p.goto(BASE + '/demo.html'); p.wait_for_timeout(1800)
    go(p, 'welfare'); v = p.inner_text('#view')
    check('체험: (예시) 복지 기본값이 보임', '(예시) 건강지원비 - 체력단련비 지원' in v and '(예시) 명절상여금 (추석)' in v)
    p.evaluate("openSheet()")
    p.wait_for_selector('#sheet', state='visible'); p.click('[data-pmx]'); p.wait_for_selector('#pmxList')
    check('체험: 기록하기 수단 관리 칸이 열림', p.locator('#pmxList li').count() > 0)
    p.click('[data-pmxsave]'); p.wait_for_timeout(300)
    check('체험: 저장은 막고 안내', '예시' in p.inner_text('#toast'))
    check('체험: 콘솔 오류 없음', not errs, errs[:3])
    ctx.close(); br.close()

bad = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} 통과')
sys.exit(1 if bad else 0)
