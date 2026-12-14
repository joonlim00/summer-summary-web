
/* ================= 브랜드 · 개인화 ================= */
function normUI(u){u=u&&typeof u==='object'?u:{};const one=(v,a,d)=>a.includes(v)?v:d;
  return{name:String(u.name||'').slice(0,30)||BRAND.name,sub:String(u.sub??BRAND.sub).slice(0,40),profile:String(u.profile||'').slice(0,20),icons:one(u.icons,['emoji','line','none'],'emoji'),accent:one(u.accent,['page','green','coral','lavender','blue','butter'],'page'),
    anim:u.anim!==false,num:one(u.num,['m','l'],'m'),cur:one(u.cur,['원','₩'],'원'),start:one(u.start,['current','last'],'current'),theme:one(u.theme,['light','dark','system'],'light'),
    land:typeof u.land==='string'&&/^[a-z]{3,10}$/.test(u.land)?u.land:'home',amt:one(u.amt,['full','short'],'full'),hideOpen:u.hideOpen===true,dens:one(u.dens,['base','large','compact'],'base'),home:Array.isArray(u.home)?u.home.filter(x=>x&&typeof x.id==='string').map(x=>({id:x.id,on:x.on!==false})).slice(0,20):null}}
/* 메뉴 아이콘: Unicode 이모지(기기 기본 글꼴로 그려짐, 이미지 파일 없음) 또는 직접 그린 라인 아이콘(SVG) */
const LI=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const NAVI={home:{e:'🏠',n:'홈',l:LI('<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>')},income:{e:'💰',n:'수입',l:LI('<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>')},
  expense:{e:'🧾',n:'지출',l:LI('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>')},savings:{e:'🌱',n:'저축',l:LI('<path d="M12 21v-8M12 13C12 9 9 7 5 7c0 4 3 6 7 6zM12 11c0-4 3-6 7-6 0 4-3 6-7 6z"/>')},
  welfare:{e:'🎁',n:'회사 복지',l:LI('<path d="M4 9h16v4H4zM6 13v8h12v-8M12 9v12M12 9c-2-4-6-4-6-1.5S12 9 12 9zM12 9c2-4 6-4 6-1.5S12 9 12 9z"/>')},cards:{e:'💳',n:'카드 혜택',l:LI('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18M7 15h4"/>')},
  assistant:{e:'✨',n:'금융 비서',l:LI('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>')},assets:{e:'📈',n:'내 자산',l:LI('<path d="M4 20h16M6 16l4-5 4 3 5-7M15 7h4v4"/>')},
  setup:{e:'⚙️',n:'설정',l:LI('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>')}};
const NAVO=['home','income','expense','savings','welfare','cards','assistant','assets','setup'];
const ACC={green:['#B9D49A','#7FA77A'],coral:['#F0B0A2','#C36552'],lavender:['#C9BDEA','#8B79C9'],blue:['#B4C6DD','#6883A6'],butter:['#EAD9A2','#B89B4E']};
const navIcon=p=>{const m=S.ui.icons;return m==='none'?'':`<span class="ni ${m}" aria-hidden="true">${m==='line'?NAVI[p].l:NAVI[p].e}</span>`};
const pageTag=p=>`${S.ui.icons==='emoji'?NAVI[p].e+' ':''}${esc(navName(p))}`;
let uiKey='';
function applyUI(){const u=S.ui,h=document.documentElement,th=u.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):u.theme;
  h.dataset.theme=th;h.classList.toggle('noanim',!u.anim);h.classList.toggle('bignum',u.num==='l');h.classList.toggle('dens-l',u.dens==='large');h.classList.toggle('dens-c',u.dens==='compact');
  if(u.accent==='page'){h.style.removeProperty('--brand');h.style.removeProperty('--brandd')}else{h.style.setProperty('--brand',ACC[u.accent][0]);h.style.setProperty('--brandd',ACC[u.accent][1])}
  $$('.bName').forEach(e=>e.textContent=u.name);$$('.bSub').forEach(e=>{e.textContent=u.sub;e.hidden=!u.sub});document.title=u.name;
  const av=$('.avatar');av.textContent=(u.profile||'나').slice(0,1);av.setAttribute('aria-label',`${u.profile||'내'} 설정`);
  drawNav();const key=u.icons;if(key===uiKey)return;uiKey=key;
  /* 메뉴는 drawNav()가 그린다 (페이지(탭) 편집 설정 반영) */}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(S.ui.theme==='system')applyUI()});
function okToast(msg){toast(msg);const t=$('#toast');t.classList.remove('ok');void t.offsetWidth;t.classList.add('ok');setTimeout(()=>t.classList.remove('ok'),1800)}
function uiCell(){const u=S.ui,o=(v,l,c)=>`<option value="${v}" ${c===v?'selected':''}>${l}</option>`;
  return cell('s12','화면 및 개인화',`<form id="uiF" class="fg" onsubmit="return false">
    <label><span>대시보드 이름</span><input name="name" value="${esc(u.name)}" maxlength="30" placeholder="${BRAND.name}"></label><label><span>부제</span><input name="sub" value="${esc(u.sub)}" maxlength="40" placeholder="${BRAND.sub}"></label><label><span>프로필 이름</span><input name="profile" value="${esc(u.profile)}" maxlength="20" placeholder="나"></label>
    <label><span>메뉴 아이콘</span><select name="icons">${o('emoji','Unicode 이모지',u.icons)}${o('line','라인 아이콘',u.icons)}${o('none','표시 안 함',u.icons)}</select></label>
    <fieldset class="accf"><legend>포인트 컬러 (로고·선택된 메뉴)</legend><div class="accs">${[['page','페이지별 색','conic-gradient(#EAD9A2 0 25%,#E4907F 0 50%,#B9D49A 0 75%,#97ADC9 0)'],['green','새싹 그린',ACC.green[1]],['coral','코랄',ACC.coral[1]],['lavender','라벤더',ACC.lavender[1]],['blue','더스티 블루',ACC.blue[1]],['butter','버터',ACC.butter[1]]].map(([v,l,c])=>`<label class="accc" title="${l}"><input type="radio" name="accent" value="${v}" ${u.accent===v?'checked':''}><i style="background:${c}"></i><span>${l}</span></label>`).join('')}</div></fieldset>
    <label><span>저축 성장 시각화</span><select name="viz">${o('mountain','산 트래킹',S.savOpt.viz)}${o('sprout','새싹 키우기',S.savOpt.viz)}</select></label>
    <label><span>숫자 표시 크기</span><select name="num">${o('m','보통',u.num)}${o('l','크게',u.num)}</select></label><label><span>통화 단위</span><select name="cur">${o('원','12,000원',u.cur)}${o('₩','₩12,000',u.cur)}</select></label>
    <label><span>한 주의 시작 요일</span><select name="week"><option value="1" ${S.weekStart===1?'selected':''}>월요일</option><option value="0" ${S.weekStart===0?'selected':''}>일요일</option></select></label>
    <label><span>처음 열 때 보여줄 달</span><select name="start">${o('current','이번 달',u.start)}${o('last','지난달',u.start)}</select></label><label><span>화면 테마</span><select name="theme">${o('light','라이트 (기본 웜 크림)',u.theme)}${o('dark','다크',u.theme)}${o('system','시스템 설정 따라 자동',u.theme)}</select></label>
    <label><span>글자 크기 · 화면 밀도</span><select name="dens">${o('base','기본',u.dens)}${o('large','크게',u.dens)}${o('compact','컴팩트',u.dens)}</select></label>
    <label><span>첫 시작 페이지</span><select name="land">${navVis().map(p=>o(p,navName(p),u.land)).join('')}</select></label>
    <label><span>요약 카드 금액 표기</span><select name="amt">${o('full','정밀 · 1,250,000원',u.amt)}${o('short','축약 · 125만 원',u.amt)}</select></label>
    <label class="exrow" style="align-self:end"><input type="checkbox" name="hideOpen" ${u.hideOpen?'checked':''}> 앱 켤 때 금액 숨김(••••••원)</label>
    <label class="exrow" style="align-self:end"><input type="checkbox" name="anim" ${u.anim?'checked':''}> 화면 전환·숫자 애니메이션</label>${homeEdHTML()}</form>
    <div class="acts" style="margin-top:12px"><button type="button" class="pri" data-uisave>화면 설정 저장</button><span class="note">기기에서 '동작 줄이기'를 켜 두면 애니메이션은 자동으로 꺼져요. 설정은 계정마다 따로 저장돼요.</span></div>
    <details style="margin-top:12px"><summary class="note" style="cursor:pointer;min-height:30px">아이콘·글꼴 출처와 라이선스</summary><ul class="tlist"><li>메뉴 이모지: Unicode 표준 문자 — 이미지 파일 없이 기기 글꼴로 표시돼 기기마다 모양이 조금 달라요.</li><li>라인 아이콘·3D 일러스트·로고: 이 앱에서 직접 그린 SVG</li><li>글꼴: Manrope (SIL Open Font License 1.1), Pretendard (SIL Open Font License 1.1)</li></ul></details>`,{en:'display & personal'})}
async function saveUI(){if(guardDemo())return;const f=$('#uiF'),g=n=>f.elements[n].value;S={...S,ui:normUI({name:g('name').trim(),sub:g('sub').trim(),profile:g('profile').trim(),icons:g('icons'),accent:g('accent'),num:g('num'),cur:g('cur'),start:g('start'),theme:g('theme'),anim:f.elements.anim.checked,dens:g('dens'),land:g('land'),amt:g('amt'),hideOpen:f.elements.hideOpen.checked,home:homeRead()}),savOpt:{...S.savOpt,viz:g('viz')},weekStart:+g('week')};dirtySet=false;try{await saveS();render(true);okToast('화면 설정을 저장했어요.')}catch(e){fail(e)}}

/* ================= 월별 예산 관리 ================= */
const cloneBud=b=>normBud(JSON.parse(JSON.stringify(b||{})));
const BTY={var:'변동지출',fix:'고정지출',in:'예상 수입',sav:'월 저축 목표'};
function budRows(k){const actual=(ty,id)=>ty==='sav'?sum(savE(id).filter(e=>e.date.slice(0,7)===k)):sum(inMonth(k).filter(e=>e.type===ty&&e.cat===id));
  const list=ty=>ty==='sav'?S.cats.sav.filter(a=>a.kind!=='legacy'&&!a.hidden):S.cats[ty];return{actual,list}}
function budCell(){const k=ui.bk||mkey(),pk=shiftK(k,-1),b=budOf(k),pb=budOf(pk),t=ui.bt||'exp',{actual,list}=budRows(k),has=budHas(k),phas=budHas(pk);
  const val=(o,ty,id)=>o&&o[ty]&&o[ty][id]!==undefined?o[ty][id]:null;
  const row=(ty,c)=>{const pv=val(pb,ty,c.id),cv=val(b,ty,c.id);if(c.off&&cv===null&&pv===null)return'';return`<tr data-bty="${ty}" data-bid="${esc(c.id)}" class="${c.off?'offrow':''}"><td class="c"><input type="checkbox" data-bsel ${c.off?'':'checked'} aria-label="${esc(c.name)} 선택"></td><td>${c.icon?esc(c.icon)+' ':''}${esc(c.name)}${c.off?' <span class="note">사용 안 함</span>':''}</td><td class="r note">${pv===null?'—':esc(fmtN(pv)||'0')}</td><td class="r"><input data-bv inputmode="numeric" value="${cv===null?'':fmtN(cv)||'0'}" placeholder="설정 안 함" aria-label="${esc(c.name)} ${kShort(k)} ${ty==='in'?'예상 수입':ty==='sav'?'저축 목표':'예산'}"></td><td class="r note">${esc(fmtN(actual(ty,c.id))||'0')}</td></tr>`};
  const head=(a,c)=>`<thead><tr><th class="c">선택</th><th>${a}</th><th class="r">지난달 ${c} (${kShort(pk)})</th><th class="r">${kShort(k)} ${c}</th><th class="r">${kShort(k)} 실제</th></tr></thead>`;
  const pane=(id,inner)=>`<div data-bpane="${id}" ${t===id?'':'hidden'}>${inner}</div>`;
  const legacy=S.budLegacy&&Object.values(S.budLegacy.cats||{}).some(o=>Object.keys(o).length)?`<div class="bnote warn"><b>확인 필요 · 달이 정해지지 않은 이전 예산</b><p>예전에는 예산이 달 구분 없이 저장돼서 모든 달에 같은 값이 보였어요. 이 값(${Object.values(S.budLegacy.cats).reduce((n,o)=>n+Object.keys(o).length,0)}개 카테고리)은 백업해 두었고, 어느 달에도 자동으로 넣지 않았어요.</p><div class="acts"><button type="button" data-bleg="load">${kLabel(k)} 입력칸에 불러오기</button><button type="button" class="ghost" data-bleg="dismiss">확인했어요 · 숨기기</button></div></div>`:'';
  const conf=(S.budConflicts||[]).filter(c=>c.k===k).map(c=>`<div class="bnote warn"><b>${kLabel(k)} 예산이 두 개 있어요</b><p>${esc(c.bud.src||'이전 예산')}이 이미 저장된 예산과 겹쳐요. 하나를 골라 주세요.</p><div class="acts"><button type="button" data-bconf="keep">지금 예산 유지</button><button type="button" data-bconf="take">${esc(c.bud.src?'추천안':'이전 예산')}으로 교체</button></div></div>`).join('');
  return cell('s12','월별 예산 · 예상 수입 · 저축 목표',`<div class="bhead"><div class="mon bmon" role="group" aria-label="예산 월 선택"><button type="button" class="ic" data-bnav="-1" aria-label="이전 달">‹</button><input type="month" id="bkSel" value="${k}" aria-label="연도와 월"><button type="button" class="ic" data-bnav="1" aria-label="다음 달">›</button>${k!==CURK?'<button type="button" class="ghost today" data-bnav="0">이번 달로</button>':''}</div>
    <span class="chip ${has?'st-done':'st-none'}">${has?`✓ ${kLabel(k)} 예산 저장됨`:`${kLabel(k)} 미설정`}</span>${has&&b.src?`<span class="note">${esc(b.src)}</span>`:''}</div>
    ${legacy}${conf}
    ${has?'':`<div class="bempty"><p><b>${kShort(k)} 예산이 아직 설정되지 않았어요.</b> 지난달 값은 자동으로 넘어오지 않아요. 직접 입력하거나 지난달 예산을 복사해 다듬어 보세요.</p><div class="acts"><button type="button" class="pri" data-bset>이번 달 예산 설정</button><button type="button" data-bq="copy" ${phas?'':'disabled'}>${kShort(pk)} 예산을 ${kShort(k)}에 복사</button></div></div>`}
    <div class="acts" style="justify-content:space-between;margin:14px 0 10px"><div class="seg">${[['exp','지출 예산'],['in','예상 수입'],['sav','월 저축 목표']].map(([v,l])=>`<button type="button" data-bt="${v}" aria-pressed="${t===v}">${l}</button>`).join('')}</div>
      <div class="acts bquick"><span class="note">선택한 줄에 채우기</span>${phas?`<button type="button" data-bq="copy">지난달과 동일</button><button type="button" data-bq="m5">지난달 −5%</button><button type="button" data-bq="m10">지난달 −10%</button>`:''}<button type="button" data-bq="avg">최근 3개월 평균</button><button type="button" data-bq="rec" ${t==='exp'?'':'hidden'}>✦ 금융 비서 추천안</button></div></div>
    <div id="budT">${pane('exp',`<div class="scroll"><table class="ed bt">${head('변동지출 카테고리','예산')}<tbody>${list('var').map(c=>row('var',c)).join('')}</tbody></table></div><div class="scroll" style="margin-top:14px"><table class="ed bt">${head('고정지출 카테고리','예산')}<tbody>${list('fix').map(c=>row('fix',c)).join('')}${b&&b.fixTotal&&!Object.keys(b.fix).length?`<tr><td></td><td class="note" colspan="4">고정지출은 합계 ${won(b.fixTotal)}로만 저장돼 있어요 (금융 비서 추천안). 카테고리별로 입력하면 그 값으로 바뀌어요.</td></tr>`:''}</tbody></table></div>
      <div class="fg" style="margin-top:14px;max-width:760px"><label><span>${kShort(k)} 전체 지출 목표 (원) — 넣으면 주간·일일 예산의 기준, 비우면 카테고리 예산 합계</span><input id="bTotal" inputmode="numeric" value="${b&&b.total?fmtN(b.total):''}" placeholder="자동"></label><label><span>${kShort(k)} 주간 변동지출 목표 (원) — 비우면 월 예산을 날짜로 나눠요</span><input id="bWeekly" inputmode="numeric" value="${b&&b.weekly?fmtN(b.weekly):''}" placeholder="자동"></label></div>`)}
      ${pane('in',`<div class="scroll"><table class="ed bt">${head('수입 카테고리','예상 수입')}<tbody>${list('in').map(c=>row('in',c)).join('')}</tbody></table></div>`)}
      ${pane('sav',`<div class="scroll"><table class="ed bt">${head('저축 상품','저축 목표')}<tbody>${list('sav').map(c=>row('sav',c)).join('')}</tbody></table></div>`)}</div>
    <div class="acts" style="margin-top:14px"><button type="button" class="pri" data-bsave>${kLabel(k)} 예산 저장</button>${has?`<button type="button" class="ghost" data-bclear>이 달 예산 지우기</button>`:''}<span class="note" id="bNote">${ui.budDirty?'저장하지 않은 변경이 있어요':'다른 달 예산은 바뀌지 않아요'}</span></div>`,{en:'monthly budgets',cls:'budc'})}
function budSource(mode){const k=ui.bk||mkey(),pk=shiftK(k,-1),pb=budOf(pk),A=avg3(k),r1=v=>Math.round(v/1000)*1000,out={var:{},fix:{},in:{},sav:{}};
  const fromPrev=f=>{if(!pb)return;for(const t of['var','fix','in','sav'])for(const[id,v]of Object.entries(pb[t]))out[t][id]=f(v)};
  if(mode==='copy')fromPrev(v=>v);else if(mode==='m5')fromPrev(v=>r1(v*.95));else if(mode==='m10')fromPrev(v=>r1(v*.9));
  else if(mode==='avg'||mode==='save'||mode==='relax'){const f=mode==='save'?.9:mode==='relax'?1.05:1;for(const t of['var','fix','in'])for(const c of S.cats[t]){const v=A.cat[`${t}:${c.id}`];if(v)out[t][c.id]=r1(t==='var'?v*f:v)}
    const ks=[1,2,3].map(i=>shiftK(k,-i));for(const a of S.cats.sav){const v=ks.reduce((s_,q)=>s_+sum(savE(a.id).filter(e=>e.date.slice(0,7)===q)),0)/3;if(v)out.sav[a.id]=r1(v)}}
  else if(mode==='rec'){const P=buildPlan(pk);for(const x of P.cats)if(x.rec>0)out.var[x.id]=x.rec;for(const c of S.cats.fix){const v=A.cat[`fix:${c.id}`];if(v)out.fix[c.id]=r1(v)}}
  else if(mode==='income'){const inc=budSum(k,'in')||A.in,sv=budSum(k,'sav')||A.sav,fx={};for(const c of S.cats.fix){const v=A.cat[`fix:${c.id}`];if(v)fx[c.id]=r1(v)}const room=Math.max(0,inc-sv-Object.values(fx).reduce((a,b)=>a+b,0)),base=S.cats.var.filter(c=>!c.off).map(c=>[c.id,A.cat[`var:${c.id}`]||0]),tot=base.reduce((a,x)=>a+x[1],0);
    out.fix=fx;for(const[id,v]of base)if(tot&&v)out.var[id]=r1(room*v/tot)}
  return out}
function fillBud(src,onlyEmpty){const rows=$$('#budT tr[data-bid]');let n=0;for(const r of rows){if(!r.querySelector('[data-bsel]').checked)continue;const v=(src[r.dataset.bty]||{})[r.dataset.bid];if(v===undefined)continue;const i=r.querySelector('[data-bv]');if(onlyEmpty&&i.value.trim()!=='')continue;i.value=fmtN(v)||'0';n++}
  ui.budDirty=true;dirtySet=true;const no=$('#bNote');if(no)no.textContent=`${n}칸을 채웠어요. 확인한 뒤 저장해 주세요.`;return n}
function quickBud(mode){const src=budSource(mode),lab={copy:'지난달 예산 복사',m5:'지난달 −5%',m10:'지난달 −10%',avg:'최근 3개월 평균',rec:'금융 비서 추천안',income:'예상 수입 기준',save:'절약형',relax:'여유형'}[mode];ui.budSrc=`${lab}로 채운 뒤 저장`;
  if(mode!=='copy'&&mode!=='m5'&&mode!=='m10'){ui.bt='exp';$$('[data-bpane]').forEach(p=>p.hidden=p.dataset.bpane!=='exp');$$('[data-bt]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.bt==='exp'))}
  const clash=$$('#budT tr[data-bid]').filter(r=>r.querySelector('[data-bsel]').checked&&r.querySelector('[data-bv]').value.trim()!==''&&(src[r.dataset.bty]||{})[r.dataset.bid]!==undefined&&int(r.querySelector('[data-bv]').value)!==(src[r.dataset.bty]||{})[r.dataset.bid]).length;
  if(clash){ui._fill=src;openDrawer('이미 입력된 값이 있어요',`<p>${clash}개 칸에 이미 값이 있어요. ${lab} 값으로 덮어쓸까요? 저장하기 전까지는 실제 예산이 바뀌지 않아요.</p>`,`<button type="button" data-dclose>취소</button><button type="button" data-bfill="empty">빈 칸만 채우기</button><button type="button" class="pri" data-bfill="all">덮어쓰기</button>`);return}
  const n=fillBud(src,false);if(!n)toast(mode.startsWith('m')||mode==='copy'?'지난달 예산이 없어요.':'채울 값이 없어요. 기록이 더 쌓이면 계산할 수 있어요.')}
async function saveBud(){const k=ui.bk||mkey(),o={var:{},fix:{},in:{},sav:{}};for(const r of $$('#budT tr[data-bid]')){const v=r.querySelector('[data-bv]').value.trim();if(v!=='')o[r.dataset.bty][r.dataset.bid]=int(v)}
  const tot=int(($('#bTotal')||{}).value||''),wk=int(($('#bWeekly')||{}).value||''),old=budOf(k),m=mo(k);const any=Object.values(o).some(x=>Object.keys(x).length)||tot||wk;
  m.bud=any?normBud({...o,total:tot||null,weekly:wk||null,fixTotal:!Object.keys(o.fix).length&&old?old.fixTotal:null,src:ui.budSrc||(old&&old.src&&!ui.budDirty?old.src:'직접 설정'),at:Date.now()}):null;
  ui.budDirty=false;ui.budSrc=null;dirtySet=false;saveMonth(k,true);render(true);okToast(any?`${kLabel(k)} 예산을 저장했어요. 다른 달은 그대로예요.`:`${kLabel(k)} 예산을 비웠어요.`)}
function goBudMonth(k){ui.bk=k;ui.budDirty=false;ui.budSrc=null;dirtySet=false;unDirty('bud');render(true);const c=$('.budc');if(c)c.scrollIntoView({block:'start'})}
function askMove(k){if(!ui.budDirty){goBudMonth(k);return}ui._bkTo=k;openDrawer('저장하지 않은 변경이 있어요',`<p>${kLabel(ui.bk||mkey())} 예산에 저장하지 않은 변경이 있어요. ${kLabel(k)}(으)로 이동할까요?</p>`,`<button type="button" data-dclose>취소</button><button type="button" data-bmove="discard">저장하지 않고 이동</button><button type="button" class="pri" data-bmove="save">저장하고 이동</button>`)}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-bnav],[data-bt],[data-bq],[data-bset],[data-bsave],[data-bclear],[data-bclear2],[data-bfill],[data-bmove],[data-bleg],[data-bconf],[data-budgo],[data-uisave],[data-dclose]');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset,k=ui.bk||mkey();
  if(d.dclose!==undefined){drw.close();return}
  if(d.bnav!==undefined){askMove(d.bnav==='0'?CURK:shiftK(k,+d.bnav));return}
  if(d.bt){ui.bt=d.bt;$$('[data-bpane]').forEach(p=>p.hidden=p.dataset.bpane!==d.bt);$$('[data-bt]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.bt===d.bt));const r=$('[data-bq="rec"]');if(r)r.hidden=d.bt!=='exp';return}
  if(d.bq){quickBud(d.bq);return}
  if(d.bset!==undefined){const i=$('#budT [data-bpane]:not([hidden]) [data-bv]');if(i)i.focus();return}
  if(d.bsave!==undefined){if(guardDemo())return;saveBud();return}
  if(d.bclear!==undefined){openDrawer(`${kLabel(k)} 예산 지우기`,`<p>${kLabel(k)}의 지출 예산·예상 수입·저축 목표를 모두 지울까요? 다른 달 예산은 그대로예요.</p>`,`<button type="button" data-dclose>취소</button><button type="button" class="pri" data-bclear2>지우기</button>`);return}
  if(d.bclear2!==undefined){if(guardDemo())return;drw.close();mo(k).bud=null;saveMonth(k,true);render(true);toast(`${kLabel(k)} 예산을 지웠어요.`);return}
  if(d.bfill){drw.close();fillBud(ui._fill||{},d.bfill==='empty');return}
  if(d.bmove){drw.close();const to=ui._bkTo;if(d.bmove==='save'){if(guardDemo())return;saveBud().then(()=>goBudMonth(to))}else goBudMonth(to);return}
  if(d.bleg==='load'){const L=S.budLegacy||{cats:{}};fillBud({var:L.cats.var||{},fix:L.cats.fix||{},in:L.cats.in||{},sav:{}},false);ui.budSrc='이전(달 미지정) 예산을 불러와 저장';return}
  if(d.bleg==='dismiss'){if(guardDemo())return;S={...S,budLegacy:null};saveS().then(()=>{render(true);toast('확인했어요. 이전 예산은 백업에 남아 있어요.')}).catch(fail);return}
  if(d.bconf){if(guardDemo())return;const c=(S.budConflicts||[]).find(x=>x.k===k);if(c&&d.bconf==='take'){mo(k).bud=normBud(c.bud);saveMonth(k,true)}S={...S,budConflicts:(S.budConflicts||[]).filter(x=>x.k!==k)};saveS().then(()=>render(true)).catch(fail);return}
  if(d.budgo){ui.bk=d.bk||mkey();ui.bt='exp';ui._pending=d.budgo==='set'?null:d.budgo;ui.sgrp='bud';ui.sq='';if(page==='setup')render(true);else location.hash='#setup';setTimeout(()=>{const c=$('.budc');if(c)c.scrollIntoView({block:'start'});if(ui._pending){const m=ui._pending;ui._pending=null;quickBud(m)}else{const i=$('#budT [data-bv]');if(i)i.focus()}},page==='setup'?60:520);return}
  if(d.uisave!==undefined){saveUI();return}});
document.addEventListener('change',ev=>{const t=ev.target;if(t.id==='bkSel'&&/^\d{4}-\d\d$/.test(t.value)){askMove(t.value);return}});
$('#view').addEventListener('input',e=>{if(e.target.closest('#budT,#bTotal,#bWeekly')||e.target.id==='bTotal'||e.target.id==='bWeekly'){ui.budDirty=true;dirtySet=true;const n=$('#bNote');if(n)n.textContent='저장하지 않은 변경이 있어요'}if(e.target.closest('#uiF'))dirtySet=true});
/* 예산이 없는 달에 보여줄 안내 (홈·지출·금융 비서) */
const budEmpty=(k,full)=>`<div class="bempty"><p><b>${kShort(k)} 예산이 아직 설정되지 않았어요.</b> 다른 달 예산을 대신 쓰지 않아요.</p><div class="acts"><button type="button" class="pri" data-budgo="set" data-bk="${k}">이번 달 예산 설정</button>${budHas(shiftK(k,-1))?`<button type="button" data-budgo="copy" data-bk="${k}">지난달 예산 복사</button>`:''}${full?`<button type="button" data-budgo="avg" data-bk="${k}">최근 3개월 평균으로</button><button type="button" data-budgo="income" data-bk="${k}">예상 수입 기준</button><button type="button" data-budgo="save" data-bk="${k}">절약형</button><button type="button" data-budgo="relax" data-bk="${k}">여유형</button>`:''}</div>${full?'<p class="note" style="margin:8px 0 0">어떤 방법이든 값을 채워 보여 드리고, 저장은 직접 확인한 뒤에 해요.</p>':''}</div>`;

/* ================= 마이그레이션: 달 구분 없던 예산 ================= */
let mig6ing=false;
async function maybeMigrate6(){if(mig6ing||demo||!loaded||!sReady||!eReady||!mReady||!S.mig5||S.mig6)return;mig6ing=true;
  try{const cats={};let n=0;for(const t of TO){cats[t]={};for(const c of S.cats[t])if(c.budget>0){cats[t][c.id]=c.budget;n++}}
    const backup={at:Date.now(),cats,total:S.total||0,weekly:S.weekly||0},moved=[],conflicts=[];
    for(const[k,m]of Object.entries(MO)){const p=m.plan;if(!p||!(p.var>0||p.fix>0||Object.keys(p.limits||{}).length))continue;const to=shiftK(k,1),src={var:{...(p.limits||{})},fix:{},in:{},sav:{},fixTotal:p.fix||null,src:`금융 비서 추천안 (${kShort(k)}에 ${kShort(to)} 예산으로 적용)`,at:m.saved||Date.now()};
      if(budHas(to))conflicts.push({k:to,from:k,bud:src});else{mo(to).bud=normBud(src);saveMonth(to,true);moved.push({from:k,to,cats:Object.keys(p.limits||{}).length})}}
    S={...S,budBackup:backup,budLegacy:n||backup.total||backup.weekly?backup:null,budConflicts:conflicts,mig6:true,migLog6:{at:Date.now(),moved,legacy:n,conflicts:conflicts.length}};await saveS();
    setTimeout(maybeMigrate7,0);if(moved.length||n)toast(`예산을 달별로 나눴어요.${moved.map(x=>` ${kShort(x.from)}에 적용한 추천안 → ${kShort(x.to)} 예산.`).join('')}${n?` 달이 정해지지 않은 예산 ${n}개는 설정에서 확인해 주세요.`:''}`);render()}catch(e){console.error(e)}finally{mig6ing=false}}

/* ================= 월별 예산 테스트 (가상 데이터) ================= */
function budTests(){const R=[],T=(n,c)=>R.push({name:n,ok:!!c}),keep={MO,demo,S};
  try{demo=false;MO={};MO['2026-11']=normMo({bud:{var:{v2:400000},in:{i1:3000000}}});
    T('11월 식비 예산을 저장해도 12월 예산이 생기지 않음',budOf('2026-12')===null&&limOf('var','v2','2026-12')===0&&!budHas('2026-12'));
    T('예산 없는 달은 미설정(0)으로 계산',gTotK('2026-12')===0&&gVarK('2026-12')===0);
    mo('2026-12').bud=cloneBud(budOf('2026-11'));T('지난달 복사 후 서로 다른 레코드',budOf('2026-12')!==budOf('2026-11')&&budOf('2026-12').var!==budOf('2026-11').var);
    mo('2026-12').bud.var.v2=350000;T('12월을 바꿔도 11월은 그대로',limOf('var','v2','2026-11')===400000&&limOf('var','v2','2026-12')===350000);
    mo('2025-12').bud=normBud({var:{v2:200000}});T('연도가 달라도 같은 월끼리 충돌 없음',limOf('var','v2','2025-12')===200000&&limOf('var','v2','2026-12')===350000);
    T('예상 수입은 지출 예산과 섞이지 않음',gVarK('2026-11')===400000&&budSum('2026-11','in')===3000000&&gTotK('2026-11')===400000);
    T('지출 기록이 없어도 예산과 실제 지출은 분리',st(inMonth('2026-11')).exp>=0&&budSum('2026-11','var')===400000);
    T('주간 목표도 달마다 따로',(mo('2026-11').bud.weekly=70000,weeklyOf('2026-11')===70000&&weeklyOf('2026-12')===0));
    /* 전체 지출 목표 우선 (기록이 없는 먼 달로 확인) */
    MO['2031-03']=normMo({bud:{total:930000}});
    T('전체 지출 목표만 있어도 주간 예산 기준이 생김',varBaseK('2031-03').v===930000&&varBaseK('2031-03').from==='total');
    {const P=weekPlan('2031-03');T('전체 지출 목표만 있을 때 주별 예산이 0보다 큼',P.base===930000&&P.W.length>=4&&P.W.every(w=>w.budget>0)&&Math.round(P.W.reduce((a,w)=>a+w.budget,0))===930000)}
    MO['2031-04']=normMo({bud:{total:900000,var:{v2:100000}}});
    T('카테고리 예산이 있어도 전체 지출 목표가 우선',varBaseK('2031-04').v===900000);
    MO['2031-05']=normMo({bud:{total:900000,fix:{f1:300000}}});
    T('고정지출 예산 몫은 빼고 변동지출 기준을 계산',varBaseK('2031-05').v===600000&&varBaseK('2031-05').fix===300000);
    MO['2031-06']=normMo({bud:{var:{v2:400000,v3:100000}}});
    T('전체 지출 목표가 비면 카테고리 예산 합계로',varBaseK('2031-06').v===500000&&varBaseK('2031-06').from==='cats');
    MO['2031-07']=normMo({bud:{total:0,var:{v2:250000}}});
    T('전체 지출 목표가 0원이면 카테고리 예산 합계로',varBaseK('2031-07').v===250000&&varBaseK('2031-07').from==='cats');
    MO['2031-08']=normMo({bud:{total:300000,fix:{f1:500000}}});
    T('고정 예산이 전체 목표보다 크면 0원 (음수 없음)',varBaseK('2031-08').v===0);
  }catch(e){T('테스트 실행 오류: '+e,false)}finally{MO=keep.MO;demo=keep.demo;S=keep.S}return R}
