/* ================= v6: 메뉴 편집 · 흐름요약 · 여러 건 등록 · 저축 연간 기록 · 설정 소분류 · 홈 위젯 =================
   이 파일은 js4b(render) 다음, js4c(init) 앞에 붙는다. */

/* ---------- 1. 메뉴(탭) 기본 순서·이름 / 사용자 편집 ---------- */
NAVI.flow={e:'🔀',n:'흐름요약',l:LI('<path d="M4 7h11l-3-3M15 7l-3 3M20 17H9l3-3M9 17l3 3"/>')};
const NAV_DEF=['home','income','expense','savings','assets','flow','welfare','cards','assistant','guide','setup'];
const NAV_NAME={home:'홈',income:'수입',expense:'지출',savings:'저축',assets:'내자산',flow:'흐름요약',welfare:'복지',cards:'카드혜택',assistant:'금융비서',guide:'사용법',setup:'설정'};
for(const k of NAV_DEF)if(NAVI[k])NAVI[k].n=NAV_NAME[k];
const NAV_EN={home:'Home',income:'Cash In',expense:'Spending',savings:'Growing Together',assets:'Net Worth',flow:'Money Flow',welfare:'Reward Box',cards:'Little Rewards',assistant:'Assistant',guide:'How To Use',setup:'Settings'};
const BAR_DEF=['home','expense','flow','assistant'];
HT.flow=['Money','Flow'];
/* 저장된 값이 없거나 깨져 있어도 기본값으로 돌아온다 (기존 사용자 데이터 보존) */
function normNav(n){n=n&&typeof n==='object'?n:{};const ok=k=>NAV_DEF.includes(k);
  const order=[...new Set((Array.isArray(n.order)?n.order:[]).filter(ok))];for(const k of NAV_DEF)if(!order.includes(k)){const i=NAV_DEF.indexOf(k),after=NAV_DEF.slice(0,i).reverse().find(x=>order.includes(x));order.splice(after?order.indexOf(after)+1:0,0,k)}
  const names={};if(n.names&&typeof n.names==='object')for(const k of NAV_DEF){const v=String(n.names[k]||'').trim().slice(0,12);if(v&&v!==NAV_NAME[k])names[k]=v}
  const hidden=[...new Set((Array.isArray(n.hidden)?n.hidden:[]).filter(k=>ok(k)&&k!=='setup'&&k!=='home'))];
  let bar=[...new Set((Array.isArray(n.bar)?n.bar:BAR_DEF).filter(k=>ok(k)&&!hidden.includes(k)))].slice(0,5);if(!bar.length)bar=BAR_DEF.filter(k=>!hidden.includes(k));
  return{order,names,hidden,bar}}
const NAVC=()=>normNav(S.nav);
const navName=p=>(S.nav&&S.nav.names&&S.nav.names[p])||(NAVI[p]?NAVI[p].n:p);
const navVis=()=>{const c=NAVC();return c.order.filter(k=>!c.hidden.includes(k))};
const navHidden=p=>NAVC().hidden.includes(p);
/* 사이드바 · 더보기 · 모바일 하단 바를 설정대로 다시 그린다 */
let navKey='';
function drawNav(){const c=NAVC(),key=JSON.stringify([c,S.ui.icons]);if(key===navKey&&$('.side .nav a'))return;navKey=key;const vis=navVis();
  $('.side .nav').innerHTML=vis.map(p=>`<a href="#${p}" data-p="${p}">${navIcon(p)}<span>${esc(navName(p))}</span></a>`).join('');
  const more=vis.filter(p=>!c.bar.includes(p));if(!more.includes('setup'))more.push('setup');
  $('.mpanel').innerHTML='<p class="mt">더보기</p>'+more.map(p=>`<a href="#${p}" data-p="${p}">${navIcon(p)||'<span class="ni"></span>'}${esc(navName(p))}<small>${NAV_EN[p]||''}</small></a>`).join('');
  const bn=$('.bnav'),mb=$('#moreBtn');if(!bn||!mb)return;const L=c.bar,half=Math.ceil(L.length/2),a=p=>`<a href="#${p}" data-p="${p}">${NAVI[p].l}<span>${esc(navName(p))}</span></a>`;
  bn.innerHTML=L.slice(0,half).map(a).join('')+'<button type="button" class="bplus" data-open aria-label="기록하기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>'+L.slice(half).map(a).join('');bn.appendChild(mb);bn.dataset.n=L.length}

/* 설정 → 화면 · 메뉴 → 페이지(탭) 편집 */
function tabsCell(){const c=NAVC();
  const row=p=>{const hid=c.hidden.includes(p),lock=p==='setup'||p==='home';return`<tr data-tab="${p}"><td><button type="button" class="ghost ord dnd-h" aria-label="${esc(navName(p))} 끌어서 순서 바꾸기 (키보드 ↑↓)">⠿</button></td>
    <td class="nw"><span class="sub">${NAVI[p].e}</span> ${esc(NAV_NAME[p])}</td><td><input data-tn value="${esc(c.names[p]||'')}" maxlength="12" placeholder="${esc(NAV_NAME[p])}" aria-label="${esc(NAV_NAME[p])} 탭 표시 이름"></td>
    <td class="c"><label class="tgl"><input type="checkbox" data-tshow ${hid?'':'checked'} ${lock?'disabled':''} aria-label="${esc(NAV_NAME[p])} 메뉴에 표시"><span></span></label>${lock?'<small class="sub" style="display:block">항상 표시</small>':''}</td>
    <td class="c"><input type="checkbox" data-tbar ${c.bar.includes(p)?'checked':''} ${hid?'disabled':''} aria-label="${esc(NAV_NAME[p])} 모바일 하단 바에 고정"></td></tr>`};
  return SK('tabs',cell('s12','페이지(탭) 편집',`<p class="note" style="margin:0 0 10px">⠿를 끌거나(키보드 ↑↓) 메뉴 순서를 바꾸고, 표시 이름을 바꾸거나 안 쓰는 탭을 숨길 수 있어요. 숨긴 탭의 기록은 지워지지 않아요. 하단 바는 휴대폰 화면 아래에 늘 보이는 탭이에요(최대 5개, 나머지는 '더보기').</p>
    <div class="scroll"><table class="ed tabed"><thead><tr><th>순서</th><th>탭</th><th>표시 이름</th><th class="c">메뉴에 표시</th><th class="c">하단 바</th></tr></thead><tbody id="tabRows">${c.order.map(row).join('')}</tbody></table></div>
    <div class="acts sact" style="margin-top:12px"><button type="button" class="pri" data-tabsave>탭 설정 저장</button><button type="button" data-tabreset>기본 순서·이름으로 초기화</button><span class="note" id="tabBarN"></span></div>`,{en:'pages & tabs'}))}
function tabsRead(){const R=$$('#tabRows tr');return normNav({order:R.map(r=>r.dataset.tab),names:Object.fromEntries(R.map(r=>[r.dataset.tab,r.querySelector('[data-tn]').value])),hidden:R.filter(r=>!r.querySelector('[data-tshow]').checked).map(r=>r.dataset.tab),bar:R.filter(r=>r.querySelector('[data-tbar]').checked&&r.querySelector('[data-tshow]').checked).map(r=>r.dataset.tab)})}
async function saveTabs(reset){if(guardDemo())return;const n=reset?normNav({}):tabsRead();if(!reset&&!n.bar.length){ui.saveTry=null;toast('하단 바에 둘 탭을 하나 이상 골라 주세요.');return}
  let ui2=S.ui;if(n.hidden.includes(ui2.land))ui2={...ui2,land:'home'};S={...S,nav:n,ui:ui2};try{await saveS();if(reset)unDirty('tabs');render(true);okToast(reset?'메뉴를 기본 순서·이름으로 되돌렸어요.':'탭 설정을 저장했어요. 메뉴와 하단 바에 바로 반영돼요.')}catch(e){fail(e)}}
document.addEventListener('change',ev=>{const t=ev.target;if(!t.closest||!t.closest('#tabRows'))return;const r=t.closest('tr');
  if(t.matches('[data-tshow]')){const b=r.querySelector('[data-tbar]');b.disabled=!t.checked;if(!t.checked)b.checked=false}
  if(t.matches('[data-tbar]')&&t.checked&&$$('#tabRows [data-tbar]:checked').length>5){t.checked=false;toast('하단 바에는 탭을 5개까지 둘 수 있어요.')}});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-tabsave],[data-tabreset]');if(!b)return;if(b.dataset.tabsave!==undefined)saveTabs(false);else saveTabs(true)});

/* ---------- 2. 흐름요약 (Money Flow) ---------- */
const FL_K={in:['수입','fin','+'],var:['변동지출','fvar','−'],fix:['고정지출','ffix','−'],sav:['저축','fsav','⇄'],xfer:['계좌이체','fxf','⇄'],ccp:['카드대금','fcc','⇄']};
ui.fl=ui.fl||{per:'month',f:'all',acct:'',q:'',n:150};
const flCatName=e=>{const c=catOf(e.type,e.cat);return c&&c.name?c.name:''};
const flPay=id=>{if(!id)return'';const p=S.pays.find(x=>x.id===id);return p?p.name:acctName(id)||''};
/* 출금처 → 입금처·사용처 */
function flEnds(e){const cn=flCatName(e);
  if(e.type==='in')return[e.place||cn||'수입',flPay(e.pay)||'입금 계좌 미지정'];
  if(e.type==='var'||e.type==='fix')return[flPay(e.pay)||'결제수단 미지정',e.place||cn||'사용처 미지정'];
  if(e.type==='sav')return[flPay(e.pay)||acctName(e.acct)||'출금 계좌 미지정',(S.cats.sav.find(a=>a.id===e.cat)||{}).name||'저축'];
  if(e.type==='xfer')return[acctName(e.pay),acctName(e.to)];
  if(e.type==='ccp')return[flPay(e.pay)||'출금 계좌',flPay(e.card)||'카드'];return['','']}
function flRange(){const o=ui.fl,k=mkey();return o.per==='year'?{a:k.slice(0,4),lab:`${k.slice(0,4)}년`}:o.per==='all'?{a:'',lab:'전체 기간'}:{a:k,lab:kLabel(k)}}
function flBase(){const r=flRange();return rawAll().filter(e=>!e.void&&FL_K[e.type]&&(!r.a||e.date.startsWith(r.a)))}
function flFilter(L){const o=ui.fl,q=normQ(o.q);return L.filter(e=>(o.f==='all'||o.f==='in'&&e.type==='in'||o.f==='out'&&(e.type==='var'||e.type==='fix')||o.f==='savx'&&(e.type==='sav'||e.type==='xfer'||e.type==='ccp'))
  &&(!o.acct||e.pay===o.acct||e.to===o.acct||e.acct===o.acct||e.card===o.acct)&&(!q||normQ([e.place,flCatName(e),...flEnds(e),String(e.amount),fmtN(e.amount)].join(' ')).includes(q)))
  .sort((a,b)=>b.date.localeCompare(a.date)||(b.at||0)-(a.at||0))}
function flRow(e){const[n,cls,sg]=FL_K[e.type],[a,b]=flEnds(e),cn=flCatName(e),memo=e.type==='xfer'?(e.place==='계좌 이체'?'':e.place):e.type==='in'||e.type==='var'||e.type==='fix'?(e.place&&cn?cn:''):e.type==='sav'?(e.place&&e.place!=='계좌에서 저축'?e.place:''):'';
  const att=e.type==='xfer'?`data-axed="${esc(e.id)}"`:e.type==='ccp'?'disabled title="카드대금 기록은 지출 탭 → 카드대금에서 고칠 수 있어요"':`data-ed="${esc(e.id)}"`;
  const lab=`${e.date.slice(5).replace('-','월 ')}일 ${n}: ${a}에서 ${b}, ${sg==='+'?'들어옴':sg==='−'?'나감':'내 계좌 사이 이동'} ${won(Math.abs(e.amount))}${memo?', '+memo:''}`;
  return`<button type="button" class="flr ${cls}" ${att} aria-label="${esc(lab)}"><span class="flb">${n}</span><span class="flm"><span class="flp">${esc(a)} <i aria-hidden="true">→</i> ${esc(b)}</span>${memo||(e.pm==='auto')?`<small class="sub">${e.pm==='auto'?'자동이체':''}${e.pm==='auto'&&memo?' · ':''}${esc(memo)}</small>`:''}</span><b class="fla num">${sg}${esc(won(Math.abs(e.amount)).replace(/^-/,''))}</b></button>`}
function pFlow(){const o=ui.fl,r=flRange(),B=flBase(),s=st(B),xf=B.filter(e=>e.type==='xfer'),L=flFilter(B),shown=L.slice(0,o.n);
  const opts=[...S.pays.filter(p=>!p.off).map(p=>[p.id,p.name+(p.kind==='bank'?' (계좌)':p.kind==='card'?' (카드)':'')]),...S.invAccts.filter(a=>!a.off).map(a=>['inv:'+a.id,a.name+' (투자)'])];
  let h=PH('money flow',`${r.lab} · 돈이 들어오고 나간 길`,`수입·지출·저축·계좌 이체를 한 줄씩 시간순으로 보여 줘요. 줄을 누르면 바로 고칠 수 있어요.`)+'<div class="g">';
  h+=`<section class="c s12 flsum"><div class="kst">${kpi('수입',won(s.in),'+ 들어온 돈','')}${kpi('지출',won(s.exp),`− 변동 ${esc(short(s.var))} · 고정 ${esc(short(s.fix))}`,'')}${kpi('저축',won(s.sav),'⇄ 저축 상품으로','')}${kpi('계좌 이체',won(xf.reduce((t,e)=>t+e.amount,0)),`⇄ ${xf.length}건 · 총자산 변화 없음`,'')}${kpi('남은 돈',won(s.in-s.exp-s.sav),'수입 − 지출 − 저축',s.in-s.exp-s.sav<0?'negv':'')}</div></section>`;
  h+=`<section class="c s12 flctl"><div class="acts fltop"><div class="seg" role="group" aria-label="기간">${[['month','월별'],['year','연간'],['all','전체']].map(([v,l])=>`<button type="button" data-flper="${v}" aria-pressed="${o.per===v}">${l}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="빠른 필터">${[['all','전체'],['in','수입'],['out','지출'],['savx','저축·이체']].map(([v,l])=>`<button type="button" data-flf="${v}" aria-pressed="${o.f===v}">${l}</button>`).join('')}</div>
      <select data-flacct aria-label="계좌·수단으로 거르기"><option value="">모든 계좌·수단</option>${opts.map(([v,l])=>`<option value="${esc(v)}" ${v===o.acct?'selected':''}>${esc(l)}</option>`).join('')}</select>
      <label class="flq"><span class="vh">키워드 검색</span><input type="search" id="flQ" value="${esc(o.q)}" placeholder="사용처·계좌·메모·금액 찾기" autocomplete="off"></label></div>
    <div class="acts flnew"><button type="button" class="pri" data-open>+ 기록하기</button><button type="button" data-mlopen="in">수입 여러 건</button><button type="button" data-mlopen="var">지출 여러 건</button><button type="button" data-mlopen="sav">저축 여러 건</button><button type="button" data-axfer="multi">이체 여러 건</button></div></section>`;
  let body='',last='';for(const e of shown){if(e.date!==last){last=e.date;const d=new Date(e.date+'T00:00'),dn=L.filter(x=>x.date===e.date).reduce((t,x)=>t+(x.type==='in'?x.amount:x.type==='var'||x.type==='fix'?-x.amount:0),0);
      body+=`${body?'</div>':''}<div class="flday"><p class="fld"><b>${+e.date.slice(5,7)}월 ${+e.date.slice(8)}일</b> <span class="sub">${DOW[d.getDay()]}요일${o.per!=='month'?` · ${e.date.slice(0,4)}`:''}</span><span class="sub fldn">${dn?`${dn>0?'+':'−'}${esc(won(Math.abs(dn)))}`:''}</span></p>`}body+=flRow(e)}if(body)body+='</div>';
  h+=cell('s12',`흐름 ${L.length}건`,(L.length?`<p class="note fllegend">출금처 <b>→</b> 입금처·사용처 · <b>+</b> 들어온 돈 · <b>−</b> 나간 돈 · <b>⇄</b> 내 계좌 사이 이동(총자산 변화 없음)</p>${body}${L.length>shown.length?`<button type="button" class="go" data-flmore style="margin-top:12px">${L.length-shown.length}건 더 보기</button>`:''}`:emptyBox(o.q||o.acct||o.f!=='all'?'조건에 맞는 기록이 없어요. 필터를 바꿔 보세요.':'이 기간에 기록이 없어요. + 기록하기로 시작해 보세요.')),{en:'all flows'});
  return h+'</div>'}
PAGES.flow=pFlow;
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-flper],[data-flf],[data-flmore]');if(!b||page!=='flow')return;const d=b.dataset;
  if(d.flper)ui.fl={...ui.fl,per:d.flper,n:150};else if(d.flf)ui.fl={...ui.fl,f:d.flf,n:150};else if(d.flmore!==undefined)ui.fl={...ui.fl,n:ui.fl.n+150};render(true)});
document.addEventListener('change',ev=>{if(ev.target.matches&&ev.target.matches('[data-flacct]')){ui.fl={...ui.fl,acct:ev.target.value,n:150};render(true)}});
let flT=0;document.addEventListener('input',ev=>{if(ev.target.id!=='flQ')return;ui.fl={...ui.fl,q:ev.target.value,n:150};clearTimeout(flT);flT=setTimeout(()=>{const pos=ev.target.selectionStart;render(true);const q=$('#flQ');if(q){q.focus();try{q.setSelectionRange(pos,pos)}catch(e){}}},250)});

/* ---------- 3. 여러 건 등록 (수입 · 변동지출 · 고정지출 · 저축) ---------- */
const ML_T={in:'수입',var:'변동지출',fix:'고정지출',sav:'저축'};
let mlN=0;
function mlRow(t,o){o=o||{};const i=mlN++,cats=catList(t),pays=payChoices(t,true),df=S.payDef&&S.payDef[t],pay=o.pay!==undefined?o.pay:(df&&pays.some(p=>p.id===df)?df:(payChoices(t,false)[0]||{}).id||'');
  return`<div class="mlrow" data-i="${i}"><b class="xfno" aria-hidden="true"></b>
    <label><span>날짜</span><input type="date" name="date${i}" value="${esc(o.date||TODAY)}"></label>
    <label><span>${t==='sav'?'저축 상품':'카테고리'}</span><select name="cat${i}">${cats.map(c=>`<option value="${esc(c.id)}" ${c.id===o.cat?'selected':''}>${esc((c.icon?c.icon+' ':'')+c.name)}</option>`).join('')}</select></label>
    <label><span>${t==='in'?'출처 (회사·보낸 곳)':t==='sav'?'메모':'사용처'}</span><input name="place${i}" maxlength="60" value="${esc(o.place||'')}" placeholder="${t==='in'?'예: 회사, 캐시백':t==='sav'?'예: 12월 적금':'예: 편의점'}"></label>
    <label><span>${t==='in'?'입금 계좌':t==='sav'?'출금 계좌':'결제수단'}</span><select name="pay${i}"><option value="">선택 안 함</option>${pays.map(p=>`<option value="${esc(p.id)}" ${p.id===pay?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label><span>금액 (원)</span><input name="amt${i}" inputmode="numeric" value="${o.amt?fmtN(o.amt):''}" placeholder="0"></label>
    <div class="mlact"><button type="button" class="ghost" data-mldup aria-label="이 줄 복제" title="이 줄 복제">⧉</button><button type="button" class="ghost" data-mlrm aria-label="이 줄 지우기" title="이 줄 지우기">✕</button></div></div>`}
function openMulti(t){if(!ML_T[t])t='in';mlN=0;if(dlg.open){mgLeave('sheet');dlg.close()}
  openDrawer(`${ML_T[t]} 여러 건 등록`,`<form id="mlF" class="mlf" data-t="${t}" onsubmit="return false"><div class="seg mlty" role="group" aria-label="유형">${Object.entries(ML_T).map(([v,l])=>`<button type="button" data-mlty="${v}" aria-pressed="${v===t}">${l}</button>`).join('')}</div>
    <div id="mlRows">${[0,1,2].map(()=>mlRow(t)).join('')}</div><div class="acts" style="margin:6px 0 4px"><button type="button" data-mladd>+ 줄 추가</button><span class="sub" style="font-size:12.5px">⧉ 복제 · ✕ 지우기 · 빈 줄은 저장하지 않아요</span></div></form>
    <p class="note">${t==='in'?'급여·상여금·부수입·정산금·캐시백처럼 여러 건을 한 번에 넣을 수 있어요. ':''}저장하면 한 건씩 기록돼서, 나중에 각 기록을 눌러 따로 고칠 수 있어요.</p>`,`<button type="button" class="pri" data-mlsave>모두 저장</button>`);mlNum()}
function mlNum(){const R=$$('#mlRows .mlrow');R.forEach((r,i)=>{const n=r.querySelector('.xfno');if(n)n.textContent=R.length>1?String(i+1):'';r.querySelector('[data-mlrm]').hidden=R.length<2});const b=document.querySelector('#dFoot [data-mlsave]');if(b){const n=R.filter(r=>r.querySelector('[name^="amt"]').value.trim()).length;b.textContent=n?`${n}건 저장`:'모두 저장'}}
const mlVal=r=>Object.fromEntries([...r.querySelectorAll('[name]')].map(el=>[el.name.replace(/\d+$/,''),el.value]));
function mlAdd(after,o){const t=$('#mlF').dataset.t,R=$$('#mlRows .mlrow'),last=after||R[R.length-1],v=last?mlVal(last):{};
  const html=mlRow(t,o||{date:v.date,pay:v.pay,cat:v.cat});if(after)after.insertAdjacentHTML('afterend',html);else $('#mlRows').insertAdjacentHTML('beforeend',html);mlNum()}
function mlRowsFor(v){if(!$('#mlRows'))return;const ks=Object.keys(v).filter(k=>/^mlF\|amt\d+$/.test(k)).map(k=>+k.split('amt')[1]).sort((a,b)=>a-b);while($$('#mlRows .mlrow').length<ks.length)mlAdd(null,{});
  const R=$$('#mlRows .mlrow');R.forEach((r,j)=>{const i=ks[j];if(i===undefined)return;for(const el of r.querySelectorAll('[name]'))el.name=el.name.replace(/\d+$/,'')+'@'+i});R.forEach(r=>{for(const el of r.querySelectorAll('[name]'))el.name=el.name.replace('@','')});if(ks.length)mlN=Math.max(mlN,ks[ks.length-1]+1);setTimeout(mlNum,0)}
async function saveMulti(){const f=$('#mlF');if(!f)return;const t=f.dataset.t,R=$$('#mlRows .mlrow'),es=[];
  for(const[j,r]of R.entries()){const v=mlVal(r);if(!v.amt.trim()&&!v.place.trim())continue;const no=R.length>1?`${j+1}번째 줄: `:'';let amount=0;try{amount=calc(v.amt)||0}catch(e){amount=0}
    if(!amount){toast(no+'금액을 입력해 주세요.');r.querySelector('[name^="amt"]').focus();return}if(!v.cat){toast(no+(t==='sav'?'저축 상품':'카테고리')+'를 골라 주세요.');return}if(!v.date){toast(no+'날짜를 골라 주세요.');return}
    const p=S.pays.find(x=>x.id===v.pay);es.push({id:'e'+uid8(),date:v.date,type:t,cat:v.cat,pay:v.pay,place:v.place.trim(),amount,ex:false,...((t==='var'||t==='fix')&&p?{pm:pmByPay(p)}:{}),feel:'',tags:[],at:Date.now()+j})}
  if(!es.length){toast('기록할 내용을 입력해 주세요.');return}drw.close();
  try{for(const e of es)await putEntry(e);const d=es[0].date;if(d.slice(0,7)!==mkey()&&es.every(e=>e.date.slice(0,7)===d.slice(0,7))){Y=+d.slice(0,4);M=+d.slice(5,7)-1}render(true);okToast(`${ML_T[t]} ${es.length}건, 합계 ${won(es.reduce((a,e)=>a+e.amount,0))}을 기록했어요.`)}catch(er){fail(er)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-mlopen],[data-mladd],[data-mldup],[data-mlrm],[data-mlsave],[data-mlty]');if(!b)return;const d=b.dataset;
  if(d.mlopen!==undefined)openMulti(d.mlopen||(typeof sh!=='undefined'?sh.type:'in'));else if(d.mladd!==undefined)mlAdd();else if(d.mldup!==undefined){const r=b.closest('.mlrow'),v=mlVal(r);mlAdd(r,{date:v.date,cat:v.cat,place:v.place,pay:v.pay,amt:int(v.amt)})}
  else if(d.mlrm!==undefined){b.closest('.mlrow').remove();mlNum()}else if(d.mlsave!==undefined)saveMulti();
  else if(d.mlty){const has=$$('#mlRows [name^="amt"]').some(i=>i.value.trim());if(has&&d.mlty!==$('#mlF').dataset.t){toast('작성 중인 줄이 있어요. 저장하거나 비운 뒤 유형을 바꿔 주세요.');return}if(d.mlty!==$('#mlF').dataset.t){mgLeave('drawer');openMulti(d.mlty)}}});
document.addEventListener('input',ev=>{if(ev.target.closest&&ev.target.closest('#mlRows')&&/^amt/.test(ev.target.name||''))mlNum()});

/* ---------- 4. 저축 탭: 연간(1년) 저축 기록 ---------- */
/* 인출(음수) · 이자 · 계좌 간 저축 이체(이체 창에서 기록) · 정기 납입(고정 주기 상품) · 자유 저축 */
const svKind=e=>{if(e.amount<0)return'인출';if(/이자/.test(e.place||''))return'이자';if(e.acct||e.place==='계좌에서 저축')return'계좌 이체 저축';const a=S.cats.sav.find(x=>x.id===e.cat)||{};return a.cycle==='fixed'||a.kind==='installment'?'정기 납입':'자유 저축'};
function savYearCell(){const k=mkey(),y=ui.svy||k.slice(0,4),pr=ui.svp||'',mo=ui.svm||'',P=S.cats.sav.filter(a=>a.kind!=='legacy'&&(!a.hidden||savE(a.id).length)),YE=savE().filter(e=>!e.void&&e.date.startsWith(y));
  const L=YE.filter(e=>(!pr||e.cat===pr)&&(!mo||e.date.slice(5,7)===mo)).sort((a,b)=>b.date.localeCompare(a.date)||(b.at||0)-(a.at||0));
  const tot=f=>L.filter(f).reduce((t,e)=>t+e.amount,0),dep=tot(e=>e.amount>0&&svKind(e)!=='이자'),intr=tot(e=>svKind(e)==='이자'),wd=-tot(e=>e.amount<0);
  const ys=[...new Set([...savE().map(e=>e.date.slice(0,4)),k.slice(0,4)])].sort(),yi=ys.indexOf(y);
  const MON=Array.from({length:12},(_,i)=>pad(i+1)),mt=m=>YE.filter(e=>(!pr||e.cat===pr)&&e.date.slice(5,7)===m).reduce((t,e)=>t+e.amount,0),mx=Math.max(1,...MON.map(mt));
  return cell('s12',`${y}년 저축 기록 전체`,`<div class="acts xfbar"><div class="acts"><button type="button" class="ghost" data-svy="-1" aria-label="이전 해" ${yi<=0?'disabled':''}>‹</button><b class="num">${y}년</b><button type="button" class="ghost" data-svy="1" aria-label="다음 해" ${y>=String(new Date().getFullYear())?'disabled':''}>›</button>
      <select data-svp aria-label="저축 상품으로 거르기"><option value="">모든 상품</option>${P.map(a=>`<option value="${esc(a.id)}" ${a.id===pr?'selected':''}>${esc(a.name)}</option>`).join('')}</select>
      <select data-svm aria-label="월로 거르기"><option value="">1~12월 전체</option>${MON.map(m=>`<option value="${m}" ${m===mo?'selected':''}>${+m}월</option>`).join('')}</select></div>
      <div class="acts"><button type="button" data-svadd>+ 저축 기록</button><button type="button" class="pri" data-mlopen="sav">여러 건 등록</button></div></div>
    <div class="svmon" role="list" aria-label="월별 저축">${MON.map(m=>{const v=mt(m);return`<button type="button" role="listitem" class="svm ${m===mo?'on':''}" data-svmb="${m}" aria-pressed="${m===mo}" title="${+m}월 ${esc(won(v))}"><i style="height:${Math.max(3,Math.round(Math.max(0,v)/mx*44))}px"></i><span>${+m}</span></button>`}).join('')}</div>
    <p class="note" style="margin:8px 0">${L.length}건 · 납입 ${esc(won(dep))}${intr?` · 이자 ${esc(won(intr))}`:''}${wd?` · 인출 ${esc(won(wd))}`:''} · 순증가 ${esc(won(dep+intr-wd))} · 고치면 상품 잔액·목표 달성률·저축률·흐름요약에 바로 반영돼요</p>
    ${L.length?`<div class="scroll"><table class="stack xft svy"><thead><tr><th>날짜</th><th>구분</th><th>저축 상품</th><th>출금 계좌 · 메모</th><th class="r">금액</th></tr></thead><tbody>${L.map(e=>{const kd=svKind(e);return`<tr class="click" data-ed="${esc(e.id)}"><td class="nw">${dotD(e.date).slice(5)}</td><td><span class="chip ${kd==='인출'?'st-short':kd==='계좌 이체 저축'?'pmb-auto':kd==='정기 납입'?'st-done':''}">${kd}</span></td><td>${esc((S.cats.sav.find(a=>a.id===e.cat)||{}).name||'저축')}</td><td>${esc([flPay(e.pay)||acctName(e.acct)||'',e.place].filter(Boolean).join(' · '))}</td><td class="r nw num">${esc(won(e.amount))}</td></tr>`}).join('')}</tbody></table></div>`:emptyBox(pr||mo?'조건에 맞는 저축 기록이 없어요.':`${y}년에 기록한 저축이 없어요.`)}`,{en:'savings · full year'})}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-svy],[data-svadd],[data-svmb]');if(!b)return;const d=b.dataset;
  if(d.svy){const ys=[...new Set([...savE().map(e=>e.date.slice(0,4)),mkey().slice(0,4)])].sort(),y=ui.svy||mkey().slice(0,4),i=ys.indexOf(y)+(+d.svy),cy=String(new Date().getFullYear());let ny=ys[i]||String(+y+(+d.svy));if(ny>cy)return;ui.svy=ny;render(true)}
  else if(d.svadd!==undefined)openSheet({type:'sav',...(ui.svp?{cat:ui.svp}:{})});else if(d.svmb){ui.svm=ui.svm===d.svmb?'':d.svmb;render(true)}});
document.addEventListener('change',ev=>{const t=ev.target;if(!t.matches)return;if(t.matches('[data-svp]')){ui.svp=t.value;render(true)}else if(t.matches('[data-svm]')){ui.svm=t.value;render(true)}});

/* ---------- 5. 설정 5개 소분류 ---------- */
const SGRP=[['view','화면 · 메뉴',['tabs','ui']],['bud','예산 · 카테고리',['bud','catai','cats']],['acct','계좌 · 수단 · 저축',['pm','sav','mkt']],['due','마감 · 복지 · AI',['dues','wf','ai']],['data','데이터 · 계정',['imp','seed','verify','pw','fb']]];
const sgrpOf=key=>(SGRP.find(g=>g[2].includes(key))||SGRP[0])[0];
ui.sgrp=ui.sgrp||'view';
const setGroups=()=>`<nav class="sgrp" aria-label="설정 소분류">${SGRP.map(([v,l,ks])=>`<button type="button" data-sgrp="${v}" aria-pressed="${ui.sgrp===v}">${l}<small>${ks.filter(k=>k!=='pw'||window.SS_SB||window.SS_DEMO_PAGE).length}</small></button>`).join('')}</nav>`;
/* 다른 곳에서 특정 설정 카드로 보낼 때 그 소분류를 연다 */
function setGo(key){ui.sgrp=sgrpOf(key);ui.sq='';if(page!=='setup')location.hash='setup';else render(true);setTimeout(()=>{const el=document.querySelector(`[data-scard="${key}"]`);if(el)el.scrollIntoView({behavior:RM()?'auto':'smooth',block:'start'})},250)}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-sgrp]');if(!b)return;ui.sgrp=b.dataset.sgrp;if(ui.sq){ui.sq='';const q=$('#setQ');if(q)q.value=''}applySetFilter();const n=$('.sgrp');if(n)window.scrollTo({top:Math.max(0,n.getBoundingClientRect().top+scrollY-90),behavior:RM()?'auto':'smooth'})});

/* ---------- 6. 홈 위젯 · 금액 표기 · 시작 탭 · 밀도 ---------- */
const HW_DEF=[['week','주간 예산'],['glance','이번 달 한눈에'],['dues','마감 임박 알림'],['asset','순자산 요약'],['savgoal','저축 달성률'],['topvar','주요 변동지출'],['cards','카드 실적'],['welfare','회사 복지'],['ai','금융 비서 추천']];
const HW_N=Object.fromEntries(HW_DEF);
function normHome(a){const L=(Array.isArray(a)?a:[]).filter(x=>x&&HW_N[x.id]).map(x=>({id:x.id,on:x.on!==false})),ids=L.map(x=>x.id);for(const[id]of HW_DEF)if(!ids.includes(id))L.push({id,on:true});return L.filter((x,i)=>L.findIndex(y=>y.id===x.id)===i)}
const sizeCell=(html,cls)=>String(html||'').replace(/<section class="c s\d+ /,`<section class="c ${cls} `);
function homeDues(){const L=dueBell().slice(0,5);return cell('s6','마감 임박 알림',L.length?`<div class="minilist">${L.map(x=>`<div class="mini"><span>${esc(x.title)}<small class="sub" style="display:block">${esc(x.reason)}</small></span><span>${x.amount?esc(won(x.amount)):''}</span></div>`).join('')}</div>`:emptyBox('일주일 안에 다가오는 납부·복지 마감이 없어요.'),{en:'due soon',link:'expense'})}
function homeSavGoal(){const k=mkey(),G=savGoalInfo(k.slice(0,4),k),A=savAccts().filter(a=>!a.hidden&&!a.off).map(a=>accStat(a,k)).filter(x=>x.a.goal).slice(0,3);
  return cell('s6','저축 달성률',`${G.goal?`<div class="mini"><span>${G.y}년 저축 목표 ${esc(won(G.goal))}</span><span>${Math.round(G.p*100)}%</span></div>${bar(G.ytd,0,G.goal,'var(--a1d)','thick')}<p class="note">올해 ${esc(won(G.ytd))} 모았어요${G.need?` · 남은 달마다 ${esc(won(G.need))}씩`:''}</p>`:`<p class="note" style="margin:0">올해 저축 목표가 없어요. 저축 탭에서 정할 수 있어요.</p><p class="note">올해 모은 돈 ${esc(won(G.ytd))}</p>`}
    ${A.map(x=>`<div class="mini"><span>${esc(x.a.name)} <small class="sub">목표 ${esc(won(x.a.goal))}</small></span><span>${Math.round(x.goalP*100)}%</span></div>`).join('')}`,{en:'savings goal',link:'savings'})}
function homeTopVar(){const k=mkey(),ms=monthE().filter(e=>e.type==='var'),bc=Object.entries(byCat(ms,'var')).sort((a,b)=>b[1]-a[1]).slice(0,4),tp=topPlaces(inMonth(k),3),mx=Math.max(1,...bc.map(x=>x[1]));
  return cell('s6','주요 변동지출',bc.length?`${bc.map(([c,v])=>{const o=catOf('var',c);return`<div class="row" style="grid-template-columns:minmax(0,1fr) 1.2fr auto"><div class="nm">${esc((o.icon?o.icon+' ':'')+(o.name||'기타'))}</div>${bar(v,0,mx,'var(--a1d)','')}<div class="v num">${esc(won(v))}</div></div>`}).join('')}${tp.length?`<p class="note" style="margin-top:10px">많이 쓴 곳 <span class="vonly">변동지출만</span> ${tp.map(q=>`${esc(q.p)} ${esc(short(q.v))}`).join(' · ')}</p>`:''}`:emptyBox('이번 달 변동지출이 아직 없어요.'),{en:'top spending',link:'expense'})}
/* 요약 금액 축약(125만 원) · 금액 숨김 */
const wonShort=v=>{const a=Math.abs(v),s=v<0?'−':'';if(a>=1e8){const x=a/1e8;return`${s}${x>=10?Math.round(x).toLocaleString('ko-KR'):Math.round(x*10)/10}억 원`}if(a>=1e4){const x=a/1e4;return`${s}${x>=100?Math.round(x).toLocaleString('ko-KR'):Math.round(x*10)/10}만 원`}return`${s}${Math.round(a).toLocaleString('ko-KR')}원`};
function amtPost(){const sh_=S.ui.amt==='short',hid=hideAmt;if(!sh_&&!hid)return;for(const el of $$('#view .kv,#view .hnum')){const t=el.textContent.trim(),m=t.match(/^([−-]?)₩?([\d,]+)원?$/);if(!m||!/\d/.test(m[2]))continue;const v=(m[1]?-1:1)*+m[2].replace(/,/g,'');el.title=t;el.textContent=hid?'••••••원':wonShort(v)}}
let startHookDone=false;
function startHook(){if(startHookDone)return;startHookDone=true;const u=S.ui;if(u.hideOpen)hideAmt=true;
  if(!location.hash&&u.land&&u.land!=='home'&&PAGES[u.land]&&!navHidden(u.land)){location.hash=u.land;return true}}
/* 홈 위젯 편집기 (화면 및 개인화 카드 안) */
const homeEdHTML=()=>`<div class="hwed"><p class="h3s" style="margin:0 0 6px">홈 화면 블록 <small class="sub">⠿ 끌어서 순서 · 체크로 표시</small></p><ul class="hwl" id="hwList">${normHome(S.ui.home).map(x=>`<li data-hw="${x.id}"><button type="button" class="ghost ord dnd-h" aria-label="${esc(HW_N[x.id])} 끌어서 순서 바꾸기 (키보드 ↑↓)">⠿</button><label><input type="checkbox" data-hwon ${x.on?'checked':''}> ${esc(HW_N[x.id])}</label></li>`).join('')}</ul></div>`;
const homeRead=()=>$$('#hwList li').map(li=>({id:li.dataset.hw,on:li.querySelector('[data-hwon]').checked}));
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-setgo]');if(b)setGo(b.dataset.setgo)});
