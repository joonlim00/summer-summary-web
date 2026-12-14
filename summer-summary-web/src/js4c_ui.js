
/* ================= card drawer =================
   카드 정보 폼(#cardF, 필드명 c_*)과 혜택 폼(#benF, 필드명 b_*)을 완전히 분리했다. 혜택은 cardId 로만 부모 카드에 연결된다. */
const benLine=b=>[BKIND[b.kind]||'기타',b.kind==='fixed'&&b.amount?`${won(b.amount)} 할인`:b.amount?`${won(b.amount)}`:'',b.rate?`${b.rate}%`:'',b.minSpend!==null?`전월 실적 ${won(b.minSpend)}`:'실적 조건 없음',b.cap!==null?`${CAPL[b.capPer]||'월'} 한도 ${won(b.cap)}`:'',b.count?`${CNTL[b.count.per]||'월'} ${b.count.n}회`:'',b.channel?CHL[b.channel]:''].filter(Boolean).join(' · ');
function openCard(id,flash){const k=mkey(),isNew=id==='new',c=isNew?normPay({id:'k'+uid8(),name:'',kind:'card',ctype:'',benefits:[]}):S.pays.find(p=>p.id===id&&p.kind==='card');if(!c){toast(CE.missing);return}const x=isNew?null:cardInfo(c,k),lg=cbOf(k,c.id);
  const exOpts=['fix','var'].map(t=>`<div class="note" style="grid-column:1/-1;margin-top:6px">${TY[t].n}</div>`+S.cats[t].map(q=>`<label style="display:flex;gap:8px;align-items:center;font-size:14px;min-height:30px"><input type="checkbox" name="c_ex" value="${t}:${esc(q.id)}" ${c.excl.includes(t+':'+q.id)?'checked':''}>${esc(q.name)}</label>`).join('')).join('');
  let b=flash?`<p class="bflash" role="status">✓ ${esc(flash)}</p>`:'';if(x)b+=`<div class="fg" style="margin-bottom:14px">${kpi('이번 달 사용',won(x.total),`실적 인정 ${won(x.u)}`)}${kpi('예상 할인·캐시백',x.estLo===x.estHi?won(x.estLo):`${won(x.estLo)}~${won(x.estHi)}`,x.unknownCap?'한도 확인 필요':'')}</div>`;
  b+=cpBoxHTML('card',c.id);
  b+=`<h3 class="h3s" style="margin-top:0">카드 정보</h3><form id="cardF" data-card="${esc(c.id)}" onsubmit="return false"><div class="fg"><label class="wide"><span>카드명</span><input name="c_name" value="${esc(c.name)}" maxlength="30" placeholder="예: 생활비 카드"></label>
    <label><span>카드 종류</span><select name="c_ctype"><option value="check" ${c.ctype==='check'?'selected':''}>체크카드</option><option value="credit" ${c.ctype==='credit'?'selected':''}>신용카드</option><option value="" ${c.ctype===''?'selected':''}>확인 필요</option></select></label><label><span>카드사</span><input name="c_issuer" value="${esc(c.issuer)}" maxlength="30"></label>
    <label><span>카드 결제일 (신용카드, 매월)</span><input name="c_billDay" inputmode="numeric" maxlength="2" value="${c.billDay||''}" placeholder="예: 14"></label><label><span>결제 계좌</span><select name="c_acct"><option value="">선택 안 함</option>${S.pays.filter(q=>q.kind==='bank'&&!q.off).map(q=>`<option value="${esc(q.id)}" ${q.id===c.acct?'selected':''}>${esc(q.name)}</option>`).join('')}</select></label>
    <label class="wide"><span>부가 설명</span><input name="c_desc" value="${esc(c.desc)}" maxlength="80"></label>
    <details class="wide"><summary style="cursor:pointer;font-size:14px;min-height:32px">실적 제외 카테고리 (${c.excl.length}개)</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 10px">${exOpts}</div></details></div></form>
    <h3 class="h3s">혜택 ${c.benefits.length?`${c.benefits.length}개`:''}</h3>
    ${isNew?'<p class="note">카드를 먼저 저장하면 혜택을 추가할 수 있어요.</p>':`<div class="benlist">${c.benefits.map(q=>{const B=x&&x.B.find(z=>z.b.id===q.id);return`<div class="benrow"><div><b>${esc(q.name)}</b> ${B?bChip(B.s):''}<small class="sub">${esc(benLine(q))}${q.cond?` · ${esc(q.cond)}`:''}</small>${q.check.length?`<div class="wb">${q.check.map(t=>chkBadge(t)).join(' ')}</div>`:''}</div><div class="acts"><button type="button" class="ghost" data-benedit="${esc(q.id)}" data-cid="${esc(c.id)}">수정</button><button type="button" class="ghost" data-bendel="${esc(q.id)}" data-cid="${esc(c.id)}">삭제</button></div></div>`}).join('')||'<p class="note">아직 등록된 혜택이 없어요.</p>'}</div><button type="button" data-benadd="${esc(c.id)}">+ 혜택 추가</button>`}
    ${isNew?'':`<h3 class="h3s">${kLabel(k)} 실제 혜택 기록</h3><form id="cbF" class="fg" onsubmit="return false"><label><span>실제 적립된 캐시백 (원)</span><input name="cb_actual" inputmode="numeric" value="${lg.actual===null?'':fmtN(lg.actual)}" placeholder="미입력"></label><label><span>할인받은 금액 (원)</span><input name="cb_discount" inputmode="numeric" value="${lg.discount===null?'':fmtN(lg.discount)}" placeholder="미입력"></label>
    ${c.benefits.filter(q=>q.count).map(q=>`<label><span>${esc(q.name)} 이번 달 이용 횟수${q.match?` (자동 ${usesOf({...c,benefits:[]},{...q,id:'__'},k)}회)`:''}</span><input name="use_${esc(q.id)}" inputmode="numeric" value="${lg.uses[q.id]??''}" placeholder="${q.match?'자동':'0'}"></label>`).join('')}</form>`}`;
  if(x){const six=sixK(k);b+=`<h3 class="h3s">월별 실적과 혜택</h3><div class="scroll"><table><thead><tr><th>월</th><th class="r">사용</th><th class="r">실적 인정</th>${c.benefits.filter(q=>q.minSpend!==null).map(q=>`<th class="c">${esc(q.name)}</th>`).join('')}<th class="r">적립·할인</th></tr></thead><tbody>${six.slice().reverse().map(q=>{const y=cardInfo(c,q);return`<tr><td class="nw">${kShort(q)}</td><td class="r">${esc(fmtN(y.total)||'0')}</td><td class="r">${esc(fmtN(y.u)||'0')}</td>${y.B.filter(B=>B.ms!==null).map(B=>`<td class="c">${B.u>=B.ms?'✓ 달성':'—'}</td>`).join('')}<td class="r">${y.actual===null&&y.discount===null?'—':esc(fmtN((y.actual||0)+(y.discount||0)))}</td></tr>`}).join('')}</tbody></table></div>`}
  openDrawer(isNew?'카드 등록':c.name,b,`${isNew?'':'<button type="button" data-delcard="'+esc(c.id)+'">카드 삭제</button>'}<button type="button" class="pri" data-savecard="${esc(c.id)}" data-new="${isNew?1:''}">${isNew?'카드 등록':'카드 정보 저장'}</button>`)}
let cardSaving=false;
async function saveCard(id,isNew){if(guardDemo()||cardSaving)return;const f=$('#cardF');if(!f||f.dataset.card!==id){toast(CE.missing);return}const g=n=>f.elements[n].value,k=mkey(),d={id,name:g('c_name').trim()};
  const err=isNew?createCardSchema(d):updateCardSchema(S,d);if(err){toast(err);f.elements.c_name.focus();return}
  const old=S.pays.find(p=>p.id===id)||{},addB=cpPending(id,old.benefits),c=normPay({...old,id,kind:'card',name:d.name,ctype:g('c_ctype'),billDay:int(g('c_billDay'))||null,acct:g('c_acct'),issuer:g('c_issuer').trim(),desc:g('c_desc').trim(),benefits:[...(old.benefits||[]),...addB],excl:[...f.querySelectorAll('[name=c_ex]:checked')].map(i=>i.value)});
  const prevS=S;S={...S,pays:S.pays.some(p=>p.id===id)?S.pays.map(p=>p.id===id?c:p):[...S.pays,c]};if(isNew)S=ensureGroups(S,id,'card');
  const cf=$('#cbF');if(cf){const m=mo(k),u={};for(const q of c.benefits){const el=cf.elements['use_'+q.id];if(el&&el.value.trim()!=='')u[q.id]=int(el.value)}const a=cf.elements.cb_actual.value,dd=cf.elements.cb_discount.value;
    if(a.trim()!==''||dd.trim()!==''||Object.keys(u).length||m.cb[id]){m.cb[id]={actual:a.trim()===''?null:int(a),discount:dd.trim()===''?null:int(dd),uses:u};saveMonth(k,true)}}
  cardSaving=true;try{await saveS();if(addB.length)CP.res=null;if(isNew||addB.length)openCard(id,addB.length?`카드를 저장하고 혜택 ${addB.length}개를 함께 추가했어요. 내용을 한 번 확인해 주세요.`:'카드를 등록했어요. 이제 혜택을 추가할 수 있어요.');else{drw.close();toast('카드 정보를 저장했어요.')}}catch(e){S=prevS;fail(e)}finally{cardSaving=false}}
/* ---- 혜택 추가·수정 폼: cardId만 받는다. 카드명은 읽기 전용 안내로만 보인다. ---- */
const BSHOW={fixed:['amount','cap','count'],percent:['rate','cap','count'],rate:['amount','rate','cap'],point:['amount','rate','cap'],member:['count'],free:['count'],other:['amount','rate','cap','count']};
function openBenefit(cardId,benId,pre){const c=S.pays.find(p=>p.id===cardId&&p.kind==='card');if(!cardId){toast(CE.noId);return}if(!c){toast(CE.missing);return}
  const ex=benId?c.benefits.find(q=>q.id===benId):null;if(benId&&!ex){toast(CE.noBen);return}const q=pre||ex||normBen({name:'',kind:'fixed'}),mode=ex?'update':'create',bid=ex?ex.id:'b'+uid8();
  const lim=q.cap!==null&&q.cap!==undefined?({year:'yearly',day:'daily',once:'peruse'}[q.capPer]||'monthly'):q.check&&q.check.includes('한도')?'unknown':q.count?'count':'monthly';
  const ck=t=>(q.check||[]).includes(t)?'checked':'',other=(q.check||[]).filter(t=>!['한도','실적 조건','상세 조건'].includes(t)).join(', ');
  openDrawer(mode==='create'?'혜택 추가':'혜택 수정',`<p class="benctx">혜택을 ${mode==='create'?'추가할':'수정할'} 카드: <b>${esc(c.name)}</b></p>${cpBoxHTML('ben',c.id)}
    <form id="benF" class="fg" data-card="${esc(c.id)}" data-bid="${esc(bid)}" data-mode="${mode}" onsubmit="return false">
    <label class="wide"><span>혜택명 *</span><input name="b_name" value="${esc(q.name)}" maxlength="40" placeholder="예: 커피 전문점 할인"></label>
    <label><span>혜택 유형 *</span><select name="b_kind">${Object.entries(BKIND).map(([v,l])=>`<option value="${v}" ${q.kind===v?'selected':''}>${l}</option>`).join('')}</select></label>
    <label data-f="amount"><span>할인·적립 금액 (원)</span><input name="b_amount" inputmode="numeric" value="${q.amount===null||q.amount===undefined?'':fmtN(q.amount)}" placeholder="—"></label>
    <label data-f="rate"><span>할인·적립 비율 (%)</span><input name="b_rate" inputmode="decimal" value="${q.rate??''}" placeholder="—"></label>
    <label><span>전월 실적 기준 (원) — 비우면 조건 없음</span><input name="b_min" inputmode="numeric" value="${q.minSpend===null||q.minSpend===undefined?'':fmtN(q.minSpend)}" placeholder="조건 없음"></label>
    <label data-f="cap"><span>한도 기준</span><select name="b_lim"><option value="monthly" ${lim==='monthly'?'selected':''}>월간 한도</option><option value="daily" ${lim==='daily'?'selected':''}>일 한도</option><option value="peruse" ${lim==='peruse'?'selected':''}>건당(1회) 한도</option><option value="yearly" ${lim==='yearly'?'selected':''}>연간 한도</option><option value="count" ${lim==='count'?'selected':''}>이용 횟수만</option><option value="unknown" ${lim==='unknown'?'selected':''}>한도 확인 필요</option></select></label>
    <label data-f="cap"><span>최대 할인·적립 한도 (원)</span><input name="b_cap" inputmode="numeric" value="${q.cap===null||q.cap===undefined?'':fmtN(q.cap)}" placeholder="모르면 비워 두세요"></label>
    <label data-f="count"><span>이용 횟수 제한</span><span class="acts" style="flex-wrap:nowrap"><input name="b_cn" inputmode="numeric" value="${q.count?q.count.n:''}" placeholder="—" style="width:76px"><select name="b_cper"><option value="day" ${q.count&&q.count.per==='day'?'selected':''}>일</option><option value="month" ${!q.count||q.count.per==='month'?'selected':''}>월</option><option value="year" ${q.count&&q.count.per==='year'?'selected':''}>연</option></select></span></label>
    <label><span>결제 구분</span><select name="b_channel"><option value="">전체</option><option value="online" ${q.channel==='online'?'selected':''}>온라인</option><option value="offline" ${q.channel==='offline'?'selected':''}>오프라인</option><option value="app" ${q.channel==='app'?'selected':''}>앱 결제</option><option value="autopay" ${q.channel==='autopay'?'selected':''}>자동이체</option><option value="subscription" ${q.channel==='subscription'?'selected':''}>정기결제</option></select></label>
    <label><span>가맹점 키워드 (이용 횟수 자동 집계)</span><input name="b_match" value="${esc(q.match||'')}" placeholder="여러 개는 쉼표로 (예: 교보문고, YES24, 알라딘)"></label>
    <label class="wide"><span>적용 조건·설명</span><textarea name="b_cond" rows="3" maxlength="1000" placeholder="예: 커피 전문점 결제 시 · 전월 실적 30만원 이상 · 제외 가맹점">${esc(q.cond||'')}</textarea></label>
    <fieldset class="wide benchk"><legend>아직 모르는 정보 (저장은 그대로 돼요)</legend><label class="exrow"><input type="checkbox" name="b_ck_cap" ${ck('한도')}> 한도 확인 필요</label><label class="exrow"><input type="checkbox" name="b_ck_min" ${ck('실적 조건')}> 실적 조건 확인 필요</label><label class="exrow"><input type="checkbox" name="b_ck_cond" ${ck('상세 조건')}> 상세 조건 확인 필요</label><input name="b_ck_other" value="${esc(other)}" placeholder="그 밖에 확인할 것 (쉼표로 구분)" style="margin-top:8px"></fieldset></form>
    <p class="benerr" id="benErr" role="alert"></p>`,`<button type="button" data-benback="${esc(c.id)}">카드로 돌아가기</button><button type="button" class="pri" id="benSave">${mode==='create'?'혜택 저장':'수정 저장'}</button>`);benShow()}
function benShow(){const f=$('#benF');if(!f)return;const k=f.elements.b_kind.value,sh=BSHOW[k]||[];f.querySelectorAll('[data-f]').forEach(l=>l.hidden=!sh.includes(l.dataset.f));const lim=f.elements.b_lim.value;f.elements.b_cap.closest('label').hidden=!sh.includes('cap')||lim==='count'||lim==='unknown'}
function benPayload(){const f=$('#benF'),v=n=>f.elements[n].value.trim(),nn=n=>{const x=v(n).replace(/,/g,'');return x===''?null:num(x)},k=v('b_kind'),sh=BSHOW[k]||[],lim=v('b_lim'),cn=int(v('b_cn'));
  return{cardId:f.dataset.card,benefitId:f.dataset.bid,benefitName:v('b_name'),benefitType:k,discountAmount:sh.includes('amount')?nn('b_amount'):null,discountRate:sh.includes('rate')?nn('b_rate'):null,performanceRequirement:nn('b_min'),
    limitType:sh.includes('cap')?lim:'count',monthlyLimit:lim==='monthly'?nn('b_cap'):null,yearlyLimit:lim==='yearly'?nn('b_cap'):null,dailyLimit:lim==='daily'?nn('b_cap'):null,perUseLimit:lim==='peruse'?nn('b_cap'):null,count:sh.includes('count')&&cn>0?{n:cn,per:v('b_cper')}:null,channel:v('b_channel'),match:v('b_match'),conditions:v('b_cond'),
    checks:[f.elements.b_ck_cap.checked?'한도':'',f.elements.b_ck_min.checked?'실적 조건':'',f.elements.b_ck_cond.checked?'상세 조건':'',...v('b_ck_other').split(',').map(x=>x.trim())].filter(Boolean)}}
let benSaving=false;
async function saveBenefitForm(extra){const f=$('#benF'),btn=$('#benSave'),er=$('#benErr');if(!f||benSaving)return;if(demo){er.textContent='예시를 보는 중에는 저장되지 않아요. 예시를 끄고 다시 해 주세요.';return}
  const p={...benPayload(),...(extra||{})},mode=f.dataset.mode,r=upsertBenefit(S,p,mode);er.textContent='';
  if(r.err){er.textContent=r.err;(r.err===CE.noName?f.elements.b_name:r.err===CE.noValue?(f.elements.b_amount.closest('label').hidden?f.elements.b_rate:f.elements.b_amount):btn).focus();return}
  if(r.dup){er.innerHTML=`<b>${esc(r.card.name)}</b>에 '${esc(r.dup.name)}' 혜택이 이미 있어요. <span class="acts" style="margin-top:8px"><button type="button" data-bendupupd="${esc(r.dup.id)}">기존 혜택 수정</button><button type="button" data-bendupnew>별도 혜택으로 추가</button></span>`;return}
  benSaving=true;btn.disabled=true;btn.textContent='저장 중…';const prevS=S;S=r.S;
  try{await saveS();openCard(p.cardId,mode==='create'||r.created?CE.added:CE.updated);render()}catch(e){S=prevS;er.textContent=CE.save;btn.disabled=false;btn.textContent=mode==='create'?'혜택 저장':'수정 저장'}finally{benSaving=false}}
async function deleteBenefit(cardId,benId){if(guardDemo())return;const r=removeBenefit(S,cardId,benId);if(r.err){toast(r.err);return}const prevS=S;S=r.S;try{await saveS();openCard(cardId,'혜택을 삭제했어요. 카드와 다른 혜택은 그대로예요.');render()}catch(e){S=prevS;toast(CE.save)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-benadd],[data-benedit],[data-bendel],[data-benback],#benSave,[data-bendupupd],[data-bendupnew]');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.benadd)openBenefit(d.benadd);else if(d.benedit)openBenefit(d.cid,d.benedit);else if(d.benback)openCard(d.benback);
  else if(d.bendel){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 삭제';return}deleteBenefit(d.cid,d.bendel)}
  else if(b.id==='benSave')saveBenefitForm();
  else if(d.bendupupd){const f=$('#benF');f.dataset.mode='update';f.dataset.bid=d.bendupupd;saveBenefitForm()}
  else if(d.bendupnew!==undefined)saveBenefitForm({allowDup:true})},true);
$('#drawer').addEventListener('change',e=>{if(e.target.name==='b_kind'||e.target.name==='b_lim')benShow()});
$('#drawer').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('#benF')&&e.target.tagName==='INPUT'&&!e.isComposing){e.preventDefault();saveBenefitForm()}});

/* ================= welfare drawer ================= */
function openWf(id){const k=mkey(),isNew=id==='new',w=isNew?normWf({id:'w'+uid8(),name:'',group:'기타'}):S.welfare.find(x=>x.id===id);if(!w)return;const x=isNew?null:wfInfo(w,k),r=(MOx()[k]||{wf:{}}).wf[w.id]||{},auto=w.cats.length?linkedSpend(w,k):null;
  const catOpts=['fix','var'].map(t=>`<div class="note" style="grid-column:1/-1;margin-top:6px">${TY[t].n}</div>`+S.cats[t].map(q=>`<label style="display:flex;gap:8px;align-items:center;font-size:14px;min-height:30px"><input type="checkbox" name="wc" value="${t}:${esc(q.id)}" ${w.cats.includes(t+':'+q.id)?'checked':''}>${esc(q.name)}</label>`).join('')).join('');
  const v=f=>r[f]===null||r[f]===undefined?'':fmtN(r[f]);
  openDrawer(isNew?'복지 추가':w.name,`${isNew?'<p class="note" style="margin:0 0 12px">사내 공지가 있다면 <button type="button" class="ghost" data-wfgen style="padding:2px 10px;font-size:inherit">안내글 붙여넣어 한 번에 등록</button>할 수도 있어요.</p>':''}${x?`<div class="wb" style="margin-bottom:12px">${wChip(x.s)}${w.check.map(c=>' '+chkBadge(c)).join('')}</div>`:''}<form id="wfF" onsubmit="return false">
    ${w.kind==='nonmoney'||isNew?'':`<h3 class="h3s" style="margin-top:0">${w.period==='month'?kLabel(k):kLabel(k)+' (연간 누적에 포함)'} 사용·신청·지급</h3><div class="fg"><label><span>사용 금액${auto!==null?` — 비우면 자동 ${won(auto)}`:''}</span><input name="used" inputmode="numeric" value="${v('used')}" placeholder="${auto!==null?'자동':'0'}"></label><label><span>신청 금액</span><input name="applied" inputmode="numeric" value="${v('applied')}" placeholder="0"></label><label><span>승인 금액</span><input name="approved" inputmode="numeric" value="${v('approved')}" placeholder="미확인"></label><label><span>지급 금액</span><input name="paid" inputmode="numeric" value="${v('paid')}" placeholder="0"></label></div>`}
    ${w.kind==='nonmoney'&&!isNew?`<label class="exrow"><input type="checkbox" name="done" ${x.done?'checked':''}> 올해 사용 완료</label>`:''}
    <h3 class="h3s">복지 정보</h3><div class="fg"><label class="wide"><span>복지명</span><input name="name" value="${esc(w.name)}" maxlength="30"></label><label><span>분류</span><input name="group" value="${esc(w.group)}" maxlength="30"></label>
    <label><span>유형</span><select name="kind">${Object.entries(WK).map(([q,l])=>`<option value="${q}" ${w.kind===q?'selected':''}>${l}</option>`).join('')}</select></label><label><span>지급·한도 주기</span><select name="frequency">${Object.entries(FREQ).map(([q,l])=>`<option value="${q}" ${freqOf(w)===q?'selected':''}>${l}</option>`).join('')}</select></label>
    <label><span>한도·지급 금액 (원) — 비우면 확인 필요</span><input name="limit" inputmode="numeric" value="${w.limit===null?'':fmtN(w.limit)}" placeholder="확인 필요"></label><label><span>연 이용 횟수</span><input name="count" inputmode="numeric" value="${w.count??''}" placeholder="—"></label>
    <label><span>지급 예정일 (월-일)</span><input name="payDate" value="${esc(w.payDate)}" placeholder="예: 09-15" maxlength="5"></label><label><span>연간 신청·사용 마감 (월-일, 월 단위 복지 제외)</span><input name="deadline" value="${esc(w.deadline||'')}" placeholder="예: 12-15" maxlength="5"></label>
    <label class="wide"><span>설명</span><input name="desc" value="${esc(w.desc)}" maxlength="100"></label><label class="wide"><span>확인 필요한 항목 (쉼표로 구분)</span><input name="check" value="${esc(w.check.join(', '))}"></label>
    <details class="wide"><summary style="cursor:pointer;font-size:14px;min-height:32px">연결 지출 카테고리 (${w.cats.length}개) — 사용 금액 자동 계산</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 10px">${catOpts}</div></details></div></form>`,
    `${isNew?'':'<button type="button" data-delwf="'+esc(w.id)+'">삭제</button>'}<button type="button" class="pri" data-savewf="${esc(w.id)}">저장</button>`)}
async function saveWf(id){if(guardDemo())return;const f=$('#wfF'),g=n=>f.elements[n]?f.elements[n].value:'',k=mkey(),name=g('name').trim();if(!name){toast('복지명을 입력해 주세요.');return}
  const pd=g('payDate').trim();if(pd&&!/^\d{2}-\d{2}$/.test(pd)){toast('지급 예정일은 09-15 형식으로 입력해 주세요.');return}
  const dl=g('deadline').trim();if(dl&&!/^\d{2}-\d{2}$/.test(dl)){toast('마감일은 12-15 형식으로 입력해 주세요.');return}
  const w=normWf({...(S.welfare.find(x=>x.id===id)||{}),id,name,group:g('group').trim()||'기타',kind:g('kind'),frequency:g('frequency'),limit:g('limit').trim()===''?null:int(g('limit')),count:g('count').trim()===''?null:int(g('count')),payDate:pd,deadline:dl,desc:g('desc').trim(),check:g('check').split(',').map(s=>s.trim()).filter(Boolean),cats:[...f.querySelectorAll('[name=wc]:checked')].map(i=>i.value)});
  S={...S,welfare:S.welfare.some(x=>x.id===id)?S.welfare.map(x=>x.id===id?w:x):[...S.welfare,w]};
  if(f.elements.used){const m=mo(k),o=n=>g(n).trim()===''?null:int(g(n));m.wf[id]={used:o('used'),applied:o('applied'),approved:o('approved'),paid:o('paid'),done:(m.wf[id]||{}).done||false,ad:(m.wf[id]||{}).ad||''};saveMonth(k,true)}
  if(f.elements.done)setWfDone(id,f.elements.done.checked);
  drw.close();try{await saveS();toast('복지 정보를 저장했어요.')}catch(e){fail(e)}}
const wfRec=(k,id)=>{const m=mo(k);return m.wf[id]||(m.wf[id]={used:null,applied:null,approved:null,paid:null,done:false})};
function setWfDone(id,on){const k=mkey();for(const x of yearKeys(k)){const m=MOx()[x];if(m&&m.wf[id]&&m.wf[id].done&&!on){m.wf[id].done=false;saveMonth(x,true)}}if(on){wfRec(CURK,id).done=true;saveMonth(CURK,true)}}
function wfQuick(kind,id){const w=S.welfare.find(x=>x.id===id);if(!w)return;const k=mkey(),x=wfInfo(w,k),kk=w.period==='month'?k:(k.slice(0,4)===CURK.slice(0,4)?CURK:k),r=wfRec(kk,id);
  if(kind==='apply'){r.applied=(r.applied||0)+x.unapplied;toast(`${w.name} ${won(x.unapplied)} 신청 완료로 표시했어요.`)}
  else if(kind==='paid'){if(w.kind==='grant')r.paid=w.limit||0;else if(w.period==='month')r.paid=r.applied||Math.min(x.ms.used,w.limit??x.ms.used);else r.paid=(r.paid||0)+Math.max(0,x.appliedY-x.paidY);toast(`${w.name} 지급 완료로 표시했어요.`)}
  saveMonth(kk,true);render(true)}


/* ================= 날짜별 다건 기록 ================= */
let dayDate=null;
const optT=t=>TO4.map(x=>`<option value="${x}" ${x===t?'selected':''}>${TY[x].n}</option>`).join('');
const optC=(t,c)=>'<option value="">카테고리 선택</option>'+catList(t).map(x=>`<option value="${esc(x.id)}" ${x.id===c?'selected':''}>${esc(x.name)}</option>`).join('')+(c&&!catList(t).some(x=>x.id===c)?`<option value="${esc(c)}" selected>${esc(catOf(t,c).name)}</option>`:'');
const optP=(t,p)=>[...payList(t),...(p&&!payList(t).some(x=>x.id===p)?[payOf(p)]:[])].map(x=>`<option value="${esc(x.id)}" ${x.id===p?'selected':''}>${esc(x.name)}</option>`).join('');
function dayRow(e,t0){const t=e?e.type:(t0||lsGet('gagyebu-type')||'var'),l=!e&&lastOf(t);const pay=e?e.pay:(l&&payList(t).some(p=>p.id===l.pay)?l.pay:(payList(t)[0]||{}).id);
  return`<div class="drow2 ${e?'old':'new'}" data-id="${e?esc(e.id):''}"><select data-f="type" aria-label="유형">${optT(t)}</select><select data-f="cat" aria-label="카테고리">${optC(t,e?e.cat:'')}</select>
    <div class="amtc"><input data-f="amt" inputmode="text" enterkeyhint="done" autocomplete="off" placeholder="금액 · 수식 후 Enter" aria-label="금액" value="${e?fmtN(e.amount):''}"><div class="co" aria-live="polite"></div></div><button type="button" class="ghost rm" data-rmrow aria-label="이 항목 삭제">✕</button>
    <input class="wide2" data-f="place" placeholder="메모 · 사용처" maxlength="60" aria-label="메모" value="${e?esc(e.place):''}"><select class="pay2" data-f="pay" aria-label="결제 수단·계좌">${optP(t,pay)}</select></div>`}
function openDay(date){dayDate=date;const es=all().filter(e=>e.date===date).sort((a,b)=>a.at-b.at),dt=new Date(date+'T00:00');
  openDrawer(`${dt.getMonth()+1}월 ${dt.getDate()}일 (${DOW[dt.getDay()]}) 여러 건 기록`,`<label style="display:block;max-width:220px;margin-bottom:10px"><span>날짜</span><input type="date" id="dayDate" value="${date}"></label><p class="note" style="margin:0 0 10px">${es.length?`이 날짜의 기록 ${es.length}건을 불러왔어요. `:''}행을 추가·수정·삭제한 뒤 '이 날짜의 기록 저장'을 누르면 각각 따로 저장돼요. 금액 칸은 12000+3500 처럼 쓰고 Enter를 누르면 계산돼요.</p><div class="dayed" id="dayRows">${(es.length?es:[null]).map(e=>dayRow(e)).join('')}</div><button type="button" data-addrow style="margin-top:10px;width:100%">+ 항목 추가</button>`,`<button type="button" data-addrow>+ 항목 추가</button><button type="button" class="pri" data-saveday>이 날짜의 기록 저장</button>`);
  if(!es.length)setTimeout(()=>{const i=$('#dayRows [data-f=amt]');if(i)i.focus()},60)}
function rowCalc(inp,commit){const co=inp.parentElement.querySelector('.co'),v=inp.value;try{const r=calc(v);if(commit&&r!==null)inp.value=fmtN(r);co.textContent=r===null?'':hasOp(v)&&!commit?`Enter → ${won(r)}`:'';co.classList.remove('neg');return r}catch(e){co.textContent=commit||!/[+\-*/(]$/.test(v.trim())?CERR:'';co.classList.add('neg');return undefined}}
async function saveDay(){const rows=$$('#dayRows .drow2'),date=($('#dayDate')||{}).value||dayDate,out=[];let bad=0;
  rows.forEach((r,i)=>{const g=f=>r.querySelector(`[data-f=${f}]`).value,raw=g('amt').trim(),co=r.querySelector('.co');if(!r.dataset.id&&!raw&&!g('cat')&&!g('place').trim())return;
    let amt;try{amt=calc(raw)}catch(e){amt=undefined}if(!amt){co.textContent=raw?CERR:'금액을 입력해 주세요';co.classList.add('neg');bad++;return}if(!g('cat')){co.textContent='카테고리를 골라 주세요';co.classList.add('neg');bad++;return}
    const t=g('type'),old=r.dataset.id&&all().find(x=>x.id===r.dataset.id),exp=t==='var'||t==='fix',pay=g('pay');
    out.push({id:old?old.id:'e'+uid8()+i,date,type:t,cat:g('cat'),pay,place:g('place').trim(),amount:amt,ex:!!(old&&old.ex&&exp&&payOf(pay).kind==='card'),feel:exp&&old?old.feel:'',tags:exp&&old?old.tags:[],at:old?old.at:Date.now()+i,...(old&&old.inst&&old.pay===pay&&exp?{inst:old.inst}:{})})});
  if(bad){toast(`${bad}개 항목을 확인해 주세요.`);return}
  const keep=new Set(out.map(e=>e.id)),dels=all().filter(e=>e.date===dayDate&&!keep.has(e.id)),same=(a,b)=>a&&['date','type','cat','pay','place','amount','ex'].every(f=>a[f]===b[f]),chg=out.filter(e=>!same(all().find(x=>x.id===e.id),e));
  drw.close();sel=date;if(date.slice(0,7)!==mkey()){Y=+date.slice(0,4);M=+date.slice(5,7)-1}
  if(demo){D=D.filter(e=>e.date!==dayDate&&!keep.has(e.id)).concat(out);render(true);toast(`샘플: ${out.length}건 저장 (실제로는 저장되지 않아요)`);return}
  try{for(const e of chg){if(mode==='db')await retry(()=>col.doc(e.id).set(e));else{const i=E.findIndex(x=>x.id===e.id);i<0?E.push(e):E[i]=e}}for(const e of dels){if(mode==='db')await retry(()=>col.doc(e.id).delete());else E=E.filter(x=>x.id!==e.id)}if(mode!=='db')saveLocal();render(true);toast(`${chg.length}건 저장${dels.length?`, ${dels.length}건 삭제`:''}했어요.`)}catch(er){fail(er)}}
$('#drawer').addEventListener('change',e=>{const t=e.target;if(t.id==='dayDate'&&t.value&&t.value!==dayDate){openDay(t.value);return}const r=t.closest('.drow2');if(r&&t.dataset.f==='type'){const ty=t.value;r.querySelector('[data-f=cat]').innerHTML=optC(ty,'');r.querySelector('[data-f=pay]').innerHTML=optP(ty,(payList(ty)[0]||{}).id);lsSet('gagyebu-type',ty)}});
$('#drawer').addEventListener('input',e=>{const t=e.target;if(t.dataset.f==='amt'){const c=t.value.replace(/[^\d+\-*/().,\s]/g,'');if(c!==t.value){t.value=c;const co=t.parentElement.querySelector('.co');co.textContent='숫자와 + - * / ( ) 만 입력할 수 있어요';co.classList.add('neg');return}rowCalc(t,false)}});
$('#drawer').addEventListener('keydown',e=>{const t=e.target;if(t.dataset&&t.dataset.f==='amt'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();if(hasOp(t.value))rowCalc(t,true);else{const rows=$$('#dayRows [data-f=amt]'),i=rows.indexOf(t);if(i>=0&&i<rows.length-1)rows[i+1].focus()}}});
$('#sheet').addEventListener('click',e=>{if(e.target.closest('[data-dayfromsheet]')){const d=$('#sDate').value||TODAY;dlg.close();openDay(d)}});

/* ================= page events ================= */
document.addEventListener('click',async ev=>{
  const tr=ev.target.closest('tr.click');if(tr&&!ev.target.closest('button,input,select,a')){if(tr.dataset.ed){const e=all().find(x=>x.id===tr.dataset.ed);if(e)openSheet({entry:e})}return}
  const b=ev.target.closest('button');if(!b||b.closest('#sheet'))return;const k=mkey();
  if(b.dataset.rate){const e=all().find(x=>x.id===b.dataset.id);if(!e)return;const f=e.feel===b.dataset.rate?'':b.dataset.rate,u={...e,feel:f,tags:f===e.feel?e.tags:[]};
    if(demo){D=D.map(x=>x.id===e.id?u:x);render(true);return}try{await putEntry(u);render(true);toast(f?`${f==='good'?'만족':'아쉬운'} 소비로 표시했어요.`:'평가를 해제했어요.')}catch(er){fail(er)}return}
  if(b.dataset.tag){const e=all().find(x=>x.id===b.dataset.id);if(!e)return;const t=b.dataset.tag,u={...e,tags:e.tags.includes(t)?e.tags.filter(x=>x!==t):[...e.tags,t]};if(demo){D=D.map(x=>x.id===e.id?u:x);render(true);return}try{await putEntry(u);render(true)}catch(er){fail(er)}return}
  if(b.hasAttribute('data-open')){openSheet({date:b.dataset.open||TODAY,type:b.dataset.type,cat:b.dataset.cat});return}
  if(b.dataset.acc){openAcc(b.dataset.acc);return}if(b.dataset.saveacc){saveAcc(b.dataset.saveacc);return}
  if(b.dataset.delacc){if(guardDemo())return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 삭제';return}const id=b.dataset.delacc,used=savE(id).length;S={...S,cats:{...S.cats,sav:used?S.cats.sav.map(a=>a.id===id?{...a,hidden:true}:a):S.cats.sav.filter(a=>a.id!==id)}};drw.close();saveS().then(()=>toast(used?'목록에서 숨겼어요. 저축 기록은 남아 있어요.':'삭제했어요.')).catch(fail);return}
  if(b.dataset.emg){if(guardDemo())return;const id=b.dataset.emg;S={...S,cats:{...S.cats,sav:S.cats.sav.map(a=>a.id===id?{...a,emergency:!a.emergency}:a)}};saveS().catch(fail);return}
  if(b.dataset.ed){const e=all().find(x=>x.id===b.dataset.ed);if(e)openSheet({entry:e});return}
  if(b.dataset.d){sel=b.dataset.d;$('#calg').innerHTML=calHTML();$('#dayp').innerHTML=dayHTML();return}
  if(b.dataset.cat){const[t,...r]=b.dataset.cat.split(':');openCat(t,r.join(':'));return}
  if(b.dataset.card){openCard(b.dataset.card);return}if(b.dataset.wf){openWf(b.dataset.wf);return}
  if(b.dataset.savecard){saveCard(b.dataset.savecard,!!b.dataset.new);return}if(b.dataset.savewf){saveWf(b.dataset.savewf);return}
  if(b.dataset.delcard||b.dataset.delwf){if(guardDemo())return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 삭제';return}
    let msg='삭제했어요. 기존 거래 내역은 그대로 남아요.';if(b.dataset.delcard){const r=safeRemovePay(S,b.dataset.delcard);S=r.s;if(r.archived)msg=`이 카드로 기록한 거래 ${r.n}건이 있어서 카드를 숨겨 뒀어요(결제수단 목록에서도 빠져요). 지난 내역·실적은 그대로예요.`}else{const id=b.dataset.delwf;S={...S,welfare:S.welfare.filter(w=>w.id!==id)}}drw.close();saveS().then(()=>{render(true);toast(msg)}).catch(fail);return}
  if(b.dataset.wapply){if(demo){wfQuick('apply',b.dataset.wapply);return}wfQuick('apply',b.dataset.wapply);return}
  if(b.dataset.wpaid){wfQuick('paid',b.dataset.wpaid);return}
  if(b.dataset.wpost||b.dataset.wpostundo){const id=b.dataset.wpost||b.dataset.wpostundo,w=S.welfare.find(x=>x.id===id);if(!w)return;const kk=page==='welfare'&&k<=CURK?k:CURK,r=wfRec(kk,id);
    if(b.dataset.wpost){const m=wfMonth(w,kk),cl=Math.min(m.used,w.limit??m.used);r.applied=cl>0?cl:(w.limit||0);r.ad=TODAY;toast(`${w.name} ${kShort(kk)} 신청 완료로 표시했어요.`)}else{r.applied=null;r.ad='';toast('신청 완료를 취소했어요.')}saveMonth(kk,true);render(true);return}
  if(b.dataset.day){openDay(b.dataset.day);return}
  if(b.dataset.wyuse||b.dataset.wyuse0||b.dataset.wrecv||b.dataset.wrecv0){if(demo&&false)return;const id=b.dataset.wyuse||b.dataset.wyuse0||b.dataset.wrecv||b.dataset.wrecv0,w=S.welfare.find(x=>x.id===id);if(!w)return;const kk=k.slice(0,4)===CURK.slice(0,4)?CURK:k,x=wfInfo(w,kk),lim=w.limit;
    if(b.dataset.wyuse){const r=wfRec(kk,id),add={u:lim?Math.max(0,lim-x.usedY):0,a:lim?Math.max(0,lim-x.appliedY):0,p:lim?Math.max(0,lim-x.paidY):0};r.used=(r.used??wfMonth(w,kk).used)+add.u;r.applied=(r.applied||0)+add.a;r.paid=(r.paid||0)+add.p;r.done=true;r.add=add;saveMonth(kk,true);toast(`${w.name} 올해 사용 완료로 표시했어요.`)}
    else if(b.dataset.wyuse0){for(const q of yearKeys(kk)){const m=MOx()[q];const r=m&&m.wf[id];if(r&&r.done){const a=r.add||{u:0,a:0,p:0};r.used=r.used===null?null:Math.max(0,r.used-a.u);r.applied=Math.max(0,(r.applied||0)-a.a)||null;r.paid=Math.max(0,(r.paid||0)-a.p)||null;r.done=false;r.add=null;saveMonth(q,true)}}toast('사용 완료를 취소했어요.')}
    else if(b.dataset.wrecv){const r=wfRec(kk,id);r.paid=lim||0;r.done=true;saveMonth(kk,true);toast(`${w.name} 수령 완료로 표시했어요.`)}
    else{for(const q of yearKeys(kk)){const m=MOx()[q];const r=m&&m.wf[id];if(r&&(r.paid||r.done)){r.paid=null;r.done=false;saveMonth(q,true)}}toast('수령 완료를 취소했어요.')}
    render(true);return}
  if(b.dataset.io){ui.io=b.dataset.io;render(true);setTimeout(()=>{const el=$('#imp')||$('#expM');if(el)el.scrollIntoView({block:'center'})},50);return}
  if(b.hasAttribute('data-up')||b.hasAttribute('data-down')){const r=b.closest('tr');if(b.hasAttribute('data-up')&&r.previousElementSibling)r.parentNode.insertBefore(r,r.previousElementSibling);else if(b.hasAttribute('data-down')&&r.nextElementSibling)r.parentNode.insertBefore(r.nextElementSibling,r);markSet();return}
  if(b.id==='savAdd'){$('#ssav').insertAdjacentHTML('beforeend',savRow(normAcc({id:'s'+uid8(),name:''})));$('#ssav').lastElementChild.querySelector('input').focus();markSet();return}

  if(b.hasAttribute('data-addrow')){const L=$$('#dayRows .drow2'),last=L[L.length-1],t=last?last.querySelector('[data-f=type]').value:undefined;$('#dayRows').insertAdjacentHTML('beforeend',dayRow(null,t));const n=$$('#dayRows [data-f=amt]');n[n.length-1].focus();n[n.length-1].scrollIntoView({block:'center'});return}
  if(b.hasAttribute('data-rmrow')){const r=b.closest('.drow2');r.remove();if(!$$('#dayRows .drow2').length)$('#dayRows').insertAdjacentHTML('beforeend',dayRow(null));toast(r.dataset.id?'저장하면 이 기록이 삭제돼요.':'항목을 뺐어요.');return}
  if(b.hasAttribute('data-saveday')){saveDay();return}
  if(b.dataset.wdone){const x=wfInfo(S.welfare.find(w=>w.id===b.dataset.wdone),k);setWfDone(b.dataset.wdone,!x.done);render(true);toast(x.done?'사용 완료를 취소했어요.':'사용 완료로 표시했어요.');return}
  if(b.hasAttribute('data-seed')){if(guardDemo())return;const r=seedInto(S);S=r.s;try{await saveS();toast(r.n?`카드·복지 ${r.n}개 항목을 등록했어요.`:'이미 모두 등록돼 있어요.')}catch(e){fail(e)}return}
  if(b.dataset.mk){setMonth(b.dataset.mk);return}
  if(b.id==='demoOn'){startDemo();return}if(b.id==='demoOff'){stopDemo();return}
  if(b.dataset.xt){ui.xtab=b.dataset.xt;render(true);return}if(b.dataset.et){ui.etab=b.dataset.et;render(true);return}
  if(b.dataset.mode){const m=mo(k);m.ai.mode=b.dataset.mode;m.ai.draft={};saveMonth(k);render(true);toast(`${MODE[b.dataset.mode]} 기준으로 다시 계산했어요.`);return}
  if(b.dataset.ai){const m=mo(k),a=b.dataset.ai;
    if(a==='run'){runAiPlan();return}
    if(a==='clear'){m.ai.ext=null;saveMonth(k,true);render(true);toast('기본 분석으로 되돌렸어요.');return}
    if(a==='regen'){m.ai.draft={};saveMonth(k,true);render(true);toast('추천을 다시 만들었어요.');return}
    if(a==='apply'){const P=buildPlan(k),nk=P.nk;if(budHas(nk)&&!b.dataset.go){openDrawer(`${kLabel(nk)} 예산 덮어쓰기`,`<p>${kLabel(nk)}에 이미 저장된 예산이 있어요. 금융 비서 추천안으로 변동지출 카테고리 예산을 바꿀까요? 고정지출·예상 수입·저축 목표는 그대로 둬요. 바꾼 뒤에도 '원래 예산으로 되돌리기'로 되돌릴 수 있어요.</p>`,`<button type="button" data-dclose>취소</button><button type="button" class="pri" data-ai="apply" data-go="1">추천안으로 바꾸기</button>`);return}
      if(drw.open)drw.close();const t=mo(nk);t.budPrev=t.bud?JSON.parse(JSON.stringify(t.bud)):null;t.hasPrev=true;const old=t.bud||normBud({});t.bud=normBud({...old,var:Object.fromEntries(P.cats.filter(x=>x.rec>0).map(x=>[x.id,x.rec])),fixTotal:Object.keys(old.fix).length?null:P.fixed,src:`금융 비서 추천안 (${kShort(k)}에 적용)`,at:Date.now()});saveMonth(nk,true);render(true);okToast(demo?`샘플에서 ${kShort(nk)} 예산을 적용해 봤어요 (저장 안 됨).`:`${kLabel(nk)} 예산으로 저장했어요. ${kShort(nk)}에만 적용돼요.`);return}
    if(a==='revert'){const nk=buildPlan(k).nk,t=mo(nk);if(t.hasPrev){t.bud=t.budPrev;t.budPrev=null;t.hasPrev=false;saveMonth(nk,true);render(true);toast('원래 예산으로 되돌렸어요.')}return}}
  if(b.dataset.q){askQuick(b.dataset.q);return}
  if(b.dataset.st){ui.stab=b.dataset.st;$$('[data-sx]').forEach(d=>d.hidden=d.dataset.sx!==ui.stab);$$('#stab button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.st===ui.stab));return}
  if(b.dataset.addc){const t=b.dataset.addc,tb=document.querySelector(`[data-sx="${t}"] tbody`);tb.insertAdjacentHTML('beforeend',catRow(t,{id:t[0]+'c'+uid8(),name:'',budget:0,save:false}));tb.lastElementChild.querySelector('input').focus();markSet();return}
  if(b.hasAttribute('data-rm')){b.closest('tr').remove();markSet();toast('저장하면 삭제돼요. 기존 내역은 그대로 남아요.');return}
  if(b.id==='pAdd'){$('#spays').insertAdjacentHTML('beforeend',payRow({id:'p'+uid8(),name:'',kind:'bank'}));$('#spays').lastElementChild.querySelector('input').focus();markSet();return}
  if(b.id==='sSave'){saveSettings();return}if(b.id==='impBtn'){doImport();return}
  if(b.id==='expM'){copyOut([...monthE()],`${M+1}월`);return}if(b.id==='expA'){copyOut([...all()],'전체');return}
});
document.addEventListener('submit',ev=>{if(ev.target.id==='askF'){ev.preventDefault();const v=$('#askI').value.trim();if(v){$('#askI').value='';askQuick('free',v)}}});
$('#view').addEventListener('input',e=>{const t=e.target,k=mkey();
  if(t.dataset.slide){const m=mo(k),v=int(t.value);m.ai.draft[t.dataset.slide]=v;const l=document.querySelector(`[data-recv="${t.dataset.slide}"]`);if(l)l.textContent=fmtN(v)||'0';const P=buildPlan(k);const tt=$('#planTot');if(tt)tt.textContent=fmtN(P.total);saveMonth(k);return}
  if(t.id==='goalE'){t.value=fmtN(int(t.value));return}
  if(t.id==='q'){ui.q=t.value;$('#tbl').innerHTML=listHTML();return}
  if(t.matches('[data-bal]')){t.value=fmtN(int(t.value));return}
  if(t.closest('[data-sx],#spays,#ssav')||t.id==='gTotal'||t.id==='gWeek'){if(t.matches('[inputmode=numeric]'))t.value=fmtN(int(t.value));markSet()}});
$('#view').addEventListener('change',e=>{const t=e.target;if(t.matches('[data-on]')){t.closest('tr').classList.toggle('offrow',!t.checked);markSet();return}if(t.id==='impDef')return;if(t.id==='wStartDay'){markSet();return}if(['qt','qp','qf'].includes(t.id)){ui[t.id]=t.value;$('#tbl').innerHTML=listHTML()}else if(t.dataset.slide){render(true)}else if(t.closest('[data-sx],#spays'))markSet();
  else if(t.id==='goalE'){if(guardDemo())return;const v=int(t.value);S={...S,goal:{...S.goal,emergency:v||null}};saveS().then(()=>{render(true);toast(v?`비상금 목표를 ${won(v)}으로 정했어요.`:'비상금 목표를 지웠어요.')}).catch(fail)}
  else if(t.id==='wStart'){}
  else if(t.id==='aiOn'){}});
$('#drawer').addEventListener('input',e=>{if(e.target.matches('[inputmode=numeric]'))e.target.value=fmtN(int(e.target.value))||''});
$('#prev').onclick=()=>{M--;if(M<0){M=11;Y--}sel=null;navAnim=true;render(true)};$('#next').onclick=()=>{M++;if(M>11){M=0;Y++}sel=null;navAnim=true;render(true)};$('#thism').onclick=()=>setMonth(CURK);

route();init();
}
