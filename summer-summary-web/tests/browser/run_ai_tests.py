"""AI 보조 기능 브라우저 검증 (가짜 Supabase · 가짜 /api, 외부 네트워크 없음)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_ai_tests.py
A) AI 키가 없을 때(서버가 /api를 모름): 기본 규칙으로 읽기 · 친절한 안내 · 앱이 깨지지 않음
B) AI가 답할 때(가짜 응답): 캡처 스캔 → 미리보기 → 고른 항목만 등록, 혜택 붙여넣기, 카테고리 생성, 건의사항 전송
C) 체험 화면: 예시 결과 · 팝업 없음 · 서버 호출 없음"""
import base64, datetime, json, os, pathlib, sys
sys_path_hack = __import__('sys').path.insert(0, __import__('os').path.dirname(__file__))
from setgrp import autoreveal, open_group_for
from playwright.sync_api import sync_playwright

BASE = os.environ.get('SS_BASE', 'http://localhost:8765')
HERE = pathlib.Path(__file__).parent
MOCK = (HERE / 'mock-supabase.js').read_text(encoding='utf-8')
UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
SESSION = json.dumps({'access_token': 't', 'user': {'id': UID, 'email': 'tester@example.com'}})
LEDGER = f'{UID}|data/users/{UID}/ledger'
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
today = datetime.date.today()
PGC1 = '카뱅 청년미래적금 12일 자동이체, 계좌이고 저축용이야 50만원씩 입금해 이건 메모에 써줘'
PGC2 = '카카오 세이프 박스 비상금 모으는 용도이고 급여지연·긴급상황·상해 및 사고 등 위한거 12일 수동이체 해야해 매월 30만원씩 저축해'
LIFE = '''예시 Life 체크카드
Life 서비스
커피·도서·통신·배달·스포츠 10% 청구할인 (영역별 월 1회, 회당 최대 5천원 할인)
- 커피: 스타벅스, 투썸플레이스, 이디야커피
- 도서: 교보문고, YES24, 알라딘, 영풍문고
- 통신: SKT·KT·LG U+ 통신요금 자동이체 시
- 배달: 배달의민족 앱 결제 시
- 스포츠: 헬스·필라테스·요가 업종
전월 실적 30만원 이상 시 제공, 통합 월 할인한도 1만원
대중교통 5% 캐시백 일 1회, 월 최대 3천원
편의점(GS25, CU) 1,000원 할인 (일 1회, 월 5회)
유의사항: 상품권·선불카드 충전 및 무이자할부는 실적 및 할인 대상에서 제외됩니다.'''
past = today - datetime.timedelta(days=3)
results = []
def check(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('ok   ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))

def setup(ctx, api=None):
    def route(r):
        u = r.request.url
        if 'supabase-js' in u:
            return r.fulfill(status=200, content_type='application/javascript', body=MOCK)
        if api and '/api/' in u:
            return api(r)
        if u.startswith(BASE):
            return r.continue_()
        return r.fulfill(status=200, content_type='text/css' if '.css' in u else 'application/octet-stream', body='')
    ctx.route('**/*', route)

def login_page(ctx, errs):
    p = autoreveal(ctx.new_page())
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'status of 50' not in m.text and 'status of 404' not in m.text else None)
    p.goto(BASE + '/login.html'); p.evaluate(f"localStorage.setItem('mock-session',{json.dumps(SESSION)})")
    p.goto(BASE + '/index.html'); p.wait_for_selector('#view'); p.wait_for_timeout(1500)
    return p

db = lambda p: p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
entries = lambda p: [r['data'] for k, r in db(p).items() if '/ledger/entries/' in k and not r['deleted']]
def close_drawer(p):
    p.click('#dClose'); p.wait_for_timeout(150)
    if p.locator('#drawer .mgbar').count(): p.click('#drawer [data-mgclose]'); p.wait_for_timeout(150)
def go(p, h): p.evaluate(f"location.hash='#{h}'"); p.wait_for_timeout(450)

with sync_playwright() as pw:
    br = pw.chromium.launch()

    # ---------- A) AI 키 없음 ----------
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = login_page(ctx, errs)
    check('A 처음에는 납부 팝업 없음 (등록한 항목 없음)', not p.evaluate("!!(document.getElementById('dueDlg')||{}).open"))
    go(p, 'expense')
    v = p.inner_text('#view')
    check('A 지출 탭: 납부 마감 칸과 캡처 버튼', '납부 마감 챙기기' in v and p.is_visible('#view [data-scan]'))
    # 한 줄 등록 (규칙으로)
    p.fill('#dueQ', f'가스비 {past.month}월 {past.day}일까지 45,000원 납부'); p.click('[data-dueai]'); p.wait_for_selector('#duePrev .dqf', timeout=5000)
    check('A 한 줄 등록: AI 없이 기본 규칙으로 읽었다는 안내', '기본 규칙' in p.inner_text('#duePrev'))
    check('A 한 줄 등록: 항목명·금액·날짜를 읽음', p.input_value('#duePrev [name=name]') == '가스비' and p.input_value('#duePrev [name=amount]') == '45,000' and p.input_value('#duePrev [name=date]') == past.isoformat(), [p.input_value('#duePrev [name=name]'), p.input_value('#duePrev [name=date]')])
    p.click('[data-dueqok]'); p.wait_for_timeout(700)
    dues = db(p)[LEDGER]['data'].get('dues', [])
    check('A 납부 항목이 설정 문서에 저장됨', len(dues) == 1 and dues[0]['name'] == '가스비' and dues[0]['amount'] == 45000 and dues[0]['repeat'] == 'once', dues)
    p.fill('#dueQ', '월세 매월 25일 50만원'); p.click('[data-dueai]'); p.wait_for_selector('#duePrev .dqf', timeout=5000)
    check('A 매월 항목: 반복·날짜·금액', p.input_value('#duePrev [name=repeat]') == 'monthly' and p.input_value('#duePrev [name=day]') == '25' and p.input_value('#duePrev [name=amount]') == '500,000')
    p.click('[data-dueqok]'); p.wait_for_timeout(600)
    check('A 납부 항목 2건', len(db(p)[LEDGER]['data'].get('dues', [])) == 2)
    check('A 알림 종에 납부 항목이 잡힘', p.evaluate("!document.getElementById('bellN').hidden"))
    # 다시 접속 → 팝업
    p.reload(); p.wait_for_timeout(1800)
    check('A 다시 접속하면 기한 지난 미납 팝업', p.evaluate("!!(document.getElementById('dueDlg')||{}).open") and '가스비' in p.inner_text('#dueDlg'))
    p.screenshot(path='/tmp/ss-shots/ai-due-popup.png')
    p.click('#dueDlg [data-duepay]'); p.wait_for_selector('#dueDlg .duepay')
    p.click('#dueDlg [data-duepayok]'); p.wait_for_timeout(900)
    ent = entries(p); d0 = [d for d in db(p)[LEDGER]['data']['dues'] if d['name'] == '가스비'][0]
    check('A 팝업에서 납부 완료 → 지출 내역 1건 기록', len(ent) == 1 and ent[0]['amount'] == 45000 and ent[0]['place'] == '가스비' and ent[0]['date'] == today.isoformat(), ent)
    check('A 납부 완료 표시가 저장됨', 'once' in d0.get('paid', {}) and d0['paid']['once']['e'] == ent[0]['id'] if ent else False)
    check('A 팝업에 다 끝났다는 안내', '모두 끝났어요' in p.inner_text('#dueDlg'))
    p.click('#dueDlg .shf [data-dueclose]'); p.wait_for_timeout(200)
    # 캡처 스캔: AI 없음 → 안내
    p.click('#view [data-scan]'); p.wait_for_selector('#scanBox')
    p.set_input_files('#scanFile', files=[{'name': 'cap.png', 'mimeType': 'image/png', 'buffer': PNG}]); p.wait_for_selector('.thumbs img')
    p.click('[data-scanrun]'); p.wait_for_selector('#scanBox .benerr', timeout=5000)
    check('A 캡처 스캔: AI가 없으면 직접 입력 안내, 앱은 그대로', '직접 입력' in p.inner_text('#scanBox'), p.inner_text('#scanBox')[-120:])
    p.click('[data-scanclose]'); p.wait_for_timeout(300)
    # 카드 혜택 붙여넣기 (규칙)
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#cpText', state='attached')
    p.evaluate("document.querySelector('.aipaste').open=true")
    p.fill('#cpText', '예시 생활 체크카드\n커피 전문점 10% 청구할인 (전월 실적 30만원 이상, 월 최대 5천원 할인)\n대중교통 5% 할인 월 3,000원 한도')
    p.click('[data-cprun]'); p.wait_for_selector('.cpres', timeout=5000)
    check('A 혜택 붙여넣기: 카드명·카드 종류 자동 입력', p.input_value('[name=c_name]') == '예시 생활 체크카드' and p.input_value('[name=c_ctype]') == 'check', p.input_value('[name=c_name]'))
    p.screenshot(path='/tmp/ss-shots/ai-cardpaste.png')
    check('A 혜택 붙여넣기: 혜택 2개 미리보기', p.evaluate("document.querySelectorAll('.cpres .benrow').length") == 2)
    p.click('[data-savecard]'); p.wait_for_timeout(800)
    card = [x for x in db(p)[LEDGER]['data']['pays'] if x['name'] == '예시 생활 체크카드']
    b0 = card[0]['benefits'] if card else []
    check('A 저장만 누르면 카드와 혜택이 함께 저장', len(b0) == 2 and b0[0]['rate'] == 10 and b0[0]['minSpend'] == 300000 and b0[0]['cap'] == 5000, b0)
    check('A 저장 뒤 카드 화면에 함께 추가했다는 안내', '혜택 2개를 함께 추가했어요' in p.inner_text('#drawer'))
    close_drawer(p)
    # 복합 혜택 안내글 (규칙) — 업종별로 나누고 가맹점·결제 구분·한도·횟수를 따로
    p.click('#view [data-card="new"]'); p.wait_for_selector('#cpText', state='attached'); p.evaluate("document.querySelector('.aipaste').open=true")
    p.fill('#cpText', LIFE); p.click('[data-cprun]'); p.wait_for_selector('.cpres', timeout=5000)
    R = p.evaluate("SS_AI_TEST.cardRules(document.getElementById('cpText').value).benefits.map(b=>({name:b.name,kind:b.kind,rate:b.rate,amount:b.amount,cap:b.cap,capPer:b.capPer,count:b.count,channel:b.channel,match:b.match,min:b.minSpend}))")
    names = [b['name'] for b in R]
    check('A 복합 줄 분리: 커피·도서·통신·배달·스포츠가 각각 혜택으로', names[:5] == ['커피 전문점 할인', '도서 할인', '통신비 할인', '배달앱 할인', '스포츠센터 할인'], names)
    check('A 복합 줄 분리: 대중교통 캐시백 · 편의점 정액 할인까지 7개', len(R) == 7 and R[5]['name'] == '대중교통 캐시백' and R[5]['kind'] == 'rate' and R[6]['kind'] == 'fixed' and R[6]['amount'] == 1000, R[5:])
    check('A 가맹점 키워드가 잘리지 않고 업종별로', R[1]['match'] == '교보문고, YES24, 알라딘, 영풍문고' and R[0]['match'] == '스타벅스, 투썸플레이스, 이디야커피' and R[6]['match'] == 'GS25, CU', [r['match'] for r in R])
    check('A 결제 구분: 통신=자동이체 · 배달=앱 결제 · 나머지=전체', [r['channel'] for r in R[:5]] == ['', '', 'autopay', 'app', ''], [r['channel'] for r in R])
    check('A 한도와 횟수를 섞지 않음: 회당 5천원 · 월 1회 / 월 3천원 · 일 1회', R[0]['cap'] == 5000 and R[0]['capPer'] == 'once' and R[0]['count'] == {'n': 1, 'per': 'month'} and R[5]['cap'] == 3000 and R[5]['capPer'] == 'month' and R[5]['count'] == {'n': 1, 'per': 'day'}, [R[0], R[5]])
    check('A 전월 실적 300000 · 모르는 한도는 확인 필요로', all(r['min'] == 300000 for r in R) and p.evaluate("SS_AI_TEST.cardRules(document.getElementById('cpText').value).benefits[6].check.includes('한도')"))
    p.screenshot(path='/tmp/ss-shots/card-life-rules.png', full_page=False)
    p.click('[data-savecard]'); p.wait_for_timeout(900)
    card = [x for x in db(p)[LEDGER]['data']['pays'] if x['name'] == '예시 Life 체크카드']
    bs = card[0]['benefits'] if card else []
    check('A 카드 저장 → 7개 혜택 저장 (조건 원문 보존 · 공통 유의사항 포함)', len(bs) == 7 and '알라딘, 영풍문고' in bs[1]['match'] and '무이자할부' in bs[1]['cond'] and '회당 최대 5천원' in bs[1]['cond'], [b['name'] for b in bs])
    b1 = bs[1]['id'] if bs else ''
    p.click(f'[data-benedit="{b1}"]') if p.locator(f'[data-benedit="{b1}"]').count() else None
    p.wait_for_timeout(300)
    if p.locator('#benF').count():
        check('A 혜택 수정 화면: 건당 한도 · 월 횟수 · 긴 키워드 그대로', p.input_value('[name=b_lim]') == 'peruse' and p.input_value('[name=b_cper]') == 'month' and p.input_value('[name=b_match]') == '교보문고, YES24, 알라딘, 영풍문고')
    p.evaluate("document.getElementById('drawer').close()"); p.wait_for_timeout(200)
    # 편집 창 보호 · 초안 복구 (기록하기)
    p.click('#view [data-open]') if p.locator('#view [data-open]').count() else p.click('.rec[data-open]')
    p.wait_for_selector('#sheet', state='visible'); p.fill('#sAmt', '12345'); p.fill('#sPlace', '초안 테스트 가게'); p.wait_for_timeout(1500)
    p.mouse.click(3, 3); p.wait_for_timeout(300)
    check('초안: 작성 중 배경 클릭 → 닫히지 않음', p.evaluate("document.getElementById('sheet').open") and '작성 중인 내용' in p.inner_text('#toast'))
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    check('초안: Esc → 닫기 확인 막대', p.evaluate("document.getElementById('sheet').open") and p.locator('#sheet .mgbar').count() == 1)
    p.click('#sheet [data-mgclose]'); p.wait_for_timeout(300)
    check('초안: "초안 남기고 닫기" → 닫힘 · localStorage에 초안', not p.evaluate("document.getElementById('sheet').open") and p.evaluate("!!localStorage.getItem('ss-draft:sheet:new')"))
    p.reload(); p.wait_for_timeout(1800)
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
    p.click('.rec[data-open]'); p.wait_for_selector('#sheet .mgdraft', timeout=4000)
    p.click('#sheet [data-mgrestore]'); p.wait_for_timeout(300)
    check('초안: 새로고침 뒤 다시 열면 복구', p.input_value('#sPlace') == '초안 테스트 가게' and p.input_value('#sAmt').replace(',', '') == '12345')
    p.evaluate("(()=>{const b=document.querySelector('#sCats button[data-sc]');b&&b.click()})()"); p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(800)
    check('초안: 저장하면 초안 삭제', not p.evaluate("localStorage.getItem('ss-draft:sheet:new')") and any(e['place'] == '초안 테스트 가게' for e in entries(p)))
    # 편집 창(카드 등록): 글자를 드래그하다 배경에서 손을 떼도 닫히지 않음 · 새로고침 뒤 복구
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#cardF')
    box = p.locator('[name=c_name]').bounding_box(); p.mouse.move(box['x'] + 5, box['y'] + 5); p.mouse.down(); p.mouse.move(4, 4); p.mouse.up(); p.wait_for_timeout(200)
    check('초안: 입력칸에서 드래그해 배경에서 놓아도 닫히지 않음', p.evaluate("document.getElementById('drawer').open"))
    p.fill('[name=c_name]', '작성 중 카드'); p.wait_for_timeout(1600)
    p.reload(); p.wait_for_timeout(1800)
    if p.evaluate("!!(document.getElementById('dueDlg')||{}).open"): p.click('#dueDlg .shf [data-dueclose]')
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#drawer .mgdraft', timeout=4000); p.click('#drawer [data-mgrestore]'); p.wait_for_timeout(200)
    check('초안: 카드 등록 창도 새로고침 뒤 복구', p.input_value('[name=c_name]') == '작성 중 카드')
    p.click('#dClose'); p.wait_for_timeout(200)
    check('초안: 작성 중 ✕ → 닫기 확인', p.locator('#drawer .mgbar').count() == 1)
    p.click('#drawer [data-mgstay]'); p.wait_for_timeout(150)
    check('초안: 계속 작성 → 창 유지', p.evaluate("document.getElementById('drawer').open") and p.locator('#drawer .mgbar').count() == 0)
    p.click('#dClose'); p.click('#drawer [data-mgclose]'); p.wait_for_timeout(200)
    go(p, 'setup')
    # 카테고리 생성 (규칙)
    go(p, 'setup'); p.fill('#cgText', '자취하는 직장인이고 고양이 키워요. 차량도 있어요.'); p.click('[data-cgrun]'); p.wait_for_selector('#cgPrev', timeout=5000)
    pv = p.inner_text('#cgPrev'); p.locator('[data-scard=catai]').screenshot(path='/tmp/ss-shots/ai-catgen.png')
    check('A 카테고리 생성: 생활 패턴 반영(반려동물·주유비·월세)', all(x in pv or x in p.evaluate("[...document.querySelectorAll('#cgPrev input')].map(i=>i.value).join(',')") for x in ['반려동물', '주유비', '월세']))
    p.click('[data-cgapply]'); p.wait_for_timeout(800)
    cats = db(p)[LEDGER]['data']['cats']
    check('A 카테고리 한 번에 적용 → 저장', any(c['name'] == '반려동물' for c in cats['var']) and any(c['name'] == '월세' and not c.get('off') for c in cats['fix']))
    check('A 적용 뒤 설정 표에도 반영', '반려동물' in p.evaluate("[...document.querySelectorAll('[data-sx=var] input')].map(i=>i.value).join(',')"))
    check('A 카테고리 카드에 저장 안 된 변경 표시 없음', not p.evaluate("document.querySelector('[data-scard=catai]').classList.contains('is-dirty')"))
    # 기록 수단 자동 생성 (규칙)
    p.evaluate("document.querySelector('[data-scard=pm] .aipaste').open=true")
    p.fill('#pgText', '신한 딥드림 신용카드(결제일 14일), 카카오뱅크 생활비 통장, 토스페이, 예시 은행 A')
    p.click('[data-pgrun]'); p.wait_for_selector('#pgPrev', timeout=5000)
    pg = p.evaluate("[...document.querySelectorAll('#pgPrev [data-pgi]')].map(r=>({on:r.querySelector('[name=on]').checked,name:r.querySelector('[name=name]').value,kind:r.querySelector('[name=kind]').value,bd:(r.querySelector('[name=billDay]')||{}).value||'',dup:r.classList.contains('dupr')}))")
    check('A 기록 수단: 카드·계좌·페이로 분류', [x['kind'] for x in pg] == ['credit', 'bank', 'pay', 'bank'], pg)
    check('A 기록 수단: 결제일 14일 읽음', pg and pg[0]['bd'] == '14', pg[:1])
    check('A 기록 수단: 이미 있는 이름은 중복 표시 · 체크 해제', pg and pg[3]['dup'] and not pg[3]['on'] and all(x['on'] for x in pg[:3]), pg)
    p.locator('[data-scard=pm]').screenshot(path='/tmp/ss-shots/ai-paygen.png')
    p.click('[data-pgapply]'); p.wait_for_timeout(800)
    L = db(p)[LEDGER]['data']; pays = {x['name']: x for x in L['pays']}
    check('A 기록 수단: 체크한 3개 추가 (카드사·결제일·종류)', pays.get('신한 딥드림', {}).get('billDay') == 14 and pays['신한 딥드림']['ctype'] == 'credit' and pays['신한 딥드림']['issuer'] == '신한카드' and pays.get('토스페이', {}).get('kind') == 'pay' and pays.get('카카오뱅크 생활비 통장', {}).get('kind') == 'bank', list(pays)[-4:])
    check('A 기록 수단: 계좌 은행·용도 저장', (L.get('acctInfo') or {}).get(pays.get('카카오뱅크 생활비 통장', {}).get('id'), {}).get('inst') == '카카오뱅크')
    check('A 기록 수단: 중복은 새로 만들지 않음', sum(1 for x in L['pays'] if x['name'] == '예시 은행 A') == 1)
    # 기록 수단: 한 수단을 길게 설명해도 하나로 (규칙)
    for txt, nm, bank, use, memo in [(PGC1, '카뱅 청년미래적금', '카카오뱅크', 'installment', '매월 12일 자동이체 · 월 50만원 입금 · 저축용'), (PGC2, '카카오 세이프박스', '카카오뱅크', 'deposit', '매월 12일 수동이체 · 월 30만원 저축 · 비상금(급여지연·긴급상황·상해 및 사고 대비)')]:
        p.evaluate("document.querySelector('[data-scard=pm] .aipaste').open=true"); p.fill('#pgText', txt); p.click('[data-pgrun]'); p.wait_for_selector('#pgPrev', timeout=5000)
        rows = p.evaluate("[...document.querySelectorAll('#pgPrev [data-pgi]')].map(r=>({name:r.querySelector('[name=name]').value,kind:r.querySelector('[name=kind]').value,bank:(r.querySelector('[name=bank]')||{}).value,use:(r.querySelector('[name=use]')||{}).value,memo:r.querySelector('[name=memo]').value}))")
        check(f'A 기록 수단 1개로: {nm}', len(rows) == 1 and rows[0]['name'] == nm and rows[0]['kind'] == 'bank', rows)
        check(f'A {nm}: 은행·용도(월급통장 아님)·메모', rows and rows[0]['bank'] == bank and rows[0]['use'] == use and rows[0]['memo'] == memo, rows)
        p.click('[data-pgapply]'); p.wait_for_timeout(800)
    L = db(p)[LEDGER]['data']; pays = {x['name']: x for x in L['pays']}; sb = pays.get('카카오 세이프박스', {})
    check('A 세이프박스: 계좌 정보(기관·용도·메모) 저장, 조각 수단 없음', L['acctInfo'].get(sb.get('id'), {}).get('inst') == '카카오뱅크' and L['acctInfo'][sb['id']]['type'] == 'deposit' and '상해 및 사고 대비' in L['acctInfo'][sb['id']]['memo'] and not any(x['name'] in ('긴급상황', '상해 및 사고') for x in L['pays']))
    p.screenshot(path='/tmp/ss-shots/pg-single.png')
    # 회사 복지 안내글 (규칙)
    go(p, 'welfare'); p.click('#view [data-wfgen]'); p.wait_for_selector('#wgText')
    p.fill('#wgText', f'복지포인트 연 120만 원 {today.month}월 {min(today.day+2,28) if today.day<=26 else today.day}일 마감, 체력단련비 월 10만 원 영수증 청구 매월 말일 마감, 도서구입비 분기 15만 원')
    p.click('[data-wgrun]'); p.wait_for_selector('#wgPrev', timeout=5000)
    wg = p.evaluate("[...document.querySelectorAll('#wgPrev [data-wgi]')].map(r=>({name:r.querySelector('[name=name]').value,limit:r.querySelector('[name=limit]').value,per:r.querySelector('[name=per]').value,dday:(r.querySelector('[name=dday]')||{}).value,dl:(r.querySelector('[name=dl]')||{}).value,cond:r.querySelector('[name=cond]').value}))")
    check('A 복지: 3개 항목·한도·주기', [(x['name'], x['limit'], x['per']) for x in wg] == [('복지포인트', '1,200,000', 'yearly'), ('체력단련비', '100,000', 'monthly'), ('도서구입비', '150,000', 'quarterly')], wg)
    check('A 복지: 마감일(연간 날짜 · 매월 말일)과 청구 방식', wg and wg[0]['dl'] and wg[1]['dday'] == '31' and '영수증' in wg[1]['cond'], wg)
    p.screenshot(path='/tmp/ss-shots/ai-welfare-gen.png')
    p.click('#wgSave'); p.wait_for_timeout(800)
    W = {w['name']: w for w in db(p)[LEDGER]['data']['welfare']}
    check('A 복지: 한 번에 등록 (분기는 연 한도 ×4)', W.get('도서구입비', {}).get('limit') == 600000 and W.get('체력단련비', {}).get('deadlineDay') == 31 and W.get('복지포인트', {}).get('deadline'), W.get('도서구입비'))
    check('A 복지: 복지 탭 카드에 연간 마감 D-Day', 'D-' in p.inner_text('#view') or 'D-DAY' in p.inner_text('#view'))
    p.reload(); p.wait_for_timeout(1800)
    check('A 복지 마감 임박 → 접속 팝업에 함께 나옴', p.evaluate("!!(document.getElementById('dueDlg')||{}).open") and '복지포인트' in p.inner_text('#dueDlg'), p.evaluate("(document.getElementById('dueDlg')||{}).innerText||''")[:200])
    p.click('#dueDlg [data-wfduedone]'); p.wait_for_timeout(600)
    check('A 팝업에서 복지 사용 완료 → 목록에서 빠짐', '복지포인트' not in p.inner_text('#dueDlgB'))
    p.click('#dueDlg .shf [data-dueclose]'); p.wait_for_timeout(200)
    go(p, 'setup')
    # 건의사항 (서버 없음 → 실패 안내 · 초안 유지)
    p.fill('#fbF [name=title]', '테스트 제목'); p.fill('#fbF [name=message]', '카테고리 화면이 좋아요. 더 많은 아이콘이 있으면 좋겠어요.')
    p.click('[data-fbsend]'); p.wait_for_timeout(800)
    check('A 건의사항: 보내지 못하면 안내하고 초안은 남김', '보내지 못했어요' in p.inner_text('#fbMsg') and '테스트 제목' in (p.evaluate("localStorage.getItem('ss-fb-draft')") or ''))
    check('A 콘솔 오류 없음', not errs, ' | '.join(errs[:3]))
    ctx.close()

    # ---------- B) AI 응답(가짜) ----------
    sent = {'assist': [], 'fb': []}
    def api(r):
        u = r.request.url
        if r.request.method == 'GET':
            return r.fulfill(status=200, content_type='application/json', body=json.dumps({'ready': True, 'provider': 'gemini', 'model': 'gemini-2.5-flash'}))
        body = json.loads(r.request.post_data or '{}')
        if u.endswith('/api/feedback'):
            sent['fb'].append(body)
            return r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'stored': True, 'emailed': True}))
        sent['assist'].append(body)
        pr = body.get('prompt', '')
        if body.get('images'):
            res = {'items': [{'date': today.isoformat(), 'place': '동네 카페', 'amount': 5600, 'category': '카페 / 간식', 'type': 'var'},
                             {'date': today.isoformat(), 'place': '중복 가게', 'amount': 7777, 'category': '식비', 'type': 'var'},
                             {'date': today.isoformat(), 'place': '취소 건', 'amount': 9000, 'category': '식비', 'cancelled': True},
                             {'date': today.isoformat(), 'place': '영상 구독', 'amount': 13500, 'category': '정기구독', 'type': 'fix'}], 'note': ''}
        elif '혜택 안내글' in pr and 'Life' in pr:
            common = {'kind': 'percent', 'rate': 10, 'amount': None, 'minSpend': 300000, 'tiers': '', 'cap': {'amount': 5000, 'per': 'once'}, 'countLimit': {'n': 1, 'per': 'month'}, 'excluded': '', 'unknown': []}
            res = {'card': {'name': '예시 Life 체크카드', 'issuer': '', 'type': 'check', 'summary': '생활 영역 10% 할인'}, 'commonConditions': '전월 실적 30만원 이상, 통합 월 할인한도 1만원. 상품권·선불카드 충전 제외',
                   'benefits': [dict(common, name='커피 전문점 할인', category='커피 전문점', channel='all', merchants=['스타벅스', '투썸플레이스', '이디야커피'], conditions='영역별 월 1회, 회당 최대 5천원'),
                                dict(common, name='도서 할인', category='도서', channel='all', merchants=['교보문고', 'YES24', '알라딘', '영풍문고'], conditions='영역별 월 1회, 회당 최대 5천원'),
                                dict(common, name='통신비 할인', category='통신', channel='autopay', merchants=['SKT', 'KT', 'LG U+'], conditions='통신요금 자동이체 시'),
                                dict(common, name='배달앱 할인', category='배달', channel='app', merchants=['배달의민족'], conditions='앱 결제 시'),
                                dict(common, name='스포츠센터 할인', category='스포츠', channel='all', merchants=[], conditions='헬스·필라테스·요가 업종', unknown=['상세 조건']),
                                {'name': '대중교통 캐시백', 'category': '대중교통', 'kind': 'rate', 'rate': 5, 'minSpend': 300000, 'cap': {'amount': 3000, 'per': 'month'}, 'countLimit': {'n': 1, 'per': 'day'}, 'channel': 'all', 'merchants': [], 'conditions': '일 1회, 월 최대 3천원'},
                                {'name': '편의점 할인', 'category': '편의점', 'kind': 'fixed', 'amount': 1000, 'minSpend': 300000, 'cap': None, 'countLimit': {'n': 1, 'per': 'day'}, 'channel': 'all', 'merchants': ['GS25', 'CU'], 'conditions': '일 1회, 월 5회', 'unknown': ['한도']}]}
        elif '혜택 안내글' in pr:
            res = {'card': {'name': 'AI 예시 카드', 'issuer': '예시 카드사', 'type': 'credit', 'summary': '생활 할인'}, 'benefits': [{'name': '편의점 할인', 'category': '편의점', 'kind': 'percent', 'rate': 5, 'minSpend': 400000, 'cap': {'amount': 10000, 'per': 'month'}, 'countLimit': None, 'channel': 'all', 'merchants': ['GS25', 'CU'], 'conditions': '전월 40만원'}]}
        elif '고지서' in pr:
            res = {'items': [{'name': '자동차세', 'dueDate': (today + datetime.timedelta(days=2)).isoformat(), 'monthlyDay': None, 'repeat': 'once', 'amount': 130000, 'category': '', 'memo': ''}]}
        elif '기록 수단' in pr and '세이프' in pr.split('입력:')[-1]:
            res = {'items': [{'name': '카카오 세이프 박스 비상금 모으는 용도', 'kind': 'bank', 'bank': '카카오', 'use': 'salary', 'memo': '12일 수동이체, 월 30만원'}, {'name': '긴급상황', 'kind': 'other'}, {'name': '상해 및 사고 등 위한거', 'kind': 'other'}]}
        elif '기록 수단' in pr:
            res = {'items': [{'name': '현대 M', 'kind': 'credit', 'issuer': '현대카드', 'billDay': 25, 'bank': '', 'use': '', 'payAccount': '국민 월급통장', 'memo': '주 사용'}, {'name': '국민 월급통장', 'kind': 'bank', 'issuer': '', 'billDay': None, 'bank': 'KB국민', 'use': 'salary', 'payAccount': '', 'memo': '월급'}, {'name': '네이버페이', 'kind': 'pay'}]}
        elif '회사 복지 안내글' in pr:
            res = {'items': [{'name': '명절 상품권', 'group': '명절', 'limit': 300000, 'period': 'yearly', 'kind': 'grant', 'claimMethod': '', 'receiptClaim': False, 'deadline': {}, 'condition': '설·추석'}, {'name': '자기계발비', 'limit': 50000, 'period': 'monthly', 'kind': 'claim', 'claimMethod': '영수증 청구', 'receiptClaim': True, 'deadline': {'day': 25}, 'condition': ''}]}
        elif '카테고리를 사용자에게 맞게' in pr:
            res = {'var': [{'name': '식비', 'icon': '🍚'}, {'name': '반려묘', 'icon': '🐱'}, {'name': '기타', 'icon': ''}], 'fix': [{'name': '월세', 'icon': '🏠'}, {'name': '기타', 'icon': ''}], 'in': [{'name': '월급', 'icon': ''}, {'name': '기타', 'icon': ''}]}
        else:
            return r.fulfill(status=503, content_type='application/json', body='{"error":"unavailable"}')
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'result': res}))
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx, api); errs = []
    p = login_page(ctx, errs)
    # 중복 표시를 보려고 같은 날짜·금액 내역 하나
    p.evaluate("location.hash='#expense'"); p.wait_for_timeout(400)
    p.click('#view [data-open]'); p.wait_for_selector('#sheet', state='visible'); p.fill('#sAmt', '7777')
    p.evaluate("(()=>{const b=document.querySelector('#sCats button');b&&b.click()})()"); p.evaluate("document.getElementById('sForm').requestSubmit()"); p.wait_for_timeout(700)
    p.click('#view [data-open]'); p.wait_for_selector('#sheet', state='visible')
    check('B 기록하기 창에 캡처 불러오기 버튼', p.is_visible('#sheet [data-scan]'))
    p.click('#sheet [data-scan]'); p.wait_for_selector('#scanBox')
    check('B 캡처 창을 열면 기록하기 창은 닫힘', not p.evaluate("document.getElementById('sheet').open"))
    p.set_input_files('#scanFile', files=[{'name': 'cap.png', 'mimeType': 'image/png', 'buffer': PNG}]); p.wait_for_selector('.thumbs img')
    p.click('[data-scanrun]'); p.wait_for_selector('#scanTb', timeout=6000)
    img = (sent['assist'][-1].get('images') or [{}])[0]
    check('B 이미지는 base64로 서버 함수에만 전달', img.get('type', '').startswith('image/') and len(img.get('data', '')) > 20)
    rows = p.evaluate("[...document.querySelectorAll('#scanTb .scanit')].map(r=>({on:r.querySelector('[name=on]').checked,place:r.querySelector('[name=place]').value,cat:r.querySelector('[name=cat]').selectedOptions[0].textContent}))")
    check('B 미리보기: 취소 건은 빼고 3건', len(rows) == 3, rows)
    check('B 미리보기: 이미 있는 내역은 선택 해제', [r['on'] for r in rows] == [True, False, True], rows)
    check('B 미리보기: AI 추천 카테고리를 내 카테고리에 맞춤', rows and rows[0]['cat'] == '카페 / 간식' and rows[2]['cat'] == '정기구독', rows)
    p.screenshot(path='/tmp/ss-shots/ai-scan-preview.png')
    p.fill('#scanTb .scanit:nth-child(1) [name=amount]', '5,900'); p.dispatch_event('#scanTb .scanit:nth-child(1) [name=amount]', 'change')
    p.click('#scanSave'); p.wait_for_timeout(1000)
    ent = entries(p)
    check('B 고른 2건만 일괄 등록 (수정한 금액 반영)', len(ent) == 3 and sorted(e['amount'] for e in ent) == [5900, 7777, 13500], [e['amount'] for e in ent])
    check('B 고정비는 고정지출로 등록', any(e['amount'] == 13500 and e['type'] == 'fix' for e in ent))
    # 한 줄 등록 (AI)
    p.fill('#dueQ', '[고지서] 자동차세 납부 안내 130,000원'); p.click('[data-dueai]'); p.wait_for_selector('#duePrev .dqf')
    check('B AI 한 줄 등록: AI 결과 미리보기 (규칙 안내 없음)', p.input_value('#duePrev [name=name]') == '자동차세' and '기본 규칙' not in p.inner_text('#duePrev'))
    p.click('[data-dueqok]'); p.wait_for_timeout(600)
    p.reload(); p.wait_for_timeout(1800)
    check('B D-2 마감 → 접속 팝업', p.evaluate("!!(document.getElementById('dueDlg')||{}).open") and 'D-2' in p.inner_text('#dueDlg'))
    p.click('#dueDlg [data-duesnooze]'); p.wait_for_timeout(300)
    p.reload(); p.wait_for_timeout(1500)
    check('B 오늘은 그만 보기 → 다시 안 뜸', not p.evaluate("!!(document.getElementById('dueDlg')||{}).open"))
    # 혜택 추가 화면 붙여넣기 → 폼 채우기
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#cpText', state='attached')
    p.evaluate("document.querySelector('.aipaste').open=true"); p.fill('#cpText', '편의점 5% 할인, 전월 40만원, 월 1만원 한도'); p.click('[data-cprun]'); p.wait_for_selector('.cpres')
    check('B AI 혜택 읽기 → 카드 칸 채움', p.input_value('[name=c_name]') == 'AI 예시 카드' and p.input_value('[name=c_ctype]') == 'credit')
    p.click('[data-savecard]'); p.wait_for_timeout(800)
    card = [x for x in db(p)[LEDGER]['data']['pays'] if x['name'] == 'AI 예시 카드']
    check('B 카드 저장 + 혜택 1개 함께', card and len(card[0]['benefits']) == 1 and card[0]['benefits'][0]['cap'] == 10000 and '편의점' in card[0]['benefits'][0]['cond'])
    p.click('[data-benadd]'); p.wait_for_selector('#benF')
    p.evaluate("document.querySelector('.aipaste').open=true"); p.fill('#cpText', '편의점 5% 할인'); p.click('[data-cprun]'); p.wait_for_timeout(800)
    check('B 혜택 추가 화면: 혜택 하나면 폼 자동 채움', p.input_value('[name=b_name]') == '편의점 할인' and p.input_value('[name=b_rate]') == '5' and p.input_value('[name=b_min]') == '400,000')
    close_drawer(p)
    # 카테고리 (AI) - 사용법 페이지에서
    go(p, 'guide'); p.fill('#cgText', '식비, 반려묘, 월세, 월급'); p.click('[data-cgrun]'); p.wait_for_selector('#cgPrev')
    check('B 사용법 페이지에서도 AI 카테고리 생성', '반려묘' in p.evaluate("[...document.querySelectorAll('#cgPrev input')].map(i=>i.value).join(',')"))
    p.click('input[name=cgHow][value=add]'); p.click('[data-cgapply]'); p.wait_for_timeout(800)
    cats = db(p)[LEDGER]['data']['cats']
    check('B "더하기"는 기존 카테고리를 유지하고 새 이름만 추가', any(c['name'] == '반려묘' for c in cats['var']) and any(c['name'] == '외식' and not c.get('off') for c in cats['var']))
    # 기록 수단: AI가 설명 조각을 따로 만들거나 월급 통장으로 잡아도 바로잡기
    go(p, 'setup'); p.evaluate("document.querySelector('[data-scard=pm] .aipaste').open=true"); p.fill('#pgText', PGC2); p.click('[data-pgrun]'); p.wait_for_selector('#pgPrev', timeout=5000)
    rows = p.evaluate("[...document.querySelectorAll('#pgPrev [data-pgi]')].map(r=>({name:r.querySelector('[name=name]').value,use:(r.querySelector('[name=use]')||{}).value,memo:r.querySelector('[name=memo]').value}))")
    check('B AI가 쪼갠 "긴급상황"·"상해 및 사고" 조각은 메모로 합쳐 1개', len(rows) == 1 and '긴급상황' in rows[0]['memo'], rows)
    check('B "급여지연" 때문에 월급 통장으로 잡힌 용도 → 예금·비상금으로', rows and rows[0]['use'] == 'deposit', rows)
    p.click('[data-pgclear]'); p.wait_for_timeout(100)
    sentPG = [x for x in sent['assist'] if '기록 수단' in x.get('prompt', '')][-1]['prompt']
    check('B 기록 수단 프롬프트: 나누지 말 것 · salary 금지 규칙 포함', '절대 여러 항목으로 나누지 마' in sentPG and 'salary가 아니라 deposit' in sentPG)
    # 복합 혜택 안내글 (AI) — 혜택 추가 화면에서 하나 골라 채우기
    go(p, 'cards'); p.click('#view [data-card="new"]'); p.wait_for_selector('#cpText', state='attached'); p.evaluate("document.querySelector('.aipaste').open=true")
    p.fill('#cpText', LIFE); p.click('[data-cprun]'); p.wait_for_selector('.cpres', timeout=6000)
    sentP = sent['assist'][-1]
    check('B 카드 혜택 읽기는 긴 답을 받을 수 있는 기본 등급으로', sentP.get('tier') == 'default' and '업종마다' in sentP.get('prompt', ''))
    check('B AI 7개 혜택 미리보기', p.evaluate("document.querySelectorAll('.cpres .benrow').length") == 7)
    p.click('[data-savecard]'); p.wait_for_timeout(900)
    card = [x for x in db(p)[LEDGER]['data']['pays'] if x['name'] == '예시 Life 체크카드']
    bs = {b['name']: b for b in (card[0]['benefits'] if card else [])}
    check('B 통신: 자동이체 · 건당 한도 · 월 1회 · 키워드 3개', bs.get('통신비 할인', {}).get('channel') == 'autopay' and bs['통신비 할인']['capPer'] == 'once' and bs['통신비 할인']['count'] == {'n': 1, 'per': 'month'} and bs['통신비 할인']['match'] == 'SKT, KT, LG U+', bs.get('통신비 할인'))
    check('B 도서: 가맹점 키워드 잘림 없음 · 공통 조건 포함', bs.get('도서 할인', {}).get('match') == '교보문고, YES24, 알라딘, 영풍문고' and '상품권' in bs['도서 할인']['cond'])
    check('B 편의점: 모르는 한도는 확인 필요', '한도' in bs.get('편의점 할인', {}).get('check', []) and bs['편의점 할인']['cap'] is None)
    check('B 스포츠: 모르는 조건은 확인 필요', '상세 조건' in bs.get('스포츠센터 할인', {}).get('check', []))
    p.click('[data-benadd]'); p.wait_for_selector('#benF'); p.evaluate("document.querySelector('.aipaste').open=true"); p.fill('#cpText', LIFE); p.click('[data-cprun]'); p.wait_for_selector('[data-cpfill]', timeout=6000)
    p.click('[data-cpfill="5"]'); p.wait_for_timeout(200)
    check('B 혜택 하나 골라 채우기: 캐시백 · 5% · 월 한도 3천원 · 일 1회', p.input_value('[name=b_kind]') == 'rate' and p.input_value('[name=b_rate]') == '5' and p.input_value('[name=b_lim]') == 'monthly' and p.input_value('[name=b_cap]') == '3,000' and p.input_value('[name=b_cn]') == '1' and p.input_value('[name=b_cper]') == 'day')
    p.click('[data-cpfill="2"]'); p.wait_for_timeout(200)
    check('B 통신 채우기: 결제 구분 자동이체 · 건당 한도', p.input_value('[name=b_channel]') == 'autopay' and p.input_value('[name=b_lim]') == 'peruse' and p.input_value('[name=b_match]') == 'SKT, KT, LG U+')
    p.screenshot(path='/tmp/ss-shots/card-life-fill.png')
    p.click('#dClose'); p.wait_for_timeout(150)
    if p.locator('#drawer .mgbar').count(): p.click('#drawer [data-mgclose]')
    p.wait_for_timeout(150)
    # AI 연결 상태 (설정)
    go(p, 'setup'); p.wait_for_timeout(400)
    check('B 설정에 AI 연결 상태 (Gemini)', 'AI 연결됨 · Google Gemini' in p.inner_text('[data-scard=ai]'), p.inner_text('[data-scard=ai]')[-160:])
    # 기록 수단 (AI) — 사용법 페이지에서
    go(p, 'guide'); p.evaluate("[...document.querySelectorAll('.aipaste')].forEach(d=>d.open=true)")
    p.fill('#pgText', '현대 M 카드(국민 월급통장에서 25일 출금), 국민 월급통장, 네이버페이'); p.click('[data-pgrun]'); p.wait_for_selector('#pgPrev')
    p.click('[data-pgapply]'); p.wait_for_timeout(800)
    L = db(p)[LEDGER]['data']; pays = {x['name']: x for x in L['pays']}
    check('B AI 기록 수단: 카드 결제 계좌까지 연결', pays.get('현대 M', {}).get('acct') == pays.get('국민 월급통장', {}).get('id') and pays['현대 M']['billDay'] == 25 and L['acctInfo'][pays['국민 월급통장']['id']]['type'] == 'salary')
    check('B AI 기록 수단: 새 카드가 기록하기 변동지출 목록에', p.evaluate("(()=>{const id=Object.values(JSON.parse(localStorage.getItem('mock-db'))).find(r=>r.path.endsWith('/ledger')).data.pays.find(x=>x.name==='현대 M').id;return payChoices('var',false).some(p=>p.id===id)||payChoices('var',true).some(p=>p.id===id)})()"))
    # 복지 (AI) — 복지 추가 화면에서 연결
    go(p, 'welfare'); p.click('#view [data-wf="new"]'); p.wait_for_selector('#wfF'); p.click('#drawer [data-wfgen]'); p.wait_for_selector('#wgText')
    p.fill('#wgText', '명절 상품권 연 30만원 지급, 자기계발비 월 5만원 영수증 청구 매월 25일 마감'); p.click('[data-wgrun]'); p.wait_for_selector('#wgPrev')
    check('B AI 복지 미리보기 (기본 규칙 표시 없음)', p.evaluate("document.querySelectorAll('#wgPrev [data-wgi]').length") == 2 and '기본 규칙' not in p.inner_text('#wgPrev'))
    p.click('#wgSave'); p.wait_for_timeout(800)
    W = {w['name']: w for w in db(p)[LEDGER]['data']['welfare']}
    check('B AI 복지 등록: 지급형 · 매월 25일 청구 마감 · 후청구', W.get('명절 상품권', {}).get('kind') == 'grant' and W.get('자기계발비', {}).get('deadlineDay') == 25 and W['자기계발비'].get('post') is True, W.get('자기계발비'))
    # 건의사항 성공
    go(p, 'guide')
    p.fill('#fbF [name=message]', '납부 알림 기능 고마워요. 반복 주기를 더 고를 수 있으면 좋겠어요.'); p.fill('#fbF [name=contact]', 'tester@example.com')
    p.click('[data-fbsend]'); p.wait_for_timeout(800)
    p.locator('#fbF').screenshot(path='/tmp/ss-shots/ai-feedback.png')
    check('B 건의사항 보내기 → 고맙다는 안내, 초안 비움', '고마워요' in p.inner_text('#fbMsg') and not p.evaluate("localStorage.getItem('ss-fb-draft')") and p.input_value('#fbF [name=message]') == '')
    check('B 건의사항 요청에 유형·내용·연락처', sent['fb'] and sent['fb'][-1]['kind'] == 'bug' and '반복 주기' in sent['fb'][-1]['message'] and sent['fb'][-1]['contact'] == 'tester@example.com', sent['fb'][-1:] )
    check('B 콘솔 오류 없음', not errs, ' | '.join(errs[:3]))
    ctx.close()

    # ---------- C) 체험 화면 ----------
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR'); setup(ctx); errs = []; calls = []
    p = autoreveal(ctx.new_page()); p.on('pageerror', lambda e: errs.append(str(e))); p.on('request', lambda r: calls.append(r.url) if '/api/' in r.url or 'supabase' in r.url else None)
    p.goto(BASE + '/demo.html'); p.wait_for_timeout(1800)
    check('C 체험: 납부 팝업은 띄우지 않음', not p.evaluate("!!(document.getElementById('dueDlg')||{}).open"))
    go(p, 'expense')
    p.locator('#view section:has(#dueQ)').screenshot(path='/tmp/ss-shots/ai-dues-mobile.png')
    check('C 체험: 예시 납부 항목이 보임', '가스비' in p.inner_text('#view') and '납부 마감 챙기기' in p.inner_text('#view'))
    p.click('#view [data-scan]'); p.wait_for_selector('#scanBox')
    p.set_input_files('#scanFile', files=[{'name': 'cap.png', 'mimeType': 'image/png', 'buffer': PNG}]); p.wait_for_selector('.thumbs img')
    p.click('[data-scanrun]'); p.wait_for_selector('#scanTb', timeout=5000)
    p.screenshot(path='/tmp/ss-shots/ai-scan-mobile.png', full_page=False)
    check('C 체험: 캡처 스캔은 예시 결과로 흐름을 보여 줌', '예시 결과' in p.inner_text('#scanBox'))
    p.click('[data-scanclose]')
    go(p, 'welfare'); p.click('#view [data-wfgen]'); p.wait_for_selector('#wgText')
    p.fill('#wgText', '복지포인트 연 120만 원 12월 15일 마감'); p.click('[data-wgrun]'); p.wait_for_selector('#wgPrev', timeout=5000)
    check('C 체험: 복지 안내글 예시 미리보기 동작', p.evaluate("document.querySelectorAll('#wgPrev [data-wgi]').length") == 1)
    p.click('#wgSave'); p.wait_for_timeout(300)
    check('C 체험: 예시 중에는 저장하지 않는다고 안내', '예시를 보는 중' in p.inner_text('#toast'))
    close_drawer(p); go(p, 'setup')
    p.evaluate("document.querySelector('[data-scard=pm] .aipaste').open=true"); p.fill('#pgText', '토스페이, 신한 체크카드'); p.click('[data-pgrun]'); p.wait_for_selector('#pgPrev', timeout=5000)
    check('C 체험: 기록 수단 예시 미리보기 동작', p.evaluate("document.querySelectorAll('#pgPrev [data-pgi]').length") == 2)
    check('C 체험: 건의사항은 로그인 안내 · 버튼 비활성', '로그인한 뒤' in p.inner_text('[data-scard=fb]') and p.evaluate("document.querySelector('[data-fbsend]').disabled"))
    check('C 체험: 서버 호출 없음', not calls, calls[:2])
    check('C 체험: 콘솔 오류 없음', not errs, ' | '.join(errs[:3]))
    ctx.close()
    br.close()

bad = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} 통과')
sys.exit(1 if bad else 0)
