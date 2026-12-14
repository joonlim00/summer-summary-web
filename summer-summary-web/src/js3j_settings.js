/* ================= 설정 탭: 카드별 저장 · 검색 · 비밀번호 / 사용법 페이지 =================
   - 설정 카드마다 data-scard 키를 붙여, 저장하지 않은 카드(ui.sDirty)는 다른 카드를 저장해 화면을 다시 그려도 입력값이 그대로 남는다.
   - 저장 버튼을 누르면 그 카드만 저장하고, 저장에 성공했을 때만 '저장 안 된 변경' 표시를 지운다(실패하면 그대로 남음).
   - 검색: 카드 제목·내용·키워드에 검색어가 모두 들어 있는 카드만 보여 준다. */
ui.sDirty=ui.sDirty||new Set();
const SKW={tabs:'페이지 탭 메뉴 순서 이름 숨기기 하단 바 모바일 사이드바 초기화 편집 navigation',bud:'예산 월별 예상 수입 저축 목표 주간 일일 전체 지출 목표 budget',ui:'화면 개인화 테마 다크 이름 아이콘 디자인 애니메이션 주 시작',cats:'카테고리 분류 아이콘 순서 지출 수입',sav:'저축 상품 적금 비상금 입금 계좌',pm:'결제수단 기록 수단 카드 계좌 은행 통장 간편결제',wf:'회사 복지 정책 마감 청구 d-day',mkt:'시장 데이터 주식 종가 시세 환율 투자 증권 미국 한국 stock',imp:'가져오기 내보내기 붙여넣기 구글 시트 노션 csv',seed:'카드 복지 기본 데이터 예시 입사 월',verify:'데이터 검증 테스트 할부 카드대금',ai:'금융 비서 ai 분석 저장 위치 계정 로그아웃',pw:'비밀번호 변경 password 로그인 계정 보안',catai:'카테고리 ai 자동 생성 맞춤 생활 패턴 붙여넣기 처음',dues:'납부 마감 공과금 가스비 세금 월세 이체 알림 고지서 d-day',fb:'건의사항 의견 버그 문의 피드백 개선 요청'};
/* 카드 HTML의 첫 <section class="c …">에 키와 검색어를 붙인다 */
function SK(key,html){if(!html)return'';return html.replace('<section class="c ',`<section data-scard="${key}" data-skw="${esc(SKW[key]||'')}" class="c `)}
const SAVE_BTN={tabsave:'tabs',catsave:'cats',savsave:'sav',mksave:'mkt',impsave:'imp',wssave:'seed',aisave:'ai',pwsave:'pw',bsave:'bud',uisave:'ui',pmsave:'pm',wpsave:'wf'};
function markDirty(key){if(!key||page!=='setup')return;ui.sDirty.add(key);dirtySet=true;const el=document.querySelector(`[data-scard="${key}"]`);if(el)el.classList.add('is-dirty')}
function unDirty(key){ui.sDirty.delete(key);dirtySet=ui.sDirty.size>0;const el=document.querySelector(`[data-scard="${key}"]`);if(el)el.classList.remove('is-dirty')}
function markCard(){markDirty(ui.lastCard)}
/* 저장 성공/실패 연결 (saveS · saveMonth · fail에서 부름) */
function savedHook(){const t=ui.saveTry;if(!t||Date.now()-t.at>15000)return;ui.saveTry=null;unDirty(t.key);if(page==='setup')setTimeout(()=>render(true),0)}
function failHook(){const t=ui.saveTry;ui.saveTry=null;if(t)markDirty(t.key)}
/* 설정 화면 그리기: 저장 안 된 카드는 화면 요소를 그대로 옮겨 입력값을 지킨다 */
function setView(html){const v=$('#view');
  /* 방금 누르거나 바꾼 카드(act)는 그 카드의 원래 동작대로 새로 그리고, 나머지 저장 안 된 카드만 지킨다 */
  const act=ui.lastAct&&Date.now()-ui.lastAct.at<1500?ui.lastAct.key:null;
  if(act&&ui.sDirty.has(act)&&!(act==='bud'&&ui.budDirty))ui.sDirty.delete(act);
  if(page==='setup'&&ui.sDirty.size&&v.querySelector('[data-scard]')){const tmp=document.createElement('div');tmp.innerHTML=html;
    for(const el of tmp.querySelectorAll('[data-scard]')){const k=el.dataset.scard,old=k!==act&&ui.sDirty.has(k)&&v.querySelector(`[data-scard="${k}"]`);if(old)el.replaceWith(old)}
    v.replaceChildren(...tmp.childNodes)}
  else v.innerHTML=html;
  dirtySet=ui.sDirty.size>0||dirtySet&&page==='setup';
  if(page==='setup'){for(const k of ui.sDirty){const el=v.querySelector(`[data-scard="${k}"]`);if(el)el.classList.add('is-dirty')}applySetFilter()}}
const normQ=s=>String(s||'').toLowerCase().replace(/\s+/g,'');
function applySetFilter(){const q=String(ui.sq||'').trim().toLowerCase(),toks=q.split(/\s+/).filter(Boolean).map(normQ),cards=[...document.querySelectorAll('#view [data-scard]')];let n=0;
  const grp=typeof sgrpOf==='function'?(ui.sgrp||'view'):'';let gn=0;
  for(const c of cards){const hay=normQ(c.textContent+' '+(c.dataset.skw||'')),ok=toks.length?toks.every(t=>hay.includes(t)):(!grp||sgrpOf(c.dataset.scard)===grp);if(grp)c.dataset.grp=sgrpOf(c.dataset.scard);c.hidden=!ok;if(ok)n++;if(!toks.length&&ok)gn++}
  $$('.sgrp [data-sgrp]').forEach(b=>b.setAttribute('aria-pressed',!toks.length&&b.dataset.sgrp===grp));const sg=$('.sgrp');if(sg)sg.classList.toggle('searching',!!toks.length);
  const o=$('#setQn');if(o)o.textContent=toks.length?(n?`모든 소분류에서 ${n}개 설정`:`'${ui.sq.trim()}'에 맞는 설정이 없어요. 다른 낱말로 찾아보세요.`):`이 소분류 설정 ${gn}개 · 전체 ${cards.length}개`}
const setSearch=()=>`<section class="c s12 sfind"><label class="sq"><span class="vh">설정 검색</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input id="setQ" type="search" autocomplete="off" placeholder="설정 찾기 — 예: 예산, 카드, 종가, 비밀번호" value="${esc(ui.sq||'')}"></label><span class="note" id="setQn" aria-live="polite"></span></section>`;

/* 비밀번호 변경 (웹 버전 로그인 계정에서만) */
function pwCell(){if(window.SS_DEMO_PAGE)return SK('pw',cell('s4','비밀번호 변경',`<p class="note" style="margin:0">체험 화면에서는 비밀번호를 바꿀 수 없어요. 로그인한 뒤 설정에서 바꿀 수 있어요.</p>`,{en:'password'}));
  if(!window.SS_SB||!window.SS_ACCOUNT)return'';
  return SK('pw',cell('s4','비밀번호 변경',`<form id="pwF" class="fg" onsubmit="return false" autocomplete="on"><input type="email" name="username" value="${esc(window.SS_ACCOUNT.email)}" autocomplete="username" hidden><label><span>새 비밀번호 (8자 이상)</span><input type="password" id="pw1" autocomplete="new-password" minlength="8"></label><label><span>새 비밀번호 확인</span><input type="password" id="pw2" autocomplete="new-password" minlength="8"></label></form><div class="acts sact"><button type="button" class="pri" data-pwsave>비밀번호 변경</button></div><p class="note">임시 비밀번호로 처음 들어왔다면 여기서 나만 아는 비밀번호로 바꿔 주세요. 바꾼 뒤에는 이 기기의 로그인이 그대로 유지돼요.</p>`,{en:'password'}))}
async function savePw(){const a=$('#pw1'),b=$('#pw2');if(!a||!b)return;const p1=a.value,p2=b.value;
  if(p1.length<8){toast('새 비밀번호를 8자 이상으로 넣어 주세요.');a.focus();return}
  if(p1!==p2){toast('두 칸의 비밀번호가 달라요. 다시 확인해 주세요.');b.focus();return}
  const btn=document.querySelector('[data-pwsave]');if(btn)btn.disabled=true;
  try{const{error}=await window.SS_SB.auth.updateUser({password:p1});if(error)throw error;
    a.value='';b.value='';ui.saveTry=null;unDirty('pw');okToast('비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요.')}
  catch(e){const m=String(e&&e.message||'');ui.saveTry=null;
    toast(/different|same/i.test(m)?'지금 쓰는 비밀번호와 다른 비밀번호를 넣어 주세요.':/weak|short|characters|pwned/i.test(m)?'더 길거나 복잡한 비밀번호를 써 주세요.':/reauth|recent|nonce/i.test(m)?'보안을 위해 다시 로그인한 뒤 바꿔 주세요.':'비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.')}
  finally{if(btn)btn.disabled=false}}

/* 카테고리 / 저축 상품을 따로 저장 (예전에는 '설정 저장' 하나로 같이 저장) */
async function saveCats(){if(guardDemo())return;const cats={...S.cats};
  for(const t of TO)cats[t]=[...document.querySelectorAll(`[data-sx="${t}"] tbody tr`)].map(r=>{const i=r.querySelectorAll('input:not([data-on])'),old=S.cats[t].find(c=>c.id===r.dataset.id)||{};return{id:r.dataset.id,icon:i[0].value.trim(),name:i[1].value.trim(),budget:old.budget||0,save:false,off:!r.querySelector('[data-on]').checked}}).filter(c=>c.name);
  if(TO.some(t=>!cats[t].filter(c=>!c.off).length)){ui.saveTry=null;toast('유형마다 사용하는 카테고리를 하나 이상 남겨 주세요.');return}
  S={...S,cats};try{await saveS();okToast('카테고리를 저장했어요. 기록하기와 모든 탭에 반영돼요.')}catch(e){fail(e)}}
async function saveSavProducts(){if(guardDemo())return;const tb=$('#ssav');if(!tb)return;
  const sav=[...tb.rows].map(r=>{const old=S.cats.sav.find(a=>a.id===r.dataset.id)||{};const sl=r.querySelectorAll('select');return normAcc({...old,id:r.dataset.id,name:r.querySelector('input:not([data-on])').value.trim(),kind:sl[0].value,link:sl[1].value,off:!r.querySelector('[data-on]').checked})}).filter(a=>a.name);
  const removed=S.cats.sav.filter(a=>a.kind!=='legacy'&&!sav.some(x=>x.id===a.id)).map(a=>savE(a.id).length?{...a,hidden:true}:null).filter(Boolean);
  S={...S,cats:{...S.cats,sav:[...sav,...removed,...S.cats.sav.filter(a=>a.kind==='legacy')]}};try{await saveS();okToast('저축 상품을 저장했어요.')}catch(e){fail(e)}}
/* 시장 데이터: 바꿀 때마다 저장하던 것을 '시장 데이터 저장' 버튼으로 */
async function saveMkt(){if(guardDemo())return;const g=id=>{const el=$('#'+id);return el?(el.type==='checkbox'?el.checked:el.value):undefined},old=S.mkt;
  const mk={...old,mode:g('mkMode')??old.mode,us:g('mkUs')??old.us,kr:g('mkKr')??old.kr,auto:g('mkAuto')??old.auto,fxAuto:g('mkFx')??old.fxAuto,showSrc:g('mkSrc')??old.showSrc};let H=S.holdings;
  if(mk.mode==='manual'&&old.mode!=='manual')H=H.map(h=>h.priceMode==='auto'?{...h,priceMode:'manual',status:'manual'}:h);
  for(const[r,k]of[['US','us'],['KR','kr']])if(mk[k]==='manual'&&old[k]!=='manual')H=H.map(h=>regionOf(h.market)===r&&h.priceMode==='auto'?{...h,priceMode:'manual',status:'manual'}:h);
  S={...S,mkt:mk,holdings:H};try{await saveS();okToast('시장 데이터 설정을 저장했어요.')}catch(e){fail(e)}}
async function saveOne(patch,msg){if(guardDemo())return;S={...S,...patch};try{await saveS();okToast(msg)}catch(e){fail(e)}}

/* 어느 카드에서 입력·클릭했는지 기억 → 그 카드만 '저장 안 된 변경' 표시 */
const NODIRTY=e=>e.target.id==='setQ'||!!e.target.closest('[data-scard="verify"],[data-scard="catai"],[data-scard="dues"],[data-scard="fb"],.aigen');
for(const ty of['input','change'])$('#view').addEventListener(ty,e=>{if(page!=='setup')return;if(e.target.id==='setQ'){if(ty==='input'){ui.sq=e.target.value;applySetFilter()}return}
  const c=e.target.closest('[data-scard]');if(!c)return;ui.lastCard=c.dataset.scard;if(NODIRTY(e))return;markDirty(c.dataset.scard);
  if(e.target.id==='mkMode'){const man=e.target.value==='manual';for(const id of['mkUs','mkKr']){const s=$('#'+id);if(s)s.disabled=man}const a=$('#mkAuto');if(a&&man)a.checked=false}},true);
$('#view').addEventListener('click',e=>{if(page!=='setup')return;const c=e.target.closest('[data-scard]');if(c){ui.lastCard=c.dataset.scard;if(e.target.closest('button,a,[data-st]'))ui.lastAct={key:c.dataset.scard,at:Date.now()}}
  const b=e.target.closest('button');if(!b||!c)return;const k=Object.keys(b.dataset).find(x=>SAVE_BTN[x]);if(k)ui.saveTry={key:c.dataset.scard,at:Date.now()}},true);
$('#view').addEventListener('keydown',e=>{if(e.target.id==='setQ'&&e.key==='Escape'&&e.target.value){e.target.value='';ui.sq='';applySetFilter()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.catsave!==undefined)saveCats();else if(d.savsave!==undefined)saveSavProducts();else if(d.mksave!==undefined)saveMkt();
  else if(d.impsave!==undefined){const v=$('#impDef');if(v)saveOne({importType:v.value},'가져오기 기본 유형을 저장했어요.')}
  else if(d.wssave!==undefined){const v=$('#wStart');if(v)saveOne({welfareStart:v.value},'입사 월을 저장했어요.')}
  else if(d.aisave!==undefined){const v=$('#aiOn');if(v)saveOne({aiOn:v.checked},v.checked?'금융 비서 AI를 켰어요.':'기본 분석만 사용해요.')}
  else if(d.pwsave!==undefined)savePw();});

/* ================= 사용법 (How To Use) ================= */
NAVI.guide={e:'📖',n:'사용법',l:LI('<path d="M12 6.5C10 5 7 4.6 4 5.3v13c3-.7 6-.3 8 1.2 2-1.5 5-1.9 8-1.2v-13c-3-.7-6-.3-8 1.2zM12 6.5v13"/>')};
if(!NAVO.includes('guide'))NAVO.splice(NAVO.indexOf('setup'),0,'guide');
HT.guide=['How To','Use'];
ILL.guide=()=>SV(GND(210,316,170)+P_(0,receipt(96,58,150,214,-9,7))+P_(1,receipt(186,74,148,200,7,6))+P_(2,sph(332,254,42,'sA'))+P_(3,spark(334,70,26),'float')+P_(4,sph(78,262,22,'sK')));
const GSTEPS=[
  ['이번 달 예산 정하기','설정 → 월별 예산에서 예상 수입과 전체 지출 목표를 넣어요. 카테고리마다 나눠도 되고, 전체 목표 하나만 넣어도 주간·일일 예산이 계산돼요.','setup','예산 설정'],
  ['내 결제수단 등록','설정 → 기록 수단 및 계좌 관리에서 쓰는 카드·통장 이름을 적어요. 카드번호나 계좌번호는 적지 않아요. 알아볼 수 있는 별명이면 충분해요.','setup','결제수단 등록'],
  ['첫 지출 기록','화면의 ＋ 기록하기를 눌러 금액, 카테고리, 결제수단을 고르면 끝이에요. 계산식(예: 12000+3500)도 그대로 넣을 수 있어요.','open','지금 기록하기'],
  ['저축 목표 세우기','저축 탭에서 올해 저축 목표와 비상금 목표를 정하고, 적금·비상금 같은 저축 상품을 만들어 두면 입금할 때 바로 골라요.','savings','저축 탭 열기'],
  ['필요할 때 더하기','회사 복지, 카드 혜택, 투자 계좌는 쓰는 사람만 등록하면 돼요. 비워 둬도 다른 기능은 그대로 돌아가요.','cards','카드 혜택 보기']];
const GFEAT=[
  ['expense','지출 · 예산 기록','고정지출과 변동지출을 나눠 기록하고, 예산 대비 얼마나 썼는지 주 단위로 보여 줘요.',['홈의 “이번 주 남은 예산”이 오늘부터 하루에 쓸 수 있는 금액을 알려 줘요.','전체 지출 목표를 넣으면 그 금액이 주간 예산의 기준이 돼요(고정지출 몫은 빼고 계산).','구글 시트·노션 표를 복사해 지출 탭 아래에서 한 번에 붙여 넣을 수 있어요.']],
  ['savings','저축 목표','저축 상품별 입금 기록과 올해 누적 저축을 모아 보고, 목표까지 남은 금액을 알려 줘요.',['저축 이체는 지출로 세지 않아요.','비상금 목표를 정하면 홈에서 달성률을 보여 줘요.']],
  ['welfare','회사 복지 마감 관리','월·연 단위 복지의 한도, 사용액, 신청 여부를 정리하고 청구 마감일까지 D-Day를 보여 줘요.',['설정 → 회사 복지 정책에서 우리 회사 규칙에 맞게 고쳐요.','신청 완료·수령 완료를 눌러 두면 남은 한도가 바로 바뀌어요.']],
  ['cards','카드 혜택','카드마다 이번 달 실적과 혜택 조건을 맞춰 보고, 실적까지 남은 금액과 예상 혜택을 계산해요.',['실적을 채우려고 더 쓸 가치가 없는 카드는 따로 알려 줘요.','혜택 조건은 카드사 안내를 보고 직접 넣어요. 모르는 한도는 비워 두면 “확인 필요”로 남아요.']],
  ['assets','자산 평가','계좌 잔액, 저축, 투자, 부채를 모아 순자산과 변화 추이를 보여 줘요.',['주식은 실시간 시세가 아니라 최근 거래일 종가 기준이에요.','종가를 직접 넣거나 CSV로 붙여 넣을 수 있어요.']]];
function pGuide(){const web=!!(window.SS_SB||window.SS_DEMO_PAGE),inDemo=demo||window.SS_DEMO_PAGE;
  let h=PH('guide','사용법 · 처음 쓰는 분을 위한 안내','다섯 단계만 따라 하면 한 달 가계부가 돌아가요. 각 기능은 필요할 때 하나씩 켜면 돼요.',inDemo?'':'<button type="button" class="pri" data-open>첫 기록 남기기</button>')+'<div class="g">';
  h+=cell('s12 gstart','첫 시작 가이드',`<ol class="gsteps">${GSTEPS.map(([t,d,go,l])=>`<li><div><b>${esc(t)}</b><p>${esc(d)}</p></div>${go==='open'?`<button type="button" data-open>${esc(l)}</button>`:`<a class="go" href="#${go}">${esc(l)}</a>`}</li>`).join('')}</ol>`,{en:'getting started'});
  h+=cell('s12','AI로 카테고리 바로 만들기',catGenHTML('guide'),{en:'quick setup'});
  h+=cell('s12','AI로 기록 수단·계좌 바로 만들기',`<p class="note" style="margin:0 0 8px">쓰는 카드·페이·통장을 한 줄로 적으면 기록하기에 바로 쓸 수 있게 만들어 드려요. 설정 → 기록 수단 및 계좌 관리에서도 할 수 있어요.</p>${pmGenHTML()}`,{en:'payment methods'});
  h+=cell('s12','AI 보조 기능',`<ul class="gtips"><li><b>캡처 이미지로 불러오기</b> — 기록하기 창이나 지출 탭에서 카드앱 결제내역 캡처를 올리면 날짜·사용처·금액·카테고리를 읽어 와요. 확인한 항목만 한 번에 등록돼요.</li><li><b>카드 혜택 자동 입력</b> — 카드 혜택 → 카드 등록·혜택 추가 화면에 카드사 안내글을 붙여넣으면 실적 조건·할인율·한도가 채워져요.</li><li><b>납부 마감 챙기기</b> — 가스비·세금·직접 이체하는 월세를 "가스비 11월 30일까지 45,000원"처럼 한 줄로 등록하면, 마감 3일 전과 기한이 지났을 때 앱을 열 때 알려 줘요.</li><li><b>회사 복지 자동 등록</b> — 회사 복지 탭의 '복지 안내글 붙여넣기'에 사내 공지를 붙여넣으면 항목·한도·주기·청구 방식·마감일을 한 번에 등록하고, 마감은 D-Day와 알림에 나와요.</li><li>AI를 쓸 수 없을 때도 기본 규칙으로 읽어서 채워 줘요. 결과는 저장 전에 꼭 확인해 주세요.</li></ul><div class="acts"><button type="button" data-scan>캡처 이미지로 불러오기</button><a class="go" href="#expense">납부 마감 보기</a></div>`,{en:'ai helpers'});
  h+=sec('주요 기능','what you can do');
  h+=GFEAT.map(([p,t,d,tips],i)=>cell(i<2?'s6':'s4',`${S.ui.icons==='emoji'?NAVI[p].e+' ':''}${t}`,`<p class="gdesc">${esc(d)}</p><ul class="gtips">${tips.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><a class="go" href="#${p}">${esc(NAVI[p].n)} 열기</a>`,{en:({expense:'spending & budget',savings:'savings goals',welfare:'welfare deadlines',cards:'card rewards',assets:'net worth'})[p],cls:'gfeat'})).join('');
  const faq=[
    ['내 기록은 누가 볼 수 있나요?',web?'로그인한 나만 볼 수 있어요. 데이터베이스 규칙으로 사용자마다 따로 저장돼요.':'이 가계부를 연 내 계정에서만 볼 수 있어요.'],
    ['두 기기에서 같이 써도 되나요?','네. 한쪽에서 바꾸면 다른 쪽에도 반영돼요. 오래 열어 둔 화면이 최신 내용을 덮어쓰려 하면 저장하지 않고 최신 내용을 다시 불러와요.'],
    ['설정을 바꿨는데 반영이 안 돼요','설정 카드마다 저장 버튼이 따로 있어요. 제목 옆에 “저장 안 된 변경”이 보이면 그 카드의 저장 버튼을 눌러 주세요. 위쪽 검색창에서 설정을 찾을 수 있어요.'],
    ...(web?[['임시 비밀번호를 받았어요','처음 로그인한 뒤 설정 → 비밀번호 변경에서 나만 아는 비밀번호로 바꿔 주세요.']]:[]),
    ['AI 기능에는 무엇이 전달되나요?','AI 분석에는 요약 숫자만 보내요. 캡처 스캔과 붙여넣기 자동 입력은 내가 고른 이미지·글만 그때 한 번 보내고, 저장하지 않아요. 카드번호가 보이는 캡처는 가리고 올려 주세요.'],
    ['예시 화면은 어떻게 끄나요?','위쪽 안내의 “예시 끄기”를 누르면 돼요. 직접 기록을 시작해도 예시는 사라져요.']];
  h+=cell('s12','자주 묻는 질문',`<div class="gfaq">${faq.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>${window.SS_DEMO_PAGE?`<div class="acts" style="margin-top:14px"><a class="go" href="login.html">로그인하고 내 가계부 시작하기</a></div>`:''}`,{en:'questions'});
  h+=feedbackCell('s12');
  return h+'</div>'}
