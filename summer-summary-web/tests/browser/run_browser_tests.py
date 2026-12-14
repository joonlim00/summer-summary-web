"""브라우저 검증 (가짜 Supabase 사용, 외부 네트워크 없음)
  SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
  python3 -m http.server 8765 -d public &
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 tests/browser/run_browser_tests.py
개인 용어 목록(.private-terms.txt, 저장소 밖)이 있으면 화면 글자에서도 찾아본다."""
import json, os, re, sys, pathlib
sys_path_hack = __import__('sys').path.insert(0, __import__('os').path.dirname(__file__))
from setgrp import autoreveal, open_group_for
from playwright.sync_api import sync_playwright

BASE = os.environ.get('SS_BASE', 'http://localhost:8765')
HERE = pathlib.Path(__file__).parent
MOCK = (HERE / 'mock-supabase.js').read_text(encoding='utf-8')
OUT = pathlib.Path(os.environ.get('SS_SHOTS', '/tmp/ss-shots')); OUT.mkdir(exist_ok=True)
UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
SESSION = json.dumps({'access_token': 't', 'user': {'id': UID, 'email': 'tester@example.com'}})
terms = []
for p in [HERE.parent.parent / '.private-terms.txt', HERE.parent.parent.parent / '.private-terms.txt']:
    if p.exists():
        terms = [l.strip() for l in p.read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')]
        break
results = []
def check(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('ok   ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))

def setup(ctx):
    def route(r):
        u = r.request.url
        if 'supabase-js' in u:
            return r.fulfill(status=200, content_type='application/javascript', body=MOCK)
        if u.startswith(BASE + '/api/assistant') and r.request.method == 'GET':  # AI 키 없는 배포처럼
            return r.fulfill(status=200, content_type='application/json', body='{"ready":false,"provider":null,"model":null}')
        if u.startswith(BASE):
            return r.continue_()
        ct = 'text/css' if ('.css' in u or 'fonts.googleapis' in u) else 'application/octet-stream'
        return r.fulfill(status=200, content_type=ct, body='')
    ctx.route('**/*', route)

def new_page(ctx, errs):
    p = autoreveal(ctx.new_page())
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    return p

PAGES = ['home', 'income', 'expense', 'savings', 'welfare', 'cards', 'assistant', 'assets', 'guide', 'setup']
def scan_terms(page, label):
    txt = page.inner_text('body')
    bad = [t for t in terms if t in txt]
    check(f'{label}: 화면에 실제 이름 없음', not bad, f'{len(bad)}개')
    return txt

with sync_playwright() as pw:
    br = pw.chromium.launch()
    # 1) 로그인 안 하면 로그인 화면으로
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR'); setup(ctx); errs = []
    p = new_page(ctx, errs)
    p.goto(BASE + '/index.html'); p.wait_for_url('**/login.html*', timeout=8000)
    check('로그인 안 하면 login.html로 이동', 'login.html' in p.url)
    p.screenshot(path=str(OUT / 'login.png'))
    check('기본 로그인 방식은 이메일+비밀번호', p.is_visible('#fPw') and not p.is_visible('#fEmail'))
    p.fill('#pwEmail', 'tester@example.com'); p.fill('#pw', 'wrong-pass'); p.click('#bPw'); p.wait_for_timeout(300)
    check('틀린 비밀번호 → 안내, 로그인 안 됨', '맞지 않아요' in p.inner_text('#msg') and 'login.html' in p.url)
    p.click('#tLink'); p.wait_for_timeout(100)
    check('이메일 링크·코드 방식으로 바꿀 수 있음', p.is_visible('#fEmail') and not p.is_visible('#fPw'))
    p.fill('#email', 'tester@example.com'); p.click('#bSend')
    p.wait_for_selector('#stepCode:not([hidden])')
    p.fill('#code', '123456'); p.click('#bVerify')
    p.wait_for_url('**/index.html', timeout=8000)
    p.wait_for_selector('#view', state='visible'); p.wait_for_timeout(1200)
    check('코드로 로그인 → 앱 열림', 'index.html' in p.url)
    check('로그인 후 본문 보임', p.evaluate("!document.documentElement.classList.contains('ss-wait')"))
    status = p.inner_text('#status') if p.is_visible('#status') else ''
    check('브라우저 전용 저장 안내가 없음 (계정 저장 모드)', '이 브라우저에만' not in status, status)
    p.screenshot(path=str(OUT / 'home-empty.png'), full_page=False)
    for pg in PAGES:
        p.evaluate(f"location.hash='#{pg}'"); p.wait_for_timeout(350)
        scan_terms(p, f'새 계정 #{pg}')
    # 기본 설정이 저장됐는지 (첫 실행 정리 작업이 설정 문서를 만든다)
    p.wait_for_timeout(800)
    db = p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
    ledger = db.get(f'{UID}|data/users/{UID}/ledger')
    check('설정 문서가 내 경로에 저장됨', ledger is not None)
    if ledger:
        names = [x['name'] for x in ledger['data'].get('pays', [])]
        check('기본 결제수단은 예시 이름', names[:2] == ['예시 은행 A', '예시 은행 B'], names)

    # 2) 내역 추가 (화면에서)
    p.evaluate("location.hash='#expense'"); p.wait_for_timeout(400)
    opened = p.evaluate("(()=>{const b=document.querySelector('button[data-open]');if(b){b.click();return true}return false})()")
    p.wait_for_selector('#sheet', state='visible', timeout=4000)
    p.fill('#sAmt', '12300')
    p.evaluate("(()=>{const b=document.querySelector('#sCats button');b&&b.click()})()")
    p.fill('#sPlace', '테스트 가게')
    p.evaluate("document.getElementById('sForm').requestSubmit()")
    p.wait_for_timeout(900)
    db = p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
    ent = [r for k, r in db.items() if '/ledger/entries/' in k and not r['deleted']]
    check('화면에서 추가한 내역이 서버에 저장됨', len(ent) == 1 and ent[0]['data']['amount'] == 12300, len(ent))
    # 새로고침해도 남아 있음
    p.reload(); p.wait_for_timeout(1500)
    p.evaluate("location.hash='#expense'"); p.wait_for_timeout(500)
    check('새로고침 뒤에도 내역이 보임', '테스트 가게' in p.inner_text('#view'))

    # 3) 두 번째 탭에 실시간 반영
    p2 = new_page(ctx, errs); p2.goto(BASE + '/index.html#expense'); p2.wait_for_timeout(1500)
    p.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();
        await db.doc(`data/users/${u}/ledger`).collection('entries').doc('rt1').set({id:'rt1',date:new Date().toISOString().slice(0,10),type:'var',cat:'v1',pay:'p1',place:'실시간 확인',amount:4500,ex:false,feel:'',tags:[],at:Date.now()})})()""")
    p2.wait_for_timeout(900)
    check('다른 탭에 새 내역이 실시간으로 보임', '실시간 확인' in p2.inner_text('#view'))

    # 4) 오래된 탭이 최신 설정을 덮어쓰지 못함
    p2.evaluate('window.MOCK_RT_OFF=true')
    p.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();const r=db.doc(`data/users/${u}/ledger`);
        const s=(await r.get()).data();s.pays.push({...s.pays[0],id:'pNew',name:'새 결제수단'});await r.set(s)})()""")
    p.wait_for_timeout(300)
    before = p.evaluate("JSON.parse(localStorage.getItem('mock-db'))")[f'{UID}|data/users/{UID}/ledger']
    p2.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();const r=db.doc(`data/users/${u}/ledger`);
        const s=(await r.get()).data();s.pays=s.pays.slice(0,1);window.__conf=0;addEventListener('ss-conflict',()=>window.__conf++);await r.set(s)})()""")
    p2.wait_for_timeout(500)
    after = p.evaluate("JSON.parse(localStorage.getItem('mock-db'))")[f'{UID}|data/users/{UID}/ledger']
    check('오래된 탭의 설정 저장은 거절됨', after['version'] == before['version'] and len(after['data']['pays']) == len(before['data']['pays']))
    check('거절 이벤트 발생', p2.evaluate('window.__conf') == 1)
    check('거절 안내가 보임', '최신 내용' in p2.inner_text('#toast'))
    got = p2.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();return (await db.doc(`data/users/${u}/ledger`).get()).data().pays.length})()""")
    check('오래된 탭이 서버의 최신 설정으로 돌아옴', got == len(before['data']['pays']), got)
    # 최신을 받은 뒤에는 정상 저장
    p2.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();const r=db.doc(`data/users/${u}/ledger`);const s=(await r.get()).data();s.weekStart=0;await r.set(s)})()""")
    p2.wait_for_timeout(300)
    v3 = p.evaluate("JSON.parse(localStorage.getItem('mock-db'))")[f'{UID}|data/users/{UID}/ledger']
    check('최신 내용을 받은 뒤에는 저장됨', v3['version'] == before['version'] + 1 and v3['data']['weekStart'] == 0)
    # 남의 경로 거절
    denied = p.evaluate("""(async()=>{const db=await claude.use('db');try{await db.doc('data/users/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/ledger').set({x:1});return false}catch(e){return e.code}})()""")
    check('다른 사용자 경로 저장은 앱에서도 막힘', denied == 'permission-denied', denied)
    # 네트워크 실패 → 화면 되돌림 + 오류
    p2.evaluate('window.MOCK_RT_OFF=false')
    code = p.evaluate("""(async()=>{window.MOCK.failNext=2;const db=await claude.use('db');const u=await (await claude.use('user')).id();
        try{await db.doc(`data/users/${u}/ledger`).collection('entries').doc('nf1').set({id:'nf1',amount:1});return 'saved'}catch(e){return e.code}})()""")
    check('저장 실패는 오류로 알려 줌 (조용히 성공 처리하지 않음)', code == 'unavailable', code)
    gone = p.evaluate("""(async()=>{const db=await claude.use('db');const u=await (await claude.use('user')).id();return (await db.doc(`data/users/${u}/ledger/entries/nf1`).get()).exists})()""")
    check('실패한 내역은 화면에 남지 않음', gone is False)
    p.evaluate('window.MOCK.failNext=0')

    # 4b) 설정: 검색 · 카드별 저장 · 시장 데이터 · 예산(전체 지출 목표만)
    LEDGER = f'{UID}|data/users/{UID}/ledger'
    getdb = lambda: p.evaluate("JSON.parse(localStorage.getItem('mock-db')||'{}')")
    p.evaluate("location.hash='#setup'"); p.wait_for_timeout(700)
    ncards = p.evaluate("document.querySelectorAll('#view [data-scard]').length")
    check('설정 카드마다 구분 키가 있음', ncards >= 10, ncards)
    check('예전 묶음 저장 버튼(설정 저장)이 없음', p.evaluate("!document.getElementById('sSave')"))
    for k in ['catsave', 'savsave', 'mksave', 'impsave', 'wssave', 'aisave', 'bsave', 'uisave', 'pmsave', 'pwsave']:
        if not p.evaluate(f"!!document.querySelector('[data-{k}]')"): check(f'저장 버튼 있음: {k}', False)
    p.fill('#setQ', '종가'); p.wait_for_timeout(150)
    vis = p.evaluate("[...document.querySelectorAll('#view [data-scard]')].filter(c=>!c.hidden).map(c=>c.dataset.scard)")
    check("검색 '종가' → 시장 데이터 카드는 보이고 예산 카드는 숨김", 'mkt' in vis and 'bud' not in vis and len(vis) < ncards, vis)
    p.fill('#setQ', '비밀번호'); p.wait_for_timeout(150)
    vis = p.evaluate("[...document.querySelectorAll('#view [data-scard]')].filter(c=>!c.hidden).map(c=>c.dataset.scard)")
    check("검색 '비밀번호' → 비밀번호 카드만", vis == ['pw'], vis)
    p.fill('#setQ', 'ㅋㅋ없는말'); p.wait_for_timeout(150)
    check('맞는 설정이 없으면 안내', '맞는 설정이 없어요' in p.inner_text('#setQn') and p.evaluate("[...document.querySelectorAll('#view [data-scard]')].every(c=>c.hidden)"))
    p.fill('#setQ', ''); p.wait_for_timeout(150)
    vis = p.evaluate("[...document.querySelectorAll('#view [data-scard]')].filter(c=>!c.hidden).map(c=>c.dataset.scard)")
    check('검색어를 지우면 고른 소분류(화면 · 메뉴)의 카드만 보임', vis == ['tabs', 'ui'], vis)
    # 카테고리 이름을 바꾼 채로(저장 안 함) 예산 카드를 저장해도 카테고리 입력이 남아 있어야 함
    p.evaluate("""(()=>{const i=document.querySelector('[data-sx="var"] tbody tr input:not([data-on]):not([type=checkbox]):nth-of-type(1)');const r=document.querySelector('[data-sx="var"] tbody tr');const ins=r.querySelectorAll('input:not([data-on])');ins[1].focus();ins[1].value='바뀐 카테고리';ins[1].dispatchEvent(new Event('input',{bubbles:true}));ins[1].dispatchEvent(new Event('change',{bubbles:true}))})()""")
    p.wait_for_timeout(100)
    check('카테고리 카드에 “저장 안 된 변경” 표시', p.evaluate("document.querySelector('[data-scard=cats]').classList.contains('is-dirty')"))
    rpc0 = p.evaluate('MOCK.rpcCalls')
    p.fill('#bTotal', '930,000'); p.evaluate("document.querySelector('[data-bsave]').click()"); p.wait_for_timeout(900)
    db = getdb(); mk = [k for k in db if k.endswith('/ledger/months/' + p.evaluate('new Date().toISOString().slice(0,7)'))]
    check('예산 카드 저장 → 이번 달 예산 문서에 전체 목표만 저장', mk and db[mk[0]]['data']['bud']['total'] == 930000 and not db[mk[0]]['data']['bud']['var'], [db[k]['data'].get('bud') for k in mk] or list(db)[:8])
    check('다른 카드(카테고리)의 저장 안 한 입력은 그대로 남음', p.evaluate("[...document.querySelectorAll('[data-sx=var] tbody tr')[0].querySelectorAll('input:not([data-on])')][1].value") == '바뀐 카테고리')
    check('카테고리 이름은 아직 서버에 저장되지 않음', db[LEDGER]['data']['cats']['var'][0]['name'] != '바뀐 카테고리')
    check('예산 카드 표시는 지워지고 카테고리 표시는 남음', p.evaluate("!document.querySelector('[data-scard=bud]').classList.contains('is-dirty')&&document.querySelector('[data-scard=cats]').classList.contains('is-dirty')"), p.evaluate("[...document.querySelectorAll('.is-dirty')].map(c=>c.dataset.scard).join(',')+' | '+document.getElementById('toast').innerText"))
    p.evaluate("document.querySelector('[data-catsave]').click()"); p.wait_for_timeout(700)
    db = getdb()
    check('카테고리 저장 버튼 → 카테고리만 저장', db[LEDGER]['data']['cats']['var'][0]['name'] == '바뀐 카테고리')
    check('카테고리 저장 안내 토스트', '카테고리를 저장했어요' in p.inner_text('#toast'))
    check('카테고리 카드 표시 지워짐', p.evaluate("!document.querySelector('[data-scard=cats]').classList.contains('is-dirty')"))
    # 시장 데이터: 바꾸기만 하면 저장 안 됨 → 저장 버튼
    v_before = getdb()[LEDGER]['version']
    p.evaluate("(()=>{const c=document.getElementById('mkSrc');c.click()})()"); p.wait_for_timeout(500)
    check('시장 데이터는 바꾸기만 해서는 저장되지 않음', getdb()[LEDGER]['version'] == v_before)
    want = p.evaluate("document.getElementById('mkSrc').checked")
    p.evaluate("document.querySelector('[data-mksave]').click()"); p.wait_for_timeout(600)
    check('시장 데이터 저장 버튼 → 저장', getdb()[LEDGER]['data']['mkt']['showSrc'] == want and '시장 데이터 설정을 저장했어요' in p.inner_text('#toast'))
    # 홈: 전체 지출 목표만으로 주간 예산이 보임
    p.evaluate("location.hash='#home'"); p.wait_for_timeout(800)
    home = p.inner_text('#view')
    check('전체 지출 목표만 넣어도 홈에 주간 예산이 보임', '이번 주 남은 예산' in home and '주간 예산' in home and '전체 지출 목표 기준' in home, home[:200])
    wk = p.evaluate("(()=>{const t=[...document.querySelectorAll('.wk .ks')].map(x=>x.textContent).join(' ');const m=t.match(/주간 예산 ([0-9,]+)원/);return m?+m[1].replace(/,/g,''):0})()")
    check('주간 예산 금액이 0보다 큼', wk > 0, wk)
    # 비밀번호 변경
    p.evaluate("location.hash='#setup'"); p.wait_for_timeout(600)
    p.fill('#pw1', 'abcd1234'); p.fill('#pw2', 'abcd9999'); p.evaluate("document.querySelector('[data-pwsave]').click()"); p.wait_for_timeout(200)
    check('비밀번호 확인이 다르면 안내', '달라요' in p.inner_text('#toast'))
    p.fill('#pw1', 'short'); p.fill('#pw2', 'short'); p.evaluate("document.querySelector('[data-pwsave]').click()"); p.wait_for_timeout(200)
    check('8자 미만이면 안내', '8자 이상' in p.inner_text('#toast'))
    p.fill('#pw1', 'temp-pass-1'); p.fill('#pw2', 'temp-pass-1'); p.evaluate("document.querySelector('[data-pwsave]').click()"); p.wait_for_timeout(300)
    check('지금 비밀번호와 같으면 안내', '다른 비밀번호' in p.inner_text('#toast'))
    p.fill('#pw1', 'new-pass-22'); p.fill('#pw2', 'new-pass-22'); p.evaluate("document.querySelector('[data-pwsave]').click()"); p.wait_for_timeout(300)
    check('비밀번호 변경 성공', '비밀번호를 바꿨어요' in p.inner_text('#toast') and p.evaluate("localStorage.getItem('mock-pw')") == 'new-pass-22' and p.input_value('#pw1') == '')
    p.screenshot(path=str(OUT / 'settings.png'))
    # 사용법
    p.evaluate("location.hash='#guide'"); p.wait_for_timeout(600)
    g = p.inner_text('#view')
    check('사용법 페이지: 첫 시작 가이드와 주요 기능 5개', '첫 시작 가이드' in g and all(x in g for x in ['지출 · 예산 기록', '저축 목표', '회사 복지 마감 관리', '카드 혜택', '자산 평가']))
    check('사이드바에 사용법 메뉴', p.evaluate("!!document.querySelector('.side .nav a[href=\"#guide\"]')"))
    p.screenshot(path=str(OUT / 'guide.png'), full_page=True)

    # 5) 로그아웃
    p.evaluate("location.hash='#setup'"); p.wait_for_timeout(500)
    p.click('[data-sgrp="due"]'); p.wait_for_timeout(150)  # 로그인 계정 카드는 '마감 · 복지 · AI' 소분류
    has_out = p.evaluate("!!document.querySelector('[data-signout]')")
    check('설정에 로그인 이메일·로그아웃 버튼', has_out and 'tester@example.com' in p.inner_text('#view'))
    if has_out:
        p.evaluate("document.querySelector('[data-signout]').click()"); p.wait_for_url('**/login.html*', timeout=5000)
        check('로그아웃 → 로그인 화면', 'login.html' in p.url)
        p.fill('#pwEmail', 'tester@example.com'); p.fill('#pw', 'new-pass-22'); p.click('#bPw')
        p.wait_for_url('**/index.html', timeout=5000)
        check('바꾼 비밀번호로 다시 로그인', 'index.html' in p.url)
    real_errs = [e for e in errs if 'Failed to fetch' not in e and 'favicon' not in e]
    check('콘솔 오류 없음', not real_errs, ' | '.join(real_errs[:3]))
    ctx.close()

    # 6) 체험 페이지
    for vp, tag in [({'width': 1280, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'mobile')]:
        ctx = br.new_context(viewport=vp, locale='ko-KR'); setup(ctx); errs = []
        sb_calls = []
        p = new_page(ctx, errs)
        p.on('request', lambda r: sb_calls.append(r.url) if 'supabase' in r.url else None)
        p.goto(BASE + '/demo.html'); p.wait_for_timeout(1800)
        txt = p.inner_text('#view')
        check(f'체험({tag}): 예시 데이터가 보임', '예시 데이터' in p.inner_text('body') or '샘플' in p.inner_text('body'))
        check(f'체험({tag}): 서버 호출 없음', not sb_calls, sb_calls[:2])
        p.screenshot(path=str(OUT / f'demo-home-{tag}.png'))
        for pg in PAGES:
            p.evaluate(f"location.hash='#{pg}'"); p.wait_for_timeout(450)
            scan_terms(p, f'체험({tag}) #{pg}')
            if tag == 'desktop' and pg in ('expense', 'cards', 'assets', 'welfare'):
                p.screenshot(path=str(OUT / f'demo-{pg}.png'))
        p.evaluate("location.hash='#setup'"); p.wait_for_timeout(500)
        p.evaluate("document.querySelector('[data-sgrp=\"data\"]').click()"); p.wait_for_timeout(150)
        check(f'체험({tag}): 비밀번호 카드는 안내만', '체험 화면에서는 비밀번호를 바꿀 수 없어요' in p.inner_text('#view') and not p.query_selector('#pw1'))
        if tag == 'mobile':
            check('모바일 하단 바 기본값: 홈·지출·흐름요약·금융비서 + 더보기', p.evaluate("[...document.querySelectorAll('.bnav a')].map(a=>a.dataset.p).join(',')") == 'home,expense,flow,assistant' and p.is_visible('#moreBtn'))
            p.click('#moreBtn'); p.wait_for_timeout(200); p.click('.more a[href="#guide"]'); p.wait_for_timeout(600)
            check('모바일 하단 탭 → 사용법 페이지', '첫 시작 가이드' in p.inner_text('#view'))
            p.screenshot(path=str(OUT / 'demo-guide-mobile.png'))
        check(f'체험({tag}): 콘솔 오류 없음', not errs, ' | '.join(errs[:3]))
        ctx.close()
    br.close()

bad = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} 통과')
sys.exit(1 if bad else 0)
