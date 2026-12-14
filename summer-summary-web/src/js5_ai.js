/* ================= AI 보조 기능 (v3) =================
   1) 캡처 이미지 AI 스캔 → 미리보기 → 고른 항목만 일괄 등록 (기본 기록은 지금처럼 한 건씩 직접 입력)
   2) AI 개인화 기본 세팅: 카테고리 맞춤 생성 · 카드 혜택 안내글 붙여넣어 자동 입력
   3) 직접 납부하는 고정지출·공과금 마감 관리(S.dues) + 접속 시 마감 임박 팝업 + AI 한 줄 등록
   4) 건의사항 보내기 (웹: /api/feedback → 내 메일 + Supabase 보관)
   AI가 꺼져 있거나 쓸 수 없을 때(키 없음 · 체험 화면 · 사용량 초과)는 기본 규칙으로 읽거나 예시를 보여 주고, 앱은 그대로 돌아간다.
   AI에는 사용자가 붙여넣은 글·고른 캡처만 보내고, 결과는 항상 미리보기로 확인한 뒤 저장한다. */

const inDemoView=()=>!!(demo||window.SS_DEMO_PAGE);
async function aiTry(prompt,opts){if(!S.aiOn)return{ok:false,code:'off'};try{const r=await aiAsk(prompt,opts);if(!r||typeof r!=='object')throw{code:'invalid_json'};return{ok:true,r}}catch(e){return{ok:false,code:(e&&e.code)||'error'}}}
function aiWhy(code){
  if(code==='off')return'설정 → 금융 비서 AI에서 AI 사용이 꺼져 있어요.';
  if(code==='rate_limited')return'AI 사용량이 많아요. 잠시 후 다시 해 주세요.';
  if(code==='invalid_json')return'AI 응답을 읽지 못했어요. 다시 해 주세요.';
  if(code==='truncated')return'글이 길어 AI 답이 중간에 끊겼어요. 두세 번에 나눠 붙여넣어 주세요.';
  if(code==='bad_image'||code==='too_large')return'이미지를 보내지 못했어요. 더 작은 캡처로 다시 해 주세요.';
  if(code==='no_images')return'이 화면의 AI는 이미지를 읽을 수 없어요.';
  if(window.SS_DEMO_PAGE)return'체험 화면에서는 AI를 쓰지 않아요.';
  if(window.SS_SB)return'AI를 아직 쓸 수 없어요 (관리자가 AI 키를 설정하기 전이거나 잠시 연결이 안 돼요).';
  return'지금은 AI를 쓸 수 없어요.'}
const dDiff=(a,b)=>Math.round((new Date(b+'T00:00')-new Date(a+'T00:00'))/864e5);
const isYmd=s=>/^\d{4}-\d\d-\d\d$/.test(String(s||''))&&!isNaN(new Date(s+'T00:00'));
const toInt=v=>{const n=typeof v==='number'?v:num(String(v??'').replace(/,/g,''));return Number.isFinite(n)&&n>0?Math.round(n):null};
/* 이름으로 카테고리 찾기 (정확히 → 포함 → 없음) */
function catByName(t,name){const n=nkey(name);if(!n)return null;const L=S.cats[t]||[];return L.find(c=>nkey(c.name)===n)||L.find(c=>nkey(c.name).includes(n)||n.includes(nkey(c.name)))||null}
const CAT_HINT=[[/커피|카페|스타벅스|베이커리|빵|디저트|편의점/,'카페 / 간식'],[/마트|식자재|장보기|쿠팡프레시|컬리/,'식비'],[/식당|배달|치킨|피자|김밥|분식|버거|외식/,'외식'],[/택시|버스|지하철|교통|주유|주차|톨게이트|기차|KTX/i,'교통비'],[/약국|병원|의원|치과|한의원/,'건강 / 병원'],[/올리브영|다이소|생활용품|생필품/,'생필품'],[/영화|시네마|공연|전시|게임|도서|서점/,'취미 / 여가'],[/미용|헤어|네일/,'미용'],[/쇼핑|무신사|패션|의류|백화점/,'쇼핑'],[/통신|SKT|KT|LG ?U/i,'통신비'],[/넷플릭스|유튜브|구독|멜론|스포티파이|디즈니/i,'정기구독'],[/보험/,'보험'],[/관리비|가스|전기|수도/,'관리비 / 가스비'],[/월세/,'월세']];
function guessCat(text,pref){const tx=String(text||'');for(const[re,n]of CAT_HINT)if(re.test(tx)){for(const t of pref||['var','fix']){const c=catByName(t,n);if(c&&!c.off)return t+':'+c.id}}return''}
function catSel(val,name='cat',types=['var','fix']){return`<select name="${name}" aria-label="카테고리">${types.map(t=>`<optgroup label="${TY[t].n}">${(S.cats[t]||[]).filter(c=>!c.off||(t+':'+c.id)===val).map(c=>`<option value="${t}:${esc(c.id)}" ${(t+':'+c.id)===val?'selected':''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select>`}
function paySel(val,t='var',name='pay'){const L=payChoices(t,true);return`<select name="${name}" aria-label="결제수단">${L.map(p=>`<option value="${esc(p.id)}" ${p.id===val?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`}
const defPay=t=>{const L=payChoices(t,false),df=S.payDef&&S.payDef[t];return df&&L.some(p=>p.id===df)?df:(L[0]||payChoices(t,true)[0]||{}).id||''};
const defCat=t=>{const L=(S.cats[t]||[]).filter(c=>!c.off);return t+':'+((L.find(c=>/기타/.test(c.name))||L[0]||{}).id||'')};
function splitCat(v){const i=String(v||'').indexOf(':');return i<0?{type:'var',cat:''}:{type:v.slice(0,i),cat:v.slice(i+1)}}

/* ========== 1) 캡처 이미지 AI 스캔 ========== */
const SC={imgs:[],items:[],busy:false,err:'',note:'',src:''};
function scanReset(){for(const x of SC.imgs)try{URL.revokeObjectURL(x.url)}catch(e){}SC.imgs=[];SC.items=[];SC.busy=false;SC.err='';SC.note='';SC.src=''}
/* 큰 캡처는 긴 변 1600px JPEG로 줄여서 보낸다 (전송 한도 · 속도) */
async function shrinkImg(file){try{const bmp=await createImageBitmap(file),r=Math.min(1,1600/Math.max(bmp.width,bmp.height)),cv=document.createElement('canvas');cv.width=Math.round(bmp.width*r);cv.height=Math.round(bmp.height*r);cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);
  const b=await new Promise(ok=>cv.toBlob(ok,'image/jpeg',.85));return b||file}catch(e){return file}}
async function scanAdd(files){const L=[...files].filter(f=>f&&/^image\//.test(f.type));if(!L.length){toast('이미지 파일만 올릴 수 있어요.');return}
  for(const f of L){if(SC.imgs.length>=3){toast('한 번에 3장까지 읽을 수 있어요.');break}const b=await shrinkImg(f);SC.imgs.push({blob:b,url:URL.createObjectURL(b)})}SC.err='';scanDraw()}
function openScan(){if(dlg.open)dlg.close();scanReset();openDrawer('캡처 이미지로 불러오기','<div id="scanBox"></div>','<span class="note" id="scanFootNote" style="margin-right:auto"></span><button type="button" data-scanclose>닫기</button><button type="button" class="pri" id="scanSave" hidden>선택한 항목 등록</button>');scanDraw()}
function scanRowHTML(x,i){return`<div class="scanit ${x.dup?'dupr':''} ${x.on?'':'offit'}" data-i="${i}"><label class="sck"><input type="checkbox" name="on" ${x.on?'checked':''} aria-label="${esc(x.place||'항목')} 등록"></label><div class="scf"><label class="scp"><span>사용처</span><input name="place" value="${esc(x.place)}" maxlength="40"></label><label class="sca"><span>금액 (원)</span><input name="amount" inputmode="numeric" value="${esc(fmtN(x.amount))}"></label><label><span>날짜</span><input type="date" name="date" value="${esc(x.date)}"></label><label><span>카테고리</span>${catSel(x.cat)}</label><label><span>결제수단</span>${paySel(x.pay,splitCat(x.cat).type)}</label></div>${x.dup?'<p class="scdup">이미 같은 날짜·금액의 내역이 있어서 선택을 풀어 뒀어요. 다른 결제라면 체크해 주세요.</p>':''}</div>`}
function scanDraw(){const box=$('#scanBox');if(!box)return;const n=SC.items.filter(x=>x.on).length;
  let h=`<p class="note" style="margin:0 0 12px">카드앱·결제내역 화면을 캡처해서 올리면 AI가 날짜·사용처·금액·카테고리를 읽어 와요. 확인하고 고친 뒤 고른 항목만 등록돼요. 기본 기록은 지금처럼 '기록하기'로 한 건씩 넣으면 돼요.</p>
  <label class="scandrop" id="scanDrop"><input type="file" id="scanFile" accept="image/*" multiple hidden><b>이미지 선택</b><span>또는 여기로 끌어 놓기 · 캡처 후 <kbd>Ctrl</kbd>+<kbd>V</kbd> (Mac은 <kbd>⌘</kbd>+<kbd>V</kbd>)로 붙여넣기</span></label>
  <div class="acts" style="margin:8px 0 0">${navigator.clipboard&&navigator.clipboard.read?'<button type="button" data-scanclip>클립보드에서 붙여넣기</button>':''}<span class="note">최대 3장 · 카드번호가 보이면 가리고 올려 주세요. 이미지는 읽는 데만 쓰고 저장하지 않아요.</span></div>`;
  if(SC.imgs.length)h+=`<div class="thumbs">${SC.imgs.map((x,i)=>`<figure><img src="${x.url}" alt="올린 캡처 ${i+1}"><button type="button" class="ic ghost" data-scanrm="${i}" aria-label="캡처 ${i+1} 빼기">✕</button></figure>`).join('')}</div><div class="acts"><button type="button" class="pri" data-scanrun ${SC.busy?'disabled':''}>${SC.busy?'읽는 중…':SC.items.length?'다시 읽기':'AI로 내역 읽기'}</button></div>`;
  if(SC.err)h+=`<p class="benerr" role="alert" style="margin-top:12px">${esc(SC.err)}</p>`;
  if(SC.items.length)h+=`<h3 class="h3s">읽어 온 내역 ${SC.items.length}건${SC.src==='example'?' <span class="dday soft">예시 결과</span>':''}</h3>${SC.note?`<p class="note">${esc(SC.note)}</p>`:''}<div class="scanlist" id="scanTb">${SC.items.map(scanRowHTML).join('')}</div><p class="note">AI가 고른 카테고리는 추천이에요. 저장하기 전에 한 번 확인해 주세요.</p>`;
  box.innerHTML=h;const sv=$('#scanSave');if(sv){sv.hidden=!SC.items.length;sv.disabled=!n||SC.busy;sv.textContent=n?`선택한 ${n}건 등록`:'등록할 항목을 골라 주세요'}const fn=$('#scanFootNote');if(fn)fn.textContent=SC.items.length?`${n}/${SC.items.length}건 선택`:''}
function scanRead(){const tb=$('#scanTb');if(!tb)return;for(const r of tb.querySelectorAll('.scanit')){const x=SC.items[+r.dataset.i],g=n=>r.querySelector(`[name=${n}]`);if(!x)continue;x.on=g('on').checked;x.date=g('date').value;x.place=g('place').value.trim();x.amount=toInt(g('amount').value)||0;x.cat=g('cat').value;x.pay=g('pay').value}}
/* AI 결과 → 미리보기 항목 (검증 · 카테고리 이름 맞추기 · 중복 표시) */
function scanItems(list){const out=[];for(const it of(Array.isArray(list)?list:[]).slice(0,50)){if(!it||it.cancelled===true)continue;const amount=toInt(it.amount);if(!amount)continue;
    let date=String(it.date||'');if(!isYmd(date))date=TODAY;const place=clip(it.place||it.merchant||'',40),ty=it.type==='fix'?'fix':'var';
    const c=catByName(ty,it.category)||catByName(ty==='var'?'fix':'var',it.category),cat=c&&!c.off?(S.cats.var.includes(c)?'var':'fix')+':'+c.id:(guessCat(place+' '+(it.category||''),[ty,ty==='var'?'fix':'var'])||defCat(ty));
    const dup=all().some(e=>isExp(e)&&e.date===date&&e.amount===amount);out.push({date,place,amount,cat,pay:defPay(splitCat(cat).type),on:!dup,dup})}return out}
const SCAN_EXAMPLE=()=>[{date:ymd(new Date(now-864e5)),place:'동네 카페',amount:5600,category:'카페 / 간식'},{date:ymd(new Date(now-864e5)),place:'편의점',amount:3200,category:'카페 / 간식'},{date:TODAY,place:'동네 마트',amount:27400,category:'식비'}];
async function scanRun(){if(SC.busy||!SC.imgs.length)return;scanRead();SC.busy=true;SC.err='';SC.note='';scanDraw();
  try{if(inDemoView()){SC.items=scanItems(SCAN_EXAMPLE());SC.src='example';SC.note='체험 화면이라 실제 이미지를 읽지 않고 예시 결과를 보여 드려요. 로그인하면 내 캡처를 읽어요.';return}
    const s=S.aiOn?await getSample():null;if(!S.aiOn||!s){SC.err=aiWhy(S.aiOn?'unavailable':'off')+' 지금은 기록하기로 직접 입력해 주세요.';return}
    if(s.limits){const l=await Promise.resolve(s.limits()).catch(()=>null);if(!l||!l.images){SC.err=aiWhy('no_images')+' 기록하기로 직접 입력해 주세요.';return}}
    const vc=S.cats.var.filter(c=>!c.off).map(c=>c.name),fc=S.cats.fix.filter(c=>!c.off).map(c=>c.name);
    const prompt=`첨부한 이미지는 카드앱·은행앱·결제내역 화면 캡처야. 보이는 결제(사용) 내역을 한 건씩 뽑아 줘.\n오늘은 ${TODAY}. 연도가 안 보이면 오늘 기준으로 가장 최근 날짜로 정해.\n규칙:\n- 취소·환불·승인거절 건은 cancelled를 true로.\n- 금액은 원 단위 정수(결제 금액, 할부면 전체 금액). 포인트·잔액·누적 금액은 넣지 마.\n- category는 아래 목록 이름 중 하나를 그대로 골라. 매달 나가는 고정비(통신·구독·보험·관리비 등)면 type을 "fix", 아니면 "var".\n- 카드번호·승인번호·전화번호는 절대 옮겨 적지 마.\n변동지출 카테고리: ${JSON.stringify(vc)}\n고정지출 카테고리: ${JSON.stringify(fc)}\n반드시 이 형식의 JSON 하나만 답해: {"items":[{"date":"YYYY-MM-DD","place":"가맹점명","amount":0,"category":"","type":"var","cancelled":false}],"note":"읽기 어려웠던 점 (없으면 빈 문자열)"}`;
    const r=await aiTry(prompt,{images:SC.imgs.map(x=>x.blob),modelTier:'default',cache:false});if(!r.ok){SC.err=aiWhy(r.code)+(r.code==='rate_limited'?'':' 지금은 기록하기로 직접 입력해 주세요.');return}
    SC.items=scanItems(r.r.items);SC.src='ai';SC.note=clip(r.r.note,120);if(!SC.items.length)SC.err='결제 내역을 찾지 못했어요. 날짜와 금액이 보이게 다시 캡처해 주세요.'}
  finally{SC.busy=false;scanDraw()}}
async function scanSave(){scanRead();const L=SC.items.filter(x=>x.on);if(!L.length)return;const bad=L.find(x=>!x.amount||!isYmd(x.date)||!splitCat(x.cat).cat);if(bad){toast('날짜·금액·카테고리를 확인해 주세요.');return}
  const es=L.map((x,i)=>{const{type,cat}=splitCat(x.cat);return{id:'e'+uid8()+i,date:x.date,type,cat,pay:x.pay,place:x.place,amount:x.amount,ex:false,feel:'',tags:[],at:Date.now()+i}});
  drw.close();const last=es.map(e=>e.date).sort().pop();if(last.slice(0,7)!==mkey()){Y=+last.slice(0,4);M=+last.slice(5,7)-1}sel=last;
  if(demo){D=D.concat(es);render(true);toast(`예시: ${es.length}건 등록 (실제로는 저장되지 않아요)`);scanReset();return}
  let n=0;try{for(const e of es){if(mode==='db')await retry(()=>col.doc(e.id).set(e));else E.push(e);n++}if(mode!=='db')saveLocal();render(true);toast(`캡처에서 ${n}건 등록했어요.`)}catch(er){render(true);if(n)toast(`${n}건만 등록됐어요. 나머지는 다시 시도해 주세요.`);else fail(er)}scanReset()}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-scan],[data-scanrun],[data-scanrm],[data-scanclip],[data-scanclose],#scanSave');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.scan!==undefined)openScan();else if(d.scanrun!==undefined)scanRun();else if(d.scanrm!==undefined){scanRead();const x=SC.imgs.splice(+d.scanrm,1)[0];if(x)URL.revokeObjectURL(x.url);scanDraw()}
  else if(d.scanclose!==undefined){drw.close();scanReset()}else if(b.id==='scanSave')scanSave();
  else if(d.scanclip!==undefined){navigator.clipboard.read().then(async items=>{const fs=[];for(const it of items){const t=it.types.find(x=>x.startsWith('image/'));if(t)fs.push(new File([await it.getType(t)],'clip',{type:t}))}if(fs.length)scanAdd(fs);else toast('클립보드에 이미지가 없어요. 화면을 캡처한 뒤 다시 눌러 주세요.')}).catch(()=>toast('클립보드를 읽지 못했어요. Ctrl+V(⌘+V)로 붙여넣어 주세요.'))}},true);
$('#drawer').addEventListener('change',e=>{if(e.target.id==='scanFile'){scanAdd(e.target.files);e.target.value=''}else if(e.target.closest('#scanTb')){scanRead();scanDraw()}});
$('#drawer').addEventListener('input',e=>{if(e.target.closest('#scanTb')&&e.target.name==='amount')e.target.value=fmtN(toInt(e.target.value))});
$('#drawer').addEventListener('dragover',e=>{if(e.target.closest('#scanDrop')){e.preventDefault();e.target.closest('#scanDrop').classList.add('over')}});
$('#drawer').addEventListener('dragleave',e=>{const z=e.target.closest('#scanDrop');if(z)z.classList.remove('over')});
$('#drawer').addEventListener('drop',e=>{const z=e.target.closest('#scanDrop');if(!z)return;e.preventDefault();z.classList.remove('over');if(e.dataTransfer&&e.dataTransfer.files)scanAdd(e.dataTransfer.files)});
document.addEventListener('paste',e=>{if(!$('#scanBox')||!drw.open)return;const fs=[...((e.clipboardData||{}).files||[])].filter(f=>/^image\//.test(f.type));if(fs.length){e.preventDefault();scanAdd(fs)}});

/* ========== 2-a) 카테고리 AI 맞춤 생성 ========== */
const CG={busy:false,res:null,err:'',src:'',how:'replace'};
const SAVE_WORDS=/적금|저축|투자|주식|ETF|ISA|청약|연금저축|비상금/i;
const FIX_WORDS=/월세|관리비|가스|전기|수도|통신|휴대폰|인터넷|보험|구독|넷플릭스|유튜브|렌탈|대출|이자|학원비|교육비|정기|후원|기부|회비|모임비|헬스|운동|요가|필라테스|교통카드|주차비\(월\)|세금/;
const IN_WORDS=/월급|급여|월급여|상여|보너스|부수입|용돈|이자수입|배당|환급|수입|알바|성과급|프리랜서/;
const CG_BASE={var:['식비','카페 / 간식','외식','생활비','생필품','쇼핑','교통비','건강 / 병원','미용','취미 / 여가','경조사','여행','기타'],fix:['통신비','정기구독','보험','기타'],in:['월급','부수입','기타']};
const CG_LIFE=[[/자취|혼자|1인|원룸|오피스텔/,{var:['생필품','배달'],fix:['월세','관리비 / 가스비']}],[/반려|강아지|고양이|댕댕|냥/,{var:['반려동물'],fix:['반려동물 보험']}],[/차량|자동차|운전|차 있|차를|자차|주유/,{var:['주유비','주차 · 통행료','차량 정비'],fix:['자동차 보험','자동차 할부']}],[/아이|육아|자녀|아기|유치원/,{var:['육아용품','아이 간식'],fix:['학원비','어린이집']}],[/운동|헬스|필라테스|요가|PT/i,{fix:['운동']}],[/회사|직장|출근|점심/,{var:['점심 식대']}],[/학생|대학|공부|시험|자격증/,{var:['교재 · 공부']}],[/여행|해외/,{var:['여행']}],[/술|회식|모임/,{var:['술 · 모임']}],[/커피|카페/,{var:['카페 / 간식']}],[/부모님|효도|가족/,{var:['가족 · 선물'],fix:['부모님 용돈']}],[/대출|전세/,{fix:['대출 이자']}],[/프리랜서|부업|사이드/,{in:['부업']}]];
/* 규칙으로 만들기: 붙여넣은 목록이 있으면 그 이름을 유형별로 나누고, 생활 패턴 낱말이 있으면 기본 목록에 더한다 */
function cgRules(text){const tx=String(text||''),R={var:[],fix:[],in:[]},add=(t,n)=>{n=String(n).trim().slice(0,20);if(n&&!R[t].some(x=>nkey(x.name)===nkey(n)))R[t].push({name:n,icon:''})};
  const toks=tx.split(/[\n,·|\/\t;]+|\s{2,}/).map(s=>s.replace(/^[\s\-*•\d.)]+/,'').replace(/[:：].*$/,'').trim()).filter(s=>s&&s.length<=14&&!/[?？!]$/.test(s));
  const isList=toks.length>=4&&toks.filter(s=>s.length<=8).length>=toks.length*.6;
  if(isList){for(const s of toks){if(SAVE_WORDS.test(s))continue;add(IN_WORDS.test(s)?'in':FIX_WORDS.test(s)?'fix':'var',s)}for(const t of['var','fix','in'])if(!R[t].length)for(const n of CG_BASE[t].slice(0,t==='var'?6:2))add(t,n);if(!R.var.some(x=>/기타/.test(x.name)))add('var','기타')}
  else{for(const t of['var','fix','in'])for(const n of CG_BASE[t])add(t,n);for(const[re,o]of CG_LIFE)if(re.test(tx))for(const t of Object.keys(o))for(const n of o[t])add(t,n)}
  for(const t of['var','fix','in']){const i=R[t].findIndex(x=>x.name==='기타');if(i>=0&&i<R[t].length-1)R[t].push(R[t].splice(i,1)[0])}return R}
function cgNorm(r){const R={var:[],fix:[],in:[]},lim={var:20,fix:14,in:8};for(const t of['var','fix','in'])for(const x of(Array.isArray(r&&r[t])?r[t]:[])){const name=clip(typeof x==='string'?x:x&&x.name,20).trim();if(!name||SAVE_WORDS.test(name)&&t!=='in'||R[t].some(y=>nkey(y.name)===nkey(name))||R[t].length>=lim[t])continue;R[t].push({name,icon:clip(x&&x.icon,4).trim()})}return R}
function catGenHTML(where){const R=CG.res;let h=`<p class="note" style="margin:0 0 10px">원래 쓰던 가계부의 카테고리 목록을 붙여넣거나, 생활 패턴을 자유롭게 적어 주세요. AI가 이 앱 구조(변동지출 · 고정지출 · 수입)에 맞게 나눠서 보여 드려요. 저축·투자는 저축 상품으로 따로 관리해서 카테고리에는 넣지 않아요.</p>
  <label class="wide"><span>카테고리 목록 또는 생활 패턴</span><textarea id="cgText" maxlength="2000" placeholder="예) 자취 3년 차 직장인, 고양이 1마리, 차는 없고 대중교통 출퇴근. 주말엔 카페를 자주 가요.&#10;또는 쓰던 목록: 식비, 외식, 카페, 쇼핑, 월세, 통신비, 보험 …">${esc(lsGet('ss-cg-draft')||'')}</textarea></label>
  <div class="acts" style="margin-top:8px"><button type="button" class="pri" data-cgrun ${CG.busy?'disabled':''}>${CG.busy?'만드는 중…':'AI로 카테고리 만들기'}</button></div>`;
  if(CG.err)h+=`<p class="benerr" role="alert">${esc(CG.err)}</p>`;
  if(R){h+=`<div class="cgprev" id="cgPrev"><p class="note" style="margin:12px 0 6px">${CG.src==='rules'?'AI 대신 기본 규칙으로 만들었어요. ':''}이름을 고치거나 ✕로 뺄 수 있어요.</p><div class="cgcols">${['var','fix','in'].map(t=>`<div><b>${TY[t].n} ${R[t].length}개</b><ul data-cgt="${t}">${R[t].map((x,i)=>`<li><input value="${esc(x.name)}" maxlength="20" aria-label="${TY[t].n} 카테고리 이름" data-cgi="${i}"><button type="button" class="ghost" data-cgrm="${t}:${i}" aria-label="빼기">✕</button></li>`).join('')}</ul></div>`).join('')}</div>
    <fieldset class="cghow"><legend>적용 방법</legend><label class="exrow"><input type="radio" name="cgHow" value="replace" ${CG.how==='replace'?'checked':''}> 이 목록으로 바꾸기 <small class="sub">— 목록에 없는 기존 카테고리는 숨겨요. 지난 기록은 그대로 남아요.</small></label><label class="exrow"><input type="radio" name="cgHow" value="add" ${CG.how==='add'?'checked':''}> 지금 카테고리에 새 이름만 더하기</label></fieldset>
    <div class="acts"><button type="button" class="pri" data-cgapply>한 번에 적용</button><button type="button" class="ghost" data-cgclear>미리보기 닫기</button></div></div>`}
  return`<div class="catgen" data-where="${where}">${h}</div>`}
function cgRedraw(){for(const el of $$('.catgen')){el.outerHTML=catGenHTML(el.dataset.where)}}
function cgReadPrev(){const R={var:[],fix:[],in:[]};for(const ul of $$('#cgPrev [data-cgt]'))for(const i of ul.querySelectorAll('input'))if(i.value.trim())R[ul.dataset.cgt].push({name:i.value.trim(),icon:(CG.res[ul.dataset.cgt][+i.dataset.cgi]||{}).icon||''});const h=document.querySelector('[name=cgHow]:checked');if(h)CG.how=h.value;return cgNorm(R)}
async function cgRun(){if(CG.busy)return;const tx=(($('#cgText')||{}).value||'').trim();if(tx.length<2){toast('카테고리 목록이나 생활 패턴을 적어 주세요.');return}lsSet('ss-cg-draft',tx);CG.busy=true;CG.err='';cgRedraw();
  try{const prompt=`개인 가계부 앱의 카테고리를 사용자에게 맞게 구성해 줘.\n앱 구조: 변동지출(var, 매번 달라지는 소비), 고정지출(fix, 매달 비슷하게 나가는 돈), 수입(in). 저축·적금·투자는 앱이 '저축 상품'으로 따로 관리하므로 카테고리에 넣지 마.\n규칙: 사용자가 쓰던 목록을 붙여넣었으면 그 이름을 최대한 살려 유형만 나눠. 생활 패턴을 적었으면 그에 맞는 카테고리를 제안해. 이름은 한국어로 짧게(10자 안팎), 변동지출 8~18개, 고정지출 3~12개, 수입 2~6개, 각 유형 마지막에 '기타'. icon은 어울리는 이모지 1개.\n반드시 이 형식의 JSON 하나만 답해: {"var":[{"name":"","icon":""}],"fix":[{"name":"","icon":""}],"in":[{"name":"","icon":""}]}\n\n사용자 입력:\n${tx.slice(0,2000)}`;
    const r=await aiTry(prompt,{modelTier:'quick',cache:false});let R=r.ok?cgNorm(r.r):null;
    if(R&&R.var.length&&R.fix.length&&R.in.length){CG.res=R;CG.src='ai'}else{CG.res=cgRules(tx);CG.src='rules';if(!r.ok&&r.code!=='unavailable'&&r.code!=='off')CG.err=aiWhy(r.code)}}
  finally{CG.busy=false;cgRedraw();const p=$('#cgPrev');if(p)p.scrollIntoView({block:'nearest'})}}
/* 적용: 이름이 같은 기존 카테고리는 id·예산을 그대로 이어 쓴다 (지난 기록이 끊기지 않게) */
function cgMerge(s,R,how){const cats={...s.cats};for(const t of['var','fix','in']){const old=s.cats[t]||[],used=new Set(all().filter(e=>e.type===t).map(e=>e.cat)),seen=new Set();
    const next=R[t].map(x=>{const o=old.find(c=>nkey(c.name)===nkey(x.name)&&!seen.has(c.id));if(o){seen.add(o.id);return{...o,name:x.name,icon:x.icon||o.icon||'',off:false}}return{id:t[0]+'c'+uid8()+Math.random().toString(36).slice(2,4),name:x.name,budget:0,save:false,off:false,icon:x.icon||''}});
    if(how==='add'){cats[t]=[...old,...next.filter(c=>!old.some(o=>o.id===c.id))];continue}
    const rest=old.filter(c=>!seen.has(c.id)&&(used.has(c.id)||c.budget)).map(c=>({...c,off:true}));cats[t]=[...next,...rest]}
  return{...s,cats}}
async function cgApply(){if(guardDemo())return;const R=cgReadPrev();if(['var','fix','in'].some(t=>!R[t].length)){toast('유형마다 카테고리를 하나 이상 남겨 주세요.');return}
  const prevS=S;S=cgMerge(S,R,CG.how);try{await saveS();CG.res=null;lsSet('ss-cg-draft','');dirtySet=false;render(true);okToast(`카테고리를 ${CG.how==='add'?'더했어요':'새로 구성했어요'}. 기록하기와 모든 탭에 반영돼요.`)}catch(e){S=prevS;fail(e)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-cgrun],[data-cgapply],[data-cgclear],[data-cgrm]');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.cgrun!==undefined)cgRun();else if(d.cgapply!==undefined)cgApply();else if(d.cgclear!==undefined){CG.res=null;CG.err='';cgRedraw()}
  else if(d.cgrm){const[t,i]=d.cgrm.split(':');CG.res=cgReadPrevRaw();CG.res[t].splice(+i,1);cgRedraw()}},true);
function cgReadPrevRaw(){const R={var:[],fix:[],in:[]};for(const ul of $$('#cgPrev [data-cgt]'))for(const i of ul.querySelectorAll('input'))R[ul.dataset.cgt].push({name:i.value,icon:(CG.res[ul.dataset.cgt][+i.dataset.cgi]||{}).icon||''});const h=document.querySelector('[name=cgHow]:checked');if(h)CG.how=h.value;return R}
document.addEventListener('input',e=>{if(e.target.id==='cgText')lsSet('ss-cg-draft',e.target.value)});

/* ========== 2-b) 카드 혜택 안내글 붙여넣어 자동 입력 ========== */
const CP={busy:false,err:'',res:null,src:'',cardId:''};
/* 한국어 금액: 45,000원 · 5천원 · 50만원 · 4만5천원 · 1.5만원 */
const WON_RE='((?:\\d+(?:\\.\\d+)?\\s*만\\s*(?:\\d+\\s*천)?)|(?:\\d+\\s*천)|(?:[\\d,]*\\d))\\s*원';
function korWon(t){const x=String(t||'').replace(/\s+/g,'');let m=/^(\d+(?:\.\d+)?)만(?:(\d+)천)?$/.exec(x);if(m)return Math.round(+m[1]*10000+(m[2]?+m[2]*1000:0));m=/^(\d+)천$/.exec(x);if(m)return+m[1]*1000;return toInt(x)}
/* 업종(카테고리) 사전: 원문 낱말 → 대표 이름 · 혜택명 · 기본 가맹점 키워드(원문에 가맹점이 안 적혀 있을 때만, 거래 집계용)
   한 줄에 "커피·도서·통신·배달·스포츠"처럼 여러 업종이 섞여 있으면 업종마다 혜택을 하나씩 만든다. */
const CARD_CAT=[
  [/커피|카페|스타벅스|투썸|이디야|커피빈|폴바셋|메가커피|컴포즈/,'커피 전문점','커피 전문점 할인'],
  [/도서|서점|교보|YES24|예스24|알라딘|영풍|밀리의\s*서재|리디/i,'도서','도서 할인'],
  [/통신|휴대폰|이동통신|SKT|KT\b|LG\s*U\+|알뜰폰/i,'통신','통신비 할인'],
  [/배달|배민|배달의민족|요기요|쿠팡이츠/,'배달앱','배달앱 할인'],
  [/스포츠|헬스|피트니스|필라테스|요가|골프|수영|체육/,'스포츠','스포츠센터 할인'],
  [/편의점|GS25|CU\b|세븐일레븐|이마트24/,'편의점','편의점 할인'],
  [/대중교통|버스|지하철|교통카드/,'대중교통','대중교통 할인'],[/택시|카카오\s*T/,'택시','택시 할인'],
  [/영화|CGV|롯데시네마|메가박스|시네마/,'영화','영화 할인'],[/OTT|넷플릭스|유튜브\s*프리미엄|디즈니|티빙|웨이브|구독/,'디지털 구독','디지털 구독 할인'],
  [/주유|충전소|SK에너지|GS칼텍스|S-OIL|현대오일/,'주유','주유 할인'],[/대형마트|이마트|홈플러스|롯데마트|코스트코|마트/,'마트','마트 할인'],
  [/온라인\s*쇼핑|쿠팡|11번가|G마켓|옥션|SSG|네이버\s*쇼핑/,'온라인 쇼핑','온라인 쇼핑 할인'],[/백화점/,'백화점','백화점 할인'],
  [/외식|음식점|레스토랑|패밀리/,'외식','외식 할인'],[/베이커리|파리바게뜨|뚜레쥬르/,'베이커리','베이커리 할인'],
  [/병원|약국|의료/,'병원·약국','병원·약국 할인'],[/학원|교육/,'학원','학원비 할인'],[/해외|해외\s*가맹점/,'해외','해외 결제 할인'],
  [/항공|공항|라운지/,'항공·공항','항공·공항 혜택'],[/테마파크|놀이공원|에버랜드|롯데월드/,'테마파크','테마파크 할인'],
  [/뷰티|올리브영|화장품/,'뷰티','뷰티 할인'],[/반려|펫|동물병원/,'반려동물','반려동물 할인'],[/공과금|아파트\s*관리비|전기|도시가스|수도/,'공과금','공과금 할인'],[/보험/,'보험','보험료 할인']];
const MER_STOP=/^(할인|적립|캐시백|청구|이상|이하|최대|월|일|연|회|건|및|등|외|전월|실적|결제|이용|가맹점|업종|해당|대상|제외)$/;
/* 한도·횟수·결제 구분을 한 덩어리(조각)에서 읽는다. "월 한도 1만원"과 "월 2회"를 섞지 않도록 횟수(회)와 금액(원)을 따로 본다 */
function benBits(t){const capRe=new RegExp('(일|월|연|건당|회당|1회당|1일)\\s*(?:최대|통합|합산)?\\s*(?:할인\\s*|적립\\s*|캐시백\\s*)?(?:한도\\s*)?(?:최대\\s*)?'+WON_RE),cap=capRe.exec(t),
    lim=new RegExp('(?:한도|최대)\\s*(?:는|:)?\\s*(일|월|연)?\\s*'+WON_RE).exec(t),cnt=/(일|월|연|1일|1개월|1년)\s*(?:최대\s*)?(\d+)\s*회/.exec(t)||/(\d+)\s*회\s*\/\s*(일|월|연)/.exec(t);
  const perOf=x=>/일/.test(x)&&!/월|연/.test(x)?'day':/연|년/.test(x)?'year':/건당|회당/.test(x)?'once':'month';
  let capV=null,capPer='month';if(cap){capV=korWon(cap[2]);capPer=perOf(cap[1])}else if(lim){capV=korWon(lim[2]);capPer=lim[1]?perOf(lim[1]):'month'}
  let count=null;if(cnt){const a=/^\d+$/.test(cnt[1])?cnt[2]:cnt[1],n=/^\d+$/.test(cnt[1])?+cnt[1]:+cnt[2];count={n,per:perOf(a)==='once'?'month':perOf(a)}}
  const channel=/앱\s*결제|앱카드|앱에서|App\s*결제|모바일\s*앱/i.test(t)?'app':/자동\s*이체/.test(t)?'autopay':/정기\s*결제/.test(t)?'subscription':/온라인/.test(t)&&!/오프라인/.test(t)?'online':/오프라인|매장\s*결제/.test(t)&&!/온라인/.test(t)?'offline':'';
  const p=/(\d+(?:\.\d+)?)\s*%/.exec(t),w=new RegExp(WON_RE+'\\s*(?:청구\\s*)?(?:할인|캐시백|적립)').exec(t),ms=new RegExp('(?:전월\\s*(?:이용\\s*)?실적|전월\\s*이용\\s*금액)\\s*(?:이|은|:)?\\s*'+WON_RE).exec(t);
  const kind=/적립|포인트|마일리지/.test(t)?'point':/캐시백/.test(t)?'rate':p?'percent':w?'fixed':'other';
  return{rate:p?+p[1]:null,amount:!p&&w?korWon(w[1]):w&&/캐시백|적립/.test(t)&&!p?korWon(w[1]):null,cap:capV,capPer,count,channel,minSpend:ms?korWon(ms[1]):null,kind}}
/* 원문에 적힌 가맹점 이름만 키워드로. 다른 업종 낱말·금액·잘린 조각은 버린다 */
function merchantsIn(text,catRe){const out=[];const add=x=>{x=String(x).replace(/\s+(?:통신\s*요금|요금|자동\s*이체|앱\s*결제|결제|이용|업종|매장|가맹점|등|외)(?:\s.*)?$/,'').replace(/\s*(?:시|등|외)$/,'').replace(/^[\s\-–•·:：]+|[\s.]+$/g,'').trim();
    if(x.length<2||x.length>16||/\d+\s*(?:원|%|회|만|천)|%|실적|한도|이상|최대|할인|적립|캐시백/.test(x)||MER_STOP.test(x))return;if(CARD_CAT.some(([re])=>re.test(x)&&!(catRe&&catRe.test(x)))&&!(catRe&&catRe.test(x)))return;if(!out.some(y=>nkey(y)===nkey(x)))out.push(x)};
  for(const m of String(text).matchAll(/[(（\[]([^)）\]]{2,})[)）\]]/g))for(const x of m[1].split(/\s*[,·ㆍ/|]\s*|\s+및\s+/))add(x);
  return out.slice(0,10)}
const listAfterColon=t=>{const i=t.search(/[:：]/);return i<0?[]:t.slice(i+1).split(/\s*[,·ㆍ/|]\s*|\s+및\s+/)};
/* 규칙으로 읽기 (AI를 못 쓸 때)
   ① 혜택 줄: % 또는 'N원 할인/캐시백/적립'이 있는 줄. 업종이 여러 개면 업종마다 혜택을 하나씩 만든다(숫자를 같이 쓰면 복제, 조각마다 숫자가 있으면 조각별로).
   ② 상세 줄: "- 커피: 스타벅스, 투썸"처럼 숫자 없이 업종을 설명하는 줄 → 그 업종 혜택의 가맹점·결제 구분·조건에 붙인다.
   ③ 공통 줄: 실적·통합 한도·유의사항 → 모든 혜택 설명에 '공통'으로 붙인다(지어내지 않고 원문 그대로). */
function cardRules(text){const tx=String(text||'').replace(/\r/g,''),lines=tx.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const nm=(lines.find(l=>/카드/.test(l)&&l.length<=30&&!/%|원/.test(l))||'').replace(/[\[\]【】<>]/g,'').trim(),ctype=/체크/.test(tx)?'check':/신용/.test(tx)?'credit':'';
  const isBen=l=>/\d\s*%|원\s*(?:청구\s*)?(?:할인|캐시백|적립)|무료/.test(l),catOf_=t=>CARD_CAT.find(([re])=>re.test(t));
  const gm=new RegExp('전월\\s*(?:이용\\s*)?실적\\s*(?:이|은|:)?\\s*'+WON_RE).exec(tx),gMin=gm?korWon(gm[1]):null;
  const details={},common=[];
  for(const l of lines){if(isBen(l)||l===nm)continue;const head=l.replace(/^[\s\-–•·※▶■□○●]+/,'').split(/[:：]/)[0];const c=head.length<=12&&catOf_(head);
    if(c&&/[:：]/.test(l))details[c[1]]=(details[c[1]]?details[c[1]]+' · ':'')+l.replace(/^[\s\-–•·▶■□○●]+/,'');else if(/유의|제외|미포함|불가|대상에서|통합|한도|실적|제공/.test(l))common.push(l.replace(/^[\s\-–•·※▶■□○●]+/,''))}
  const commonTx=common.join(' / ').slice(0,400),bens=[],seen=new Set();
  const make=(c,seg)=>{const k0=benBits(seg).kind,suf=k0==='rate'?'캐시백':k0==='point'?'적립':'할인',benName=c?c[2].replace(/할인$/,suf):clip(seg.replace(/[(（].*$/,'').replace(/\s*[\d.,]+\s*(?:%|원).*$/,'').replace(/[:：\-–]/g,'').trim()||'기본 혜택',40);if(seen.has(nkey(benName)))return;seen.add(nkey(benName));
    const b=benBits(seg),det=c?details[c[1]]||'':'',db=benBits(det),mers=merchantsIn(seg,c&&c[0]);if(det)for(const x of listAfterColon(det))mers.push(...merchantsIn('('+x+')',c&&c[0]).filter(y=>!mers.includes(y)));
    const check=[];if(b.cap===null)check.push('한도');if((b.minSpend??gMin)===null)check.push('실적 조건');
    const cond=[c?`대상: ${c[1]}${mers.length?` (${mers.join(', ')})`:''}`:'',seg.replace(/\s+/g,' '),det,commonTx?`공통: ${commonTx}`:''].filter(Boolean).join(' · ');
    bens.push(normBen({name:benName,kind:b.kind==='other'?'percent':b.kind,rate:b.rate,amount:b.amount,minSpend:b.minSpend??gMin,cap:b.cap,capPer:b.capPer,count:b.count,channel:b.channel||db.channel,cond:cond.slice(0,600),match:mers.slice(0,8).join(', '),check}))};
  for(const l of lines){if(!isBen(l))continue;const cats=CARD_CAT.filter(([re])=>re.test(l));
    const parts=l.split(/\s*(?:,|·|ㆍ|\/|\||;)\s*(?![^(（]*[)）])/).map(x=>x.trim()).filter(Boolean),own=parts.filter(x=>/\d\s*%|\d\s*원|천\s*원|만\s*원/.test(x)&&catOf_(x));
    if(own.length>=2&&new Set(own.map(x=>catOf_(x)[1])).size===own.length)for(const seg of own)make(catOf_(seg),seg);
    else if(cats.length>=2)for(const c of cats)make(c,l);
    else make(cats[0],l);
    if(bens.length>=25)break}
  const iss=/(신한|삼성|현대|KB국민|국민|롯데|우리|하나|BC|비씨|NH농협|농협|IBK기업|기업|카카오뱅크|토스|씨티|수협|광주|전북|경남|부산|대구|DGB|BNK)\s*카드/i.exec(tx);
  return{card:{name:nm,issuer:iss?iss[1]+'카드':'',ctype,desc:''},benefits:bens}}
/* AI 결과 → 앱 혜택. 길이 제한으로 잘리지 않게: 혜택명 40자, 가맹점 키워드 120자(쉼표 목록), 조건 600자 */
function cardAiNorm(r){const c=r&&r.card||{},K=['fixed','percent','rate','point','member','free','other'],CAPP={month:'month',monthly:'month',year:'year',yearly:'year',day:'day',daily:'day',once:'once',per_use:'once',perUse:'once',transaction:'once'};
  const common=[r&&r.commonConditions,r&&r.exclusions].filter(Boolean).map(x=>String(x).trim()).join(' · ');
  const bens=(Array.isArray(r&&r.benefits)?r.benefits:[]).filter(b=>b&&typeof b==='object').slice(0,25).map(b=>{const kind=K.includes(b.kind)?b.kind:'other';
    const mers=(Array.isArray(b.merchants)?b.merchants:String(b.merchants||b.merchantKeyword||'').split(/\s*[,·/]\s*/)).map(x=>String(x).trim()).filter(x=>x.length>=2&&x.length<=20&&!/[%]|\d+\s*원/.test(x));
    const cap=b.cap&&typeof b.cap==='object'?b.cap:{amount:b.capAmount??b.cap,per:b.capPeriod??b.capPer},cnt=b.countLimit||b.count,unk=Array.isArray(b.unknown)?b.unknown.map(String):[];
    const check=[...new Set([...(nOrNull(cap.amount)===null&&kind!=='member'&&kind!=='free'?['한도']:[]),...unk.filter(x=>/한도/.test(x)).map(()=>'한도'),...unk.filter(x=>/실적/.test(x)).map(()=>'실적 조건'),...unk.filter(x=>/조건|제외|가맹점/.test(x)).map(()=>'상세 조건')])];
    const cond=[b.category?`대상: ${b.category}${mers.length?` (${mers.join(', ')})`:''}`:'',b.conditions,b.tiers?`실적 구간: ${b.tiers}`:'',b.excluded?`제외: ${b.excluded}`:'',common?`공통: ${common}`:''].filter(Boolean).map(x=>String(x).trim()).join(' · ');
    return normBen({name:clip(b.name,40)||(b.category?b.category+' 혜택':'혜택'),kind,rate:nOrNull(b.rate),amount:nOrNull(b.amount),minSpend:nOrNull(b.minSpend),cap:nOrNull(cap.amount),capPer:CAPP[cap.per]||'month',
      count:cnt&&+cnt.n>0?{n:+cnt.n,per:{day:'day',daily:'day',year:'year',yearly:'year'}[cnt.per]||'month'}:null,cond:cond.slice(0,600),match:mers.slice(0,8).join(', ').slice(0,120),channel:{app:'app',autopay:'autopay',subscription:'subscription',online:'online',offline:'offline'}[b.channel]||'',check})}).filter(b=>b.name);
  return{card:{name:clip(c.name,40),issuer:clip(c.issuer,30),ctype:c.type==='check'?'check':c.type==='credit'?'credit':'',desc:clip(c.summary,100)},benefits:bens}}
const CARD_PROMPT=`카드사 홈페이지의 카드 혜택 안내글이야. 이 글에 적힌 내용만 근거로 카드와 혜택을 정리해 줘.
규칙
1) 혜택은 '실제로 따로 적용되는 단위'로 나눠. "커피·도서·통신·배달·스포츠"처럼 한 줄에 여러 업종이 묶여 있으면 업종마다 benefits 항목을 하나씩 만들어(같은 비율·한도면 값을 복제). 업종별로 비율·한도·횟수가 다르면 각자 그 값을 넣어.
2) name은 "커피 전문점 할인", "도서 캐시백", "통신비 할인", "배달앱 할인"처럼 업종 + 혜택 성격.
3) kind: percent(할인율 %) | rate(캐시백) | point(포인트·마일리지 적립) | fixed(정액 원 할인) | member(멤버십) | free(무료 서비스) | other. 원문 표현(할인/캐시백/적립)을 따라.
4) rate는 % 숫자만, amount는 정액 원 숫자만. minSpend는 그 혜택이 적용되는 가장 낮은 전월 실적 기준(원 정수, 예: 300000). 실적 구간이 여러 개면 tiers에 "30만원↑ 월 5천원 / 60만원↑ 월 1만원"처럼 모두 적어.
5) 한도와 횟수를 섞지 마: cap은 금액 한도 {"amount":원,"per":"month|day|once|year"} (once=건당·회당), countLimit은 횟수 {"n":횟수,"per":"day|month|year"}. 없으면 null.
6) channel: app(앱 결제) | autopay(자동이체) | subscription(정기결제) | online | offline | all(조건 없음).
7) merchants에는 원문에 그 혜택 대상으로 적힌 가맹점·브랜드 이름만 배열로 (예: ["교보문고","YES24","알라딘"]). 다른 업종의 가맹점을 넣지 말고, 이름을 줄이거나 자르지 마. 원문에 없으면 [].
8) conditions에는 그 혜택의 핵심 조건(적용 조건·일/월 한도·횟수·결제 방법)을 빠짐없이 짧은 문장으로. excluded에 제외 가맹점·유의사항. 모든 혜택에 공통인 조건은 commonConditions에 한 번만.
9) 글에 없는 값은 지어내지 말고 null, 확실하지 않은 항목 이름은 unknown 배열에 ("한도", "실적 조건", "상세 조건").
10) 카드번호·전화번호는 옮겨 적지 마.
반드시 이 형식의 JSON 하나만 답해:
{"card":{"name":"","issuer":"","type":"check|credit|null","summary":"한 줄 요약"},"commonConditions":"","benefits":[{"name":"","category":"","kind":"percent","rate":null,"amount":null,"minSpend":null,"tiers":"","cap":{"amount":null,"per":"month"},"countLimit":null,"channel":"all","merchants":[],"conditions":"","excluded":"","unknown":[]}]}`;
/* 긴 안내글은 문단 단위로 나눠 읽고 합친다 (AI 출력 한도에 걸려 끝부분이 잘리지 않게) */
function cpChunks(tx,max=5000){if(tx.length<=max)return[tx];const out=[];let cur='';for(const p of tx.split(/\n(?=\s*\n)|\n(?=\s*(?:[■□●○◆◇▶▷※\-•·]|\d+[.)]|[【\[]))/)){if((cur+'\n'+p).length>max&&cur){out.push(cur);cur=p}else cur=cur?cur+'\n'+p:p}if(cur)out.push(cur);
  return out.flatMap(c=>c.length>max*1.6?c.match(new RegExp(`[\\s\\S]{1,${max}}(?=\\n|$)`,'g'))||[c]:[c]).slice(0,6)}
function cpBoxHTML(where,cardId){const R=CP.cardId===cardId&&CP.res;let h=`<details class="aipaste" ${R||CP.err&&CP.cardId===cardId?'open':''}><summary>혜택 안내글 붙여넣어 자동 입력</summary><p class="note" style="margin:6px 0 8px">카드사 홈페이지의 혜택 설명을 그대로 복사해 붙여넣으면 AI가 카드명 · 전월 실적 · 대상 업종 · 할인율 · 월 한도를 읽어 ${where==='card'?'아래 칸을 채워요. 혜택은 저장할 때 함께 추가돼요':'혜택 칸을 채워요'}. 저장만 누르면 돼요.</p>
  <textarea id="cpText" maxlength="20000" placeholder="예) 커피 전문점 10% 청구할인 (전월 실적 30만원 이상, 월 최대 5천원) …"></textarea><div class="acts" style="margin-top:8px"><button type="button" class="pri" data-cprun="${where}" data-cid="${esc(cardId)}" ${CP.busy?'disabled':''}>${CP.busy?'읽는 중…':'붙여넣은 글 읽기'}</button></div>`;
  if(CP.err&&CP.cardId===cardId)h+=`<p class="benerr" role="alert">${esc(CP.err)}</p>`;
  if(R){h+=`<div class="cpres"><p class="note" style="margin:10px 0 6px">${CP.src==='rules'?'AI 대신 기본 규칙으로 읽었어요. 꼭 확인해 주세요. ':''}${R.card.name?`카드명 <b>${esc(R.card.name)}</b> · `:''}혜택 ${R.benefits.length}개를 찾았어요.</p>${R.benefits.map((b,i)=>`<div class="benrow"><div>${where==='card'?`<label class="exrow" style="margin:0"><input type="checkbox" data-cpon="${i}" ${b._off?'':'checked'}> <b>${esc(b.name)}</b></label>`:`<b>${esc(b.name)}</b>`}<small class="sub">${esc(benLine(b))}${b.cond?` · ${esc(b.cond)}`:''}</small></div>${where==='ben'?`<div class="acts"><button type="button" data-cpfill="${i}">이 혜택으로 채우기</button></div>`:''}</div>`).join('')||'<p class="note">혜택 숫자를 찾지 못했어요. 할인율·금액이 들어간 문장을 붙여넣어 주세요.</p>'}</div>`}
  return h+'</details>'}
/* 비어 있는 칸만 채운다 (이미 적어 둔 값은 덮어쓰지 않음). 새 카드면 카드 종류도 채움 */
function cpFillCard(){const f=$('#cardF'),R=CP.res;if(!f||!R)return;const set=(n,v)=>{const el=f.elements[n];if(el&&v&&!el.value.trim())el.value=v};
  set('c_name',R.card.name);set('c_issuer',R.card.issuer);set('c_desc',R.card.desc);
  if(R.card.ctype&&(f.elements.c_ctype.value===''||!S.pays.some(p=>p.id===f.dataset.card)))f.elements.c_ctype.value=R.card.ctype}
function cpFillBen(i){const f=$('#benF'),b=CP.res&&CP.res.benefits[i];if(!f||!b)return;const E_=f.elements,setv=(n,v)=>{if(E_[n])E_[n].value=v===null||v===undefined?'':v};
  setv('b_name',b.name);E_.b_kind.value=b.kind;setv('b_amount',b.amount===null?'':fmtN(b.amount));setv('b_rate',b.rate);setv('b_min',b.minSpend===null?'':fmtN(b.minSpend));
  E_.b_lim.value=b.cap!==null?({year:'yearly',day:'daily',once:'peruse'}[b.capPer]||'monthly'):b.check.includes('한도')?'unknown':b.count?'count':'monthly';setv('b_cap',b.cap===null?'':fmtN(b.cap));setv('b_cn',b.count?b.count.n:'');if(b.count)E_.b_cper.value=b.count.per;
  E_.b_channel.value=b.channel||'';setv('b_match',b.match);setv('b_cond',b.cond);E_.b_ck_cap.checked=b.check.includes('한도');E_.b_ck_min.checked=b.check.includes('실적 조건');if(E_.b_ck_cond)E_.b_ck_cond.checked=b.check.includes('상세 조건');benShow();toast('읽어 온 내용으로 채웠어요. 확인하고 저장을 눌러 주세요.')}
/* 카드 저장 때 함께 넣을 혜택 (체크한 것만, 같은 이름은 건너뜀) */
function cpPending(cardId,existing){if(!CP.res||CP.cardId!==cardId)return[];const have=new Set((existing||[]).map(b=>nkey(b.name)));const out=[];for(const b of CP.res.benefits){if(b._off||have.has(nkey(b.name)))continue;have.add(nkey(b.name));const{_off,...x}=b;out.push(normBen({...x,id:'b'+uid8()+out.length}))}return out}
function cpRedraw(where,cardId){const d=$('#drawer .aipaste');if(!d)return;const tx=($('#cpText')||{}).value||'';d.outerHTML=cpBoxHTML(where,cardId);const t=$('#cpText');if(t)t.value=tx}
async function cpRun(where,cardId){if(CP.busy)return;const tx=(($('#cpText')||{}).value||'').trim();if(tx.length<8){toast('카드사 혜택 안내글을 붙여넣어 주세요.');return}
  CP.busy=true;CP.err='';CP.cardId=cardId;CP.res=null;cpRedraw(where,cardId);
  try{const parts=cpChunks(tx);let R=null,code='';
    for(let i=0;i<parts.length;i++){const r=await aiTry(CARD_PROMPT+(parts.length>1?`\n(긴 안내글을 ${parts.length}개로 나눠 보내는 중 ${i+1}번째 부분이야. 이 부분에 있는 혜택만 정리해.)`:'')+'\n\n안내글:\n'+parts[i],{modelTier:'default',cache:false});
      if(!r.ok){code=r.code;R=null;break}const x=cardAiNorm(r.r);if(!R)R=x;else{if(!R.card.name)R.card=x.card;const have=new Set(R.benefits.map(b=>nkey(b.name)));for(const b of x.benefits)if(!have.has(nkey(b.name))){R.benefits.push(b);have.add(nkey(b.name))}}}
    if(R&&(R.benefits.length||R.card.name)){CP.res=R;CP.src='ai'}else{CP.res=cardRules(tx);CP.src='rules';if(code&&code!=='unavailable'&&code!=='off')CP.err=aiWhy(code)}
    if(where==='card')cpFillCard();else if(CP.res.benefits.length===1)setTimeout(()=>cpFillBen(0),0)}
  finally{CP.busy=false;cpRedraw(where,cardId)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-cprun],[data-cpfill]');if(!b)return;ev.stopImmediatePropagation();if(b.dataset.cprun)cpRun(b.dataset.cprun,b.dataset.cid);else cpFillBen(+b.dataset.cpfill)},true);
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.cpon!==undefined&&CP.res){const b=CP.res.benefits[+t.dataset.cpon];if(b)b._off=!t.checked}});

/* ========== 3) 직접 납부하는 고정지출 · 공과금 마감 (S.dues) ==========
   {id,name,amount,repeat:'monthly'|'once',day(매월 N일),date(한 번),cat('fix:f1'),pay,memo,start('YYYY-MM'),paid:{'YYYY-MM'|'once':{d,amt,e}}}
   매월 항목은 등록한 달부터, 최근 3개월 안의 미납만 '기한 지남'으로 챙긴다. 짧은 달은 말일 기준. */
function normDue(x){if(!x||typeof x!=='object')return null;const name=String(x.name||'').trim().slice(0,30);if(!name)return null;const repeat=x.repeat==='once'?'once':'monthly';
  const day=+x.day>=1&&+x.day<=31?Math.round(+x.day):null,date=isYmd(x.date)?x.date:'';if(repeat==='monthly'&&!day||repeat==='once'&&!date)return null;
  const paid={};for(const[k,v]of Object.entries(x.paid&&typeof x.paid==='object'?x.paid:{}))if((k==='once'||/^\d{4}-\d\d$/.test(k))&&v&&isYmd(v.d))paid[k]={d:v.d,amt:toInt(v.amt),e:String(v.e||'')};
  return{id:String(x.id||'d'+uid8()),name,amount:toInt(x.amount),repeat,day:repeat==='monthly'?day:null,date:repeat==='once'?date:'',cat:/^(fix|var):/.test(x.cat||'')?String(x.cat):'',pay:String(x.pay||''),memo:String(x.memo||'').slice(0,80),start:/^\d{4}-\d\d$/.test(x.start||'')?x.start:repeat==='once'?date.slice(0,7):`${CURK}-${pad(Math.min(day,daysOf(CURK)))}`<TODAY?shiftK(CURK,1):CURK,paid,off:!!x.off}}
const dues=()=>(Array.isArray(S.dues)?S.dues:[]).filter(d=>d&&!d.off);
const dueDate=(d,k)=>d.repeat==='once'?d.date:`${k}-${pad(Math.min(d.day,daysOf(k)))}`;
/* 챙길 회차: 매월 = 최근 3개월(등록 달부터) + 다음 달, 한 번 = 그 날짜 */
function dueOccs(d){if(d.repeat==='once')return[{d,k:'once',due:d.date,paid:d.paid.once||null}];const out=[];for(let i=-2;i<=1;i++){const k=shiftK(CURK,i);if(k<d.start)continue;out.push({d,k,due:dueDate(d,k),paid:d.paid[k]||null})}return out}
const occDays=o=>dDiff(TODAY,o.due);
const occState=o=>o.paid?'paid':occDays(o)<0?'over':occDays(o)<=3?'soon':'later';
/* 지금 챙길 것: 기한 지난 미납 + D-3 이내 미납 */
function dueNow(){const L=[];for(const d of dues())for(const o of dueOccs(d)){const s=occState(o);if(s==='over'||s==='soon')L.push(o)}return L.sort((a,b)=>a.due.localeCompare(b.due))}
function dueNext(d){const O=dueOccs(d);return O.find(o=>!o.paid&&occState(o)!=='later')||O.find(o=>!o.paid)||O[O.length-1]}
const dueBadge=o=>{const s=occState(o),n=occDays(o);return s==='paid'?`<span class="dday done">✓ 납부 완료 · ${+o.paid.d.slice(5,7)}/${+o.paid.d.slice(8)}</span>`:`<span class="dday ${s==='over'?'over':s==='soon'?'hot':'soft'}">${s==='soon'?'<span aria-hidden="true">⏰</span> ':''}${n<0?`${-n}일 지남`:dDayTxt(n)}</span>`};
const dueWhen=d=>d.repeat==='once'?`${+d.date.slice(5,7)}월 ${+d.date.slice(8)}일까지 (한 번)`:`매월 ${d.day}일`;
const occLabel=o=>o.k==='once'?'':`${kShort(o.k)}분 `;
function dueRowHTML(o,opt={}){const d=o.d;return`<div class="duerow" data-due="${esc(d.id)}"><div class="dw"><b>${esc(d.name)}</b> ${dueBadge(o)}<small class="sub">${esc(occLabel(o))}${+o.due.slice(5,7)}/${+o.due.slice(8)} 마감 · ${esc(dueWhen(d))}${d.amount?` · 예상 ${esc(won(d.amount))}`:''}${d.memo?` · ${esc(d.memo)}`:''}</small></div><div class="acts">${o.paid?`<button type="button" class="ghost" data-dueundo="${esc(d.id)}" data-k="${o.k}">납부 취소</button>`:`<button type="button" class="pri" data-duepay="${esc(d.id)}" data-k="${o.k}">납부 완료</button>`}${opt.edit?`<button type="button" class="ghost" data-dueedit="${esc(d.id)}">수정</button>`:''}</div></div>`}
function duePayForm(d,k){const def=d.cat||guessCat(d.name,['fix','var'])||defCat('fix'),t=splitCat(def).type;return`<form class="duepay fg" data-due="${esc(d.id)}" data-k="${k}" onsubmit="return false"><label><span>납부한 금액 (원)</span><input name="amt" inputmode="numeric" value="${esc(fmtN(d.amount))}" placeholder="금액"></label><label><span>납부일</span><input type="date" name="date" value="${TODAY}"></label><label class="exrow wide" style="margin:0"><input type="checkbox" name="rec" checked> 지출 내역에도 기록하기</label><label><span>카테고리</span>${catSel(def,'cat',['fix','var'])}</label><label><span>결제수단</span>${paySel(d.pay||defPay(t),t,'pay')}</label><div class="acts wide"><button type="button" class="ghost" data-duepayx>취소</button><button type="button" class="pri" data-duepayok>납부 완료로 저장</button></div></form>`}
function duesCell(span='s12',opt={}){const L=dues(),now_=dueNow();let b=`<p class="note" style="margin:0 0 10px">가스비·세금·직접 이체하는 월세처럼 내가 챙겨서 내야 하는 돈의 마감일을 모아 둬요. 마감 3일 전부터, 그리고 기한이 지났는데 아직 안 냈으면 앱을 열 때 알려 드려요.</p>
  <form class="dueq" id="dueQF" onsubmit="return false"><label class="wide" style="flex:1"><span>한 줄로 등록 (고지서 문자를 그대로 붙여넣어도 돼요)</span><input id="dueQ" maxlength="400" placeholder="예: 가스비 11월 30일까지 45,000원 납부 · 월세 매월 25일 50만원"></label><button type="button" class="pri" data-dueai>AI로 등록</button></form><div id="duePrev"></div>`;
  b+=L.length?`<div class="duelist">${L.map(d=>dueRowHTML(dueNext(d),{edit:true})).join('')}</div>`:emptyBox('등록한 납부 항목이 없어요. 위에 한 줄로 적거나 직접 추가해 보세요.');
  b+=`<div class="acts" style="margin-top:10px"><button type="button" data-dueedit="new">+ 직접 추가</button>${now_.length?`<span class="note">지금 챙길 것 ${now_.length}건</span>`:''}</div>`;
  return cell(span,'납부 마감 챙기기',b,{en:'due dates',...opt})}
/* 한 줄 → 항목 (규칙). AI가 없을 때 쓰고, AI 결과를 검증할 때도 같은 모양으로 맞춘다 */
const DUE_NAMES=['도시가스','가스비','가스요금','전기요금','전기세','전기료','수도요금','수도세','관리비','월세','자동차세','재산세','주민세','종합소득세','부가세','부가가치세','건강보험료','건강보험','국민연금','통신비','인터넷','휴대폰','보험료','학원비','과태료','범칙금','카드값','대출이자','이자','등록금','TV수신료'];
function dueRules(text){const tx=String(text||'').replace(/\s+/g,' ').trim();if(!tx)return null;
  const wn=new RegExp(WON_RE).exec(tx)||/(?:금액|납부액|청구액|요금)\s*[:：]?\s*([\d,]{3,})/.exec(tx),man=!wn&&/(\d+(?:\.\d+)?)\s*만(?!\S*원)/.exec(tx);
  const amount=wn?korWon(wn[1]):man?Math.round(+man[1]*10000):null;
  const monthly=/매월|매달|달마다|월\s*납|정기적|자동\s*아님/.test(tx);let date='',day=null;
  let m=/(20\d\d)\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/.exec(tx);
  if(m)date=`${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  else if((m=/(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(tx))||(m=/(?:^|\s)(\d{1,2})[./](\d{1,2})(?![\d./])/.exec(tx))){const y=now.getFullYear();let d_=`${y}-${pad(+m[1])}-${pad(+m[2])}`;if(dDiff(d_,TODAY)>90)d_=`${y+1}-${pad(+m[1])}-${pad(+m[2])}`;date=d_}
  else if(m=/(?:매월|매달)?\s*(\d{1,2})\s*일/.exec(tx)){day=+m[1];if(!monthly){const k=+m[1]>=now.getDate()?CURK:shiftK(CURK,1);date=`${k}-${pad(Math.min(+m[1],daysOf(k)))}`}}
  if(date&&!isYmd(date))date='';if(monthly&&!day&&date)day=+date.slice(8);
  let name=DUE_NAMES.find(n=>tx.includes(n))||'';if(!name){name=tx.replace(/\[.*?\]/g,' ').replace(/(20\d\d)\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}일?|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}[./]\d{1,2}|[\d,.]+\s*만?\s*\d*\s*천?\s*원|매월|매달|\d{1,2}\s*일|까지|납부|내기|이체|입금|예정|마감/g,' ').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,3).join(' ')}
  name=name.slice(0,30);if(!name||(!date&&!day))return null;
  return normDue({name,amount,repeat:monthly?'monthly':'once',day:monthly?day:null,date:monthly?'':date,cat:guessCat(name,['fix','var'])})}
function dueFromAi(x){if(!x)return null;const repeat=x.repeat==='monthly'?'monthly':'once';let date=isYmd(x.dueDate)?x.dueDate:'',day=+x.monthlyDay>=1&&+x.monthlyDay<=31?Math.round(+x.monthlyDay):null;if(repeat==='monthly'&&!day&&date)day=+date.slice(8);
  return normDue({name:clip(x.name,30),amount:toInt(x.amount),repeat,day,date,cat:(()=>{const c=catByName('fix',x.category)||catByName('var',x.category);return c?(S.cats.fix.includes(c)?'fix:':'var:')+c.id:guessCat(x.name,['fix','var'])})(),memo:clip(x.memo,80)})}
let DQ=[];/* 한 줄 등록 미리보기 */
function duePrevDraw(note){const el=$('#duePrev');if(!el)return;if(!DQ.length){el.innerHTML=note?`<p class="benerr" role="alert">${esc(note)}</p>`:'';return}
  el.innerHTML=`<div class="dueprev">${note?`<p class="note" style="margin:0 0 6px">${esc(note)}</p>`:''}${DQ.map((d,i)=>`<form class="fg dqf" data-i="${i}" onsubmit="return false"><label class="wide"><span>항목명</span><input name="name" value="${esc(d.name)}" maxlength="30"></label><label><span>예상 금액 (원)</span><input name="amount" inputmode="numeric" value="${esc(fmtN(d.amount))}" placeholder="모르면 비워 두기"></label><label><span>반복</span><select name="repeat"><option value="monthly" ${d.repeat==='monthly'?'selected':''}>매월</option><option value="once" ${d.repeat==='once'?'selected':''}>한 번</option></select></label><label data-r="monthly" ${d.repeat==='monthly'?'':'hidden'}><span>매월 마감일</span><input name="day" inputmode="numeric" maxlength="2" value="${d.day||''}"></label><label data-r="once" ${d.repeat==='once'?'':'hidden'}><span>마감일</span><input type="date" name="date" value="${esc(d.date)}"></label></form>`).join('')}<div class="acts"><button type="button" class="ghost" data-dueqx>취소</button><button type="button" class="pri" data-dueqok>${DQ.length>1?`${DQ.length}건 `:''}등록</button></div></div>`}
function dqRead(){return $$('#duePrev .dqf').map(f=>{const d=DQ[+f.dataset.i],g=n=>f.elements[n].value;return normDue({...d,name:g('name'),amount:g('amount'),repeat:g('repeat'),day:int(g('day')),date:g('date')})})}
async function dueAi(){const q=(($('#dueQ')||{}).value||'').trim();if(q.length<3){toast('마감일과 항목을 한 줄로 적어 주세요.');return}const btn=$('[data-dueai]');if(btn){btn.disabled=true;btn.textContent='읽는 중…'}
  let note='';try{const prompt=`사용자가 납부해야 하는 고지서 문자나 메모야. 마감일·항목명·금액·반복 여부를 뽑아 줘. 오늘은 ${TODAY}. 연도가 없으면 오늘 이후 가장 가까운 날짜로.\n- repeat: 매달 내는 것이면 "monthly"(monthlyDay에 날짜 숫자), 한 번이면 "once"(dueDate에 YYYY-MM-DD)\n- amount는 원 단위 정수, 모르면 null. name은 짧게(예: 가스비, 자동차세, 월세).\n- category는 다음 중 어울리는 이름 하나: ${JSON.stringify([...S.cats.fix,...S.cats.var].filter(c=>!c.off).map(c=>c.name))}\n- 계좌번호·고객번호·전화번호는 옮겨 적지 마.\n반드시 이 형식의 JSON 하나만 답해: {"items":[{"name":"","dueDate":"YYYY-MM-DD 또는 null","monthlyDay":null,"repeat":"once","amount":null,"category":"","memo":""}]}\n\n입력:\n${q.slice(0,400)}`;
    const r=await aiTry(prompt,{modelTier:'quick',cache:false});let L=r.ok?(Array.isArray(r.r.items)?r.r.items:[]).slice(0,5).map(dueFromAi).filter(Boolean):[];
    if(!L.length){const x=dueRules(q);L=x?[x]:[];note=L.length?(r.ok?'AI가 읽지 못해 기본 규칙으로 읽었어요. 확인해 주세요.':'AI 대신 기본 규칙으로 읽었어요. 확인하고 등록해 주세요.'):''}
    DQ=L;duePrevDraw(L.length?note:'마감일을 찾지 못했어요. "가스비 11월 30일까지 45,000원"처럼 날짜를 넣어 주세요.')}
  finally{if(btn){btn.disabled=false;btn.textContent='AI로 등록'}}}
async function dueSaveList(list,msg){if(guardDemo())return false;const prevS=S,cur=S.dues||[];S={...S,dues:[...cur.map(d=>list.find(x=>x.id===d.id)||d),...list.filter(x=>!cur.some(d=>d.id===x.id))]};try{await saveS();render(true);if(msg)okToast(msg);return true}catch(e){S=prevS;fail(e);return false}}
function openDue(id,pre){const isNew=id==='new',d=isNew?(pre||{id:'d'+uid8(),name:'',amount:null,repeat:'monthly',day:25,date:'',cat:'',pay:'',memo:''}):(S.dues||[]).find(x=>x.id===id);if(!d)return;const cv=d.cat||'';
  openDrawer(isNew?'납부 항목 추가':'납부 항목 수정',`<form id="dueF" class="fg" data-id="${esc(d.id)}" onsubmit="return false"><label class="wide"><span>항목명 *</span><input name="name" value="${esc(d.name)}" maxlength="30" placeholder="예: 가스비, 자동차세, 월세(직접 이체)"></label><label><span>예상 금액 (원)</span><input name="amount" inputmode="numeric" value="${esc(fmtN(d.amount))}" placeholder="모르면 비워 두기"></label><label><span>반복</span><select name="repeat"><option value="monthly" ${d.repeat==='monthly'?'selected':''}>매월</option><option value="once" ${d.repeat==='once'?'selected':''}>한 번 (날짜 지정)</option></select></label><label data-r="monthly" ${d.repeat==='monthly'?'':'hidden'}><span>매월 마감일 (1~31)</span><input name="day" inputmode="numeric" maxlength="2" value="${d.day||''}"></label><label data-r="once" ${d.repeat==='once'?'':'hidden'}><span>마감일</span><input type="date" name="date" value="${esc(d.date)}"></label><label><span>지출로 기록할 카테고리</span><select name="cat"><option value="">납부할 때 고르기</option>${['fix','var'].map(t=>`<optgroup label="${TY[t].n}">${S.cats[t].filter(c=>!c.off).map(c=>`<option value="${t}:${esc(c.id)}" ${cv===t+':'+c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></label><label><span>결제수단</span><select name="pay"><option value="">납부할 때 고르기</option>${payChoices('fix',true).map(p=>`<option value="${esc(p.id)}" ${p.id===d.pay?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label class="wide"><span>메모</span><input name="memo" value="${esc(d.memo)}" maxlength="80" placeholder="예: 가상계좌로 납부, 고지서 앱에서 확인"></label></form><p class="note">자동이체로 빠지는 돈은 등록하지 않아도 돼요. 내가 직접 챙겨야 하는 것만 넣어 두세요.</p>`,`${isNew?'':`<button type="button" data-duedel="${esc(d.id)}">삭제</button>`}<button type="button" class="pri" data-duesave>${isNew?'추가':'저장'}</button>`)}
async function dueSaveForm(){const f=$('#dueF');if(!f)return;const g=n=>f.elements[n].value,old=(S.dues||[]).find(x=>x.id===f.dataset.id)||{};
  const d=normDue({...old,id:f.dataset.id,name:g('name'),amount:g('amount'),repeat:g('repeat'),day:int(g('day')),date:g('date'),cat:g('cat'),pay:g('pay'),memo:g('memo'),start:old.start,paid:old.paid||{}});
  if(!d){toast(!g('name').trim()?'항목명을 적어 주세요.':'마감일을 확인해 주세요.');return}if(await dueSaveList([d],old.id?'납부 항목을 저장했어요.':`${d.name}을(를) 추가했어요. ${dueWhen(d)} 마감이에요.`))drw.close()}
/* 납부 완료: 회차에 표시하고, 고르면 지출 내역에도 1건 기록 */
async function duePaid(id,k,f){if(guardDemo())return false;const d=(S.dues||[]).find(x=>x.id===id);if(!d)return false;const g=n=>f.elements[n];
  const amt=toInt(g('amt').value),date=isYmd(g('date').value)?g('date').value:TODAY,rec=g('rec').checked;
  if(rec&&!amt){toast('지출로 기록하려면 금액을 넣어 주세요.');g('amt').focus();return false}
  let e=null;if(rec){const{type,cat}=splitCat(g('cat').value);if(!cat){toast('카테고리를 골라 주세요.');return false}e={id:'e'+uid8(),date,type,cat,pay:g('pay').value,place:d.name,amount:amt,ex:false,feel:'',tags:[],at:Date.now()}}
  const nd={...d,paid:{...d.paid,[k]:{d:date,amt:amt||null,e:e?e.id:''}},cat:e?e.type+':'+e.cat:d.cat,pay:e?e.pay:d.pay,amount:d.amount||amt||null};
  try{if(e)await putEntry(e);const ok=await dueSaveList([nd],`${d.name} ${occLabel({k})}납부 완료로 표시했어요.${e?` ${TY[e.type].n} ${won(amt)}도 기록했어요.`:''}`);dueDlgDraw();return ok}catch(er){fail(er);return false}}
async function dueUndo(id,k){if(guardDemo())return;const d=(S.dues||[]).find(x=>x.id===id);if(!d)return;const p={...d.paid};delete p[k];if(await dueSaveList([{...d,paid:p}]))toast('납부 완료를 취소했어요. 기록한 지출 내역은 그대로 남아 있어요.')}
async function dueDel(id){if(guardDemo())return;const prevS=S;S={...S,dues:(S.dues||[]).filter(d=>d.id!==id)};drw.close();try{await saveS();render(true);toast('납부 항목을 삭제했어요. 지난 지출 기록은 그대로 남아요.')}catch(e){S=prevS;fail(e)}}
/* 접속 시 팝업: 마감 임박(D-3) · 기한 지난 미납이 있으면 한 번. '오늘은 그만 보기'를 누르면 오늘은 다시 안 띄움 */
let dueShown=false;
function dueDlgEl(){let el=$('#dueDlg');if(!el){document.body.insertAdjacentHTML('beforeend','<dialog id="dueDlg" aria-labelledby="dueDlgT"><div class="sh"><div class="shb"><div class="shh"><b id="dueDlgT">납부 마감 알림</b><button type="button" class="ic ghost" data-dueclose aria-label="닫기">✕</button></div><div id="dueDlgB"></div></div><div class="shf"><button type="button" class="ghost" data-duesnooze>오늘은 그만 보기</button><button type="button" class="pri" data-dueclose>확인</button></div></div></dialog>');el=$('#dueDlg');el.addEventListener('click',ev=>{if(ev.target===el)el.close()})}return el}
function dueDlgDraw(){const el=$('#dueDlg');if(!el||!el.open)return;const L=dueNow(),W=wfDueNow(true);if(!L.length&&!W.length){$('#dueDlgB').innerHTML=`<p class="bflash" role="status">✓ 지금 챙길 납부·복지 마감이 모두 끝났어요.</p>`;return}
  const over=L.filter(o=>occState(o)==='over').length;$('#dueDlgB').innerHTML=(L.length?`<p class="note" style="margin:0 0 6px">${over?`기한이 지난 미납 ${over}건`:''}${over&&L.length>over?' · ':''}${L.length>over?`마감이 3일 안 남은 ${L.length-over}건`:''}이 있어요. 냈다면 <b>납부 완료</b>를 눌러 지출 내역에도 바로 남기세요.</p><div class="duelist">${L.map(o=>dueRowHTML(o)).join('')}</div>`:'')
    +(W.length?`<h3 class="h3s"${L.length?'':' style="margin-top:0"'}>회사 복지 마감 ${W.length}건</h3><div class="duelist">${W.map(wfDueRowHTML).join('')}</div>`:'')}
function dueAuto(){try{maybeMigrate8();wfSeedAuto()}catch(e){}if(dueShown||!loaded||!sReady||demo||window.SS_DEMO_PAGE||lsGet('ss-due-snooze')===TODAY)return;if(dlg.open||drw.open)return;dueShown=true;if(!dueNow().length&&!wfDueNow(true).length)return;const el=dueDlgEl();if(!el.open)el.showModal();dueDlgDraw()}
function dueBell(){return[...wfDueNow().filter(o=>!o.monthly).map(o=>({title:`${o.w.name} ${o.n<0?`마감 ${-o.n}일 지남`:`마감 ${dDayTxt(o.n)}`}`,reason:`회사 복지 · ${+o.due.slice(5,7)}월 ${+o.due.slice(8)}일까지 신청·사용`,amount:o.w.limit,amtLabel:'한도',link:'welfare'})),...dueNow().map(o=>({title:`${o.d.name} ${occLabel(o)}납부 ${occDays(o)<0?`${-occDays(o)}일 지남`:dDayTxt(occDays(o))}`,reason:`${+o.due.slice(5,7)}월 ${+o.due.slice(8)}일 마감 · ${dueWhen(o.d)}`,amount:o.d.amount,amtLabel:'예상 금액',act:'due',did:o.d.id,dk:o.k,link:'expense'}))]}
function openDuePay(id,k,host){const d=(S.dues||[]).find(x=>x.id===id);if(!d)return;const row=host&&host.closest('.duerow');if(row){const ex=row.querySelector('.duepay');if(ex){ex.remove();return}row.insertAdjacentHTML('beforeend',duePayForm(d,k));row.querySelector('[name=amt]').focus();return}
  openDrawer(`${d.name} 납부 완료`,duePayForm(d,k))}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-duepay],[data-duepayok],[data-duepayx],[data-dueundo],[data-dueedit],[data-duesave],[data-duedel],[data-dueai],[data-dueqok],[data-dueqx],[data-dueclose],[data-duesnooze]');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.duepay){if(guardDemo())return;openDuePay(d.duepay,d.k,b.closest('.duerow')?b:null)}
  else if(d.duepayok!==undefined){const f=b.closest('.duepay'),inDrawer=!!f.closest('#drawer')&&!f.closest('.duerow');duePaid(f.dataset.due,f.dataset.k,f).then(ok=>{if(ok&&inDrawer&&drw.open)drw.close()})}
  else if(d.duepayx!==undefined){const f=b.closest('.duepay');if(f.closest('#drawer')&&!f.closest('.duerow'))drw.close();else f.remove()}
  else if(d.dueundo)dueUndo(d.dueundo,d.k);else if(d.dueedit)openDue(d.dueedit);else if(d.duesave!==undefined)dueSaveForm();
  else if(d.duedel){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 삭제';return}dueDel(d.duedel)}
  else if(d.dueai!==undefined)dueAi();else if(d.dueqx!==undefined){DQ=[];duePrevDraw()}
  else if(d.dueqok!==undefined){const L=dqRead();if(L.some(x=>!x)){toast('항목명과 마감일을 확인해 주세요.');return}dueSaveList(L,L.length>1?`납부 항목 ${L.length}건을 등록했어요.`:`${L[0].name}을(를) 등록했어요. ${dueWhen(L[0])} 마감이에요.`).then(ok=>{if(ok){DQ=[];const q=$('#dueQ');if(q)q.value=''}})}
  else if(d.dueclose!==undefined)$('#dueDlg').close();else if(d.duesnooze!==undefined){lsSet('ss-due-snooze',TODAY);$('#dueDlg').close();toast('오늘은 다시 알리지 않을게요. 내일 또 확인해 드려요.')}},true);
document.addEventListener('change',e=>{const t=e.target;if(t.name==='repeat'&&(t.closest('#dueF')||t.closest('.dqf'))){const f=t.closest('form');f.querySelectorAll('[data-r]').forEach(l=>l.hidden=l.dataset.r!==t.value)}
  else if(t.name==='cat'&&t.closest('.duepay')){const f=t.closest('.duepay'),ty=splitCat(t.value).type,p=f.querySelector('[name=pay]');p.outerHTML=paySel(p.value,ty,'pay')}});
document.addEventListener('input',e=>{const t=e.target;if((t.name==='amt'&&t.closest('.duepay'))||(t.name==='amount'&&(t.closest('#dueF')||t.closest('.dqf'))))t.value=fmtN(toInt(t.value))});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.id==='dueQ'){e.preventDefault();dueAi()}});

/* ========== 4) 건의사항 보내기 ========== */
const FBK={bug:'버그 신고',idea:'개선 아이디어',question:'질문',other:'기타'};
function fbDraft(){try{return JSON.parse(lsGet('ss-fb-draft')||'{}')||{}}catch(e){return{}}}
function feedbackCell(span='s12'){const d=fbDraft(),can=!!window.SS_FEEDBACK;
  const body=`<p class="note" style="margin:0 0 10px">쓰면서 불편했던 점, 바랐던 기능, 버그를 알려 주세요. 관리자에게 바로 전달돼요.${can?'':window.SS_DEMO_PAGE?' 체험 화면에서는 보낼 수 없고, 로그인한 뒤 보낼 수 있어요.':' 이 화면에서는 보낼 수 없어요. 웹 버전에 로그인한 뒤 보내 주세요.'}</p>
  <form id="fbF" class="fg" onsubmit="return false"><label><span>유형</span><select name="kind">${Object.entries(FBK).map(([k,l])=>`<option value="${k}" ${d.kind===k?'selected':''}>${l}</option>`).join('')}</select></label><label><span>제목</span><input name="title" maxlength="80" value="${esc(d.title||'')}" placeholder="한 줄 요약"></label><label class="wide"><span>내용 *</span><textarea name="message" maxlength="3000" placeholder="어떤 화면에서 무엇을 했을 때 어떤 일이 있었는지 적어 주시면 고치기 쉬워요.">${esc(d.message||'')}</textarea></label><label class="wide"><span>답변받을 연락처 (선택)</span><input name="contact" maxlength="120" value="${esc(d.contact||'')}" placeholder="이메일 등 · 비워 두면 답장 없이 확인만 해요"></label></form>
  <p class="note" id="fbMsg" role="status" style="min-height:20px"></p><div class="acts sact"><button type="button" class="pri" data-fbsend ${can?'':'disabled'}>건의사항 보내기</button></div>`;
  return cell(span,'건의사항 보내기',body,{en:'feedback'})}
function fbSave(){const f=$('#fbF');if(!f)return;lsSet('ss-fb-draft',JSON.stringify({kind:f.elements.kind.value,title:f.elements.title.value,message:f.elements.message.value,contact:f.elements.contact.value}))}
async function fbSend(btn){const f=$('#fbF'),m=$('#fbMsg');if(!f||btn.disabled)return;const p={kind:f.elements.kind.value,title:f.elements.title.value.trim(),message:f.elements.message.value.trim(),contact:f.elements.contact.value.trim(),page};
  if(p.message.length<5){m.textContent='내용을 5자 이상 적어 주세요.';f.elements.message.focus();return}if(!window.SS_FEEDBACK){m.textContent='이 화면에서는 보낼 수 없어요.';return}
  btn.disabled=true;btn.textContent='보내는 중…';m.textContent='';
  try{const r=await window.SS_FEEDBACK.send(p);lsSet('ss-fb-draft','');f.reset();for(const n of['title','message','contact'])f.elements[n].value='';m.textContent=r.emailed?'보냈어요. 소중한 의견 고마워요!':'건의사항을 받았어요. 관리자가 확인할게요. 고마워요!';okToast('건의사항을 보냈어요.')}
  catch(e){const c=e&&e.code;m.textContent=c==='rate_limited'?'짧은 시간에 너무 많이 보냈어요. 10분 뒤에 다시 보내 주세요.':c==='bad_request'?'내용을 확인해 주세요.':'보내지 못했어요. 쓴 내용은 이 브라우저에 남겨 뒀으니 잠시 후 다시 보내 주세요.'}
  finally{btn.disabled=false;btn.textContent='건의사항 보내기'}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-fbsend]');if(!b)return;ev.stopImmediatePropagation();fbSend(b)},true);
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#fbF'))fbSave()});
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#fbF'))fbSave()});

/* ========== 5) 기록 수단 · 계좌 AI 자동 생성 ==========
   "신한 딥드림 신용카드(결제일 14일), 카카오뱅크 생활비 통장, 토스페이" → 카드 · 간편결제 · 계좌 · 현금으로 나눠 미리보기.
   이미 같은 이름이 있으면 '이미 있음'으로 표시하고 체크를 풀어 둔다. 체크해서 반영하면 새 이름은 추가, 같은 이름은 빈 정보만 채워 합친다. */
const PG={busy:false,res:null,err:'',src:''};
const BANKS=['카카오뱅크','케이뱅크','토스뱅크','KB국민','국민','신한','우리','하나','NH농협','농협','IBK기업','기업','SC제일','씨티','새마을금고','신협','우체국','수협','부산','대구','경남','광주','전북','제주','iM뱅크','미래에셋','삼성증권','키움','한국투자','NH투자'];
const PAYS=['토스페이','네이버페이','카카오페이','삼성페이','애플페이','페이코','PAYCO','쿠페이','쿠팡페이','SSG페이','스마일페이','L.pay','엘페이','제로페이','페이북','토스'];
const PG_KIND={credit:'신용카드',check:'체크카드',pay:'간편결제',bank:'계좌',other:'현금·기타'};
/* 계좌 용도: 앱 선택지는 checking(생활비·입출금) · salary(월급) · deposit(예금·비상금·저축) · installment(적금) · other.
   '급여지연'처럼 급여가 들어간 설명 낱말 때문에 월급 통장으로 잡히지 않게, 월급은 "월급통장 · 급여 계좌 · 월급 받는"처럼 분명할 때만. */
function acctUse(t){t=String(t||'');if(/적금/.test(t))return'installment';if(/비상금|저축|예금|세이프\s*박스|파킹|목돈|모으|모아/.test(t))return'deposit';
  if(/월급\s*통장|급여\s*(?:통장|계좌)|(?:월급|급여)\s*(?:받|들어|입금되)/.test(t))return'salary';if(/생활비|입출금|주거래|카드\s*값|용돈|통장/.test(t))return'checking';return'checking'}
/* 은행·기관 약칭 → 정식 이름 */
const INST=[[/카뱅|카카오\s*뱅크|카카오/,'카카오뱅크'],[/케뱅|케이\s*뱅크|K\s*뱅크/i,'케이뱅크'],[/토스\s*뱅크|토스/,'토스뱅크'],[/KB\s*국민|국민|KB/i,'KB국민은행'],[/신한/,'신한은행'],[/우리/,'우리은행'],[/하나/,'하나은행'],
  [/NH\s*농협|농협|NH/i,'NH농협은행'],[/IBK\s*기업|기업은행|IBK/i,'IBK기업은행'],[/SC\s*제일|제일은행/i,'SC제일은행'],[/씨티/,'한국씨티은행'],[/새마을/,'새마을금고'],[/신협/,'신협'],[/우체국/,'우체국'],[/수협/,'수협은행'],
  [/부산/,'부산은행'],[/대구|iM\s*뱅크/i,'iM뱅크'],[/경남/,'경남은행'],[/광주/,'광주은행'],[/전북/,'전북은행'],[/제주/,'제주은행'],[/미래에셋/,'미래에셋증권'],[/삼성증권/,'삼성증권'],[/키움/,'키움증권'],[/한국투자|한투/,'한국투자증권'],[/NH투자/,'NH투자증권']];
const instOf=t=>{for(const[re,n]of INST)if(re.test(t))return n;return''};
const CARD_ISS=/(신한|삼성|현대|KB\s*국민|국민|롯데|우리|하나|BC|비씨|NH\s*농협|농협|IBK\s*기업|카카오뱅크|카뱅|토스|씨티)/;
/* 한 수단의 시작이 되는 조각: 브랜드(은행·페이·카드사)나 "○○통장/적금/카드/페이/박스"가 있고, 설명하는 말(~이고, ~용도, 입금해 …)이 아닌 것 */
const PG_PRODUCT=/통장|적금|예금|카드|페이|박스|계좌|CMA|파킹|현금|지갑|은행|뱅크|증권/i;
const PG_DESC=/이고|이야|이에요|입니다|용도|위한|위해|대비|해야|해줘|써줘|입금|이체|저축해|모으는|모아|씩|매월|매달|\d+\s*일/;
const pgAnchor=t=>(PAYS.some(x=>t.toLowerCase().includes(x.toLowerCase()))||!!instOf(t)||PG_PRODUCT.test(t))&&!/^(?:계좌|통장|카드)(?:이고|이야|예요|입니다)/.test(t.trim());
/* 글 → 수단별 덩어리. 쉼표·줄바꿈으로 나눈 뒤, 브랜드·상품명이 없는 조각이나 설명만 있는 조각은 앞 수단의 설명으로 붙인다(가운뎃점 · 은 나누지 않음) */
function pgSplit(text){const out=[];for(let p of String(text||'').split(/\n+|[,;]|\s\/\s|\s그리고\s/)){p=p.trim().replace(/^[\s\-*•\d.)]+/,'');if(!p)continue;
    const starts=pgAnchor(p)&&!(out.length&&PG_DESC.test(p.split(/\s+/)[0]))&&!(out.length&&/^(?:계좌|통장)/.test(p));if(!out.length||starts)out.push(p);else out[out.length-1]+=' '+p}return out}
/* 이름: 앞쪽 명사구에서 상품명(통장·적금·박스 …)까지만. 숫자·설명 말이 나오면 멈춘다 */
function pgName(t){const toks=t.replace(/[(（][^)）]*[)）]/g,' ').replace(/\s+/g,' ').trim().split(' '),lead=[];let stopped=false;for(const w of toks){if(/\d|^(?:매월|매달|월|주|이건|이거)$/.test(w)||PG_DESC.test(w)||/(?:이고|이야|용|으로|에서|에|로)$/.test(w)&&lead.length&&!PG_PRODUCT.test(w)){stopped=true;break}lead.push(w);if(lead.length>=6){stopped=true;break}}
  /* 설명 없이 이름만 적었으면(짧은 덩어리) 그대로, 설명이 이어지면 상품명(통장·적금·박스 …)까지만 */
  let last=-1;lead.forEach((w,i)=>{if(PG_PRODUCT.test(w))last=i});const pick=!stopped&&lead.length<=4?lead:last>=0?lead.slice(0,last+1):lead.slice(0,3);
  const full=pick.join(' ').replace(/세이프\s+박스/,'세이프박스').replace(/(?:이고|이야)$/,'').trim(),short=full.replace(/\s+(?:신용|체크)카드$/,'');
  return(short!==full&&(short.split(' ').length<2||CARD_ISS.test(short)&&short.replace(CARD_ISS,'').trim()==='')?full:short).slice(0,30)}
/* 메모: 이체일 · 자동/수동 · 금액 · 목적 · 배경을 빠짐없이 짧게 */
function pgMemo(t,kind){const parts=[],paren=[...t.matchAll(/[(（]([^)）]*)[)）]/g)].map(m=>m[1].trim()).filter(x=>x&&!/결제일/.test(x));
  const day=/(?:매월|매달)?\s*(\d{1,2})\s*일(?!\s*결제)/.exec(t),how=/자동\s*이체/.test(t)?'자동이체':/수동\s*이체|직접\s*이체/.test(t)?'수동이체':/이체/.test(t)?'이체':/입금/.test(t)?'입금':'';
  if(day&&kind!=='credit'&&kind!=='check')parts.push(`매월 ${+day[1]}일${how?' '+how:''}`);else if(how&&kind==='bank')parts.push(how);
  const am=new RegExp(WON_RE).exec(t);if(am){const v=korWon(am[1]),after=t.slice(am.index,am.index+am[0].length+12),vb=s_=>/입금|넣/.test(s_)?'입금':/저축/.test(s_)?'저축':/출금|빠져/.test(s_)?'출금':'';
    if(v)parts.push(`월 ${v%10000===0?v/10000+'만원':won(v)} ${vb(after)||vb(t)||'납입'}`)}
  const why=(()=>{const i=t.search(/\s*(?:등\s*)?(?:을|를)?\s*(?:위한|위해|대비)/);if(i<0)return'';let s=t.slice(0,i);const cut=Math.max(s.lastIndexOf('이고 '),s.lastIndexOf('이며 '),s.lastIndexOf('용도 '),s.lastIndexOf(', '));if(cut>=0)s=s.slice(cut).replace(/^(?:이고|이며|용도|,)\s*/,'');return s.replace(/\s*등$/,'').trim()})();
  const goal=/비상금/.test(t)?'비상금':/저축\s*용|저축\s*목적|저축\s*하/.test(t)?'저축용':(/생활비|용돈|여행\s*자금|목돈|월급|급여\s*통장|카드\s*값/.exec(t)||[])[0]||'';
  if(goal&&why)parts.push(`${goal}(${why} 대비)`);else if(goal)parts.push(goal);else if(why)parts.push(`${why} 대비`);
  for(const x of paren)if(!parts.some(p=>p.includes(x)))parts.push(x);return parts.join(' · ').slice(0,200)}
function pgRules(text){const out=[];for(const raw of pgSplit(text)){const name=pgName(raw);if(!name)continue;
    const bd=/결제일\s*(?:은|:)?\s*(\d{1,2})|(\d{1,2})\s*일\s*결제/.exec(raw),pay=PAYS.find(x=>raw.toLowerCase().includes(x.toLowerCase())),isBankish=/통장|계좌|적금|예금|세이프\s*박스|박스|파킹|CMA|뱅크|은행|저축|비상금/.test(raw);
    const kind=/현금|지갑/.test(raw)&&!isBankish?'other':/카드(?!\s*값)/.test(raw)&&!/통장|계좌/.test(raw)?(/체크/.test(raw)?'check':'credit'):pay&&!isBankish?'pay':isBankish||instOf(raw)?'bank':'other';
    const iss=kind==='credit'||kind==='check'?((CARD_ISS.exec(raw)||[])[1]||'').replace(/카뱅/,'카카오뱅크').replace(/\s+/g,''):'';
    out.push({name,kind,issuer:iss?(/카드$/.test(iss)?iss:iss+'카드'):'',billDay:bd?+(bd[1]||bd[2]):null,bank:kind==='bank'?instOf(raw):'',use:kind==='bank'?acctUse(raw):'',memo:pgMemo(raw,kind),acct:''})}
  return out.slice(0,20)}
function pgNorm(list){const K=Object.keys(PG_KIND),U=['checking','salary','deposit','installment','cash','other'];const seen=new Set();
  return(Array.isArray(list)?list:[]).filter(x=>x&&typeof x==='object').slice(0,20).map(x=>{const name=clip(x.name,30).trim();const kind=K.includes(x.kind)?x.kind:'other';
    return{name,kind,issuer:clip(x.issuer,20),billDay:+x.billDay>=1&&+x.billDay<=31?Math.round(+x.billDay):null,bank:clip(x.bank||x.institution,20),use:U.includes(x.use)?x.use:(kind==='bank'?'checking':''),memo:clip(x.memo,200),acct:clip(x.payAccount||x.acct,30)}}).filter(x=>{const k=nkey(x.name);if(!x.name||seen.has(k))return false;seen.add(k);return true})}
/* AI가 설명 조각('긴급상황' 같은)을 별도 수단으로 만들었으면 앞 수단의 메모로 되돌린다: 규칙으로 나눈 덩어리 수보다 많고, 이름에 브랜드·상품명이 없는 현금·기타 항목 */
function pgGuard(L,text){const chunks=pgSplit(text),n=chunks.length;
  /* 월급 통장이라고 분명히 말하지 않았는데 salary로 온 경우(예: '급여지연 대비 비상금') → 글에서 다시 판단 */
  for(const x of L){if(PG_DESC.test(x.name))x.name=pgName(x.name)||x.name;if(x.kind==='bank'&&x.bank)x.bank=instOf(x.bank)||x.bank}
  for(const x of L)if(x.kind==='bank'&&x.use==='salary'){const c=chunks.find(c=>nkey(c).includes(nkey(x.name).slice(0,4)))||text;if(acctUse(c)!=='salary')x.use=acctUse(c)}
  if(L.length<=n)return L;const out=[];for(const x of L){const frag=(x.kind==='other')&&!pgAnchor(x.name)&&!/현금|지갑/.test(x.name)&&out.length;
    if(frag&&out.length+(L.length-L.indexOf(x))>n){const p=out[out.length-1];if(!nkey(p.memo).includes(nkey(x.name)))p.memo=clip([p.memo,x.name].filter(Boolean).join(' · '),200)}else out.push(x)}return out}
const PG_PROMPT=`사용자가 가계부 앱에 등록할 기록 수단(카드 · 간편결제 · 계좌 · 현금)을 적은 글이야. 글에 적힌 수단을 등록용 항목으로 정리해 줘.
나누는 기준 (아주 중요)
- 항목 하나 = 실제 카드·페이·통장·현금 하나. 한 수단을 설명하면서 목적·배경·이체일·금액을 길게 적어도 절대 여러 항목으로 나누지 마.
- "급여지연·긴급상황·상해 및 사고 등을 위한 비상금"처럼 가운뎃점·쉼표로 나열된 목적/이유는 그 통장의 memo야. '긴급상황' 같은 낱말을 별도 수단(현금·기타)으로 만들지 마.
- 여러 항목은 서로 다른 수단 이름(브랜드·상품명)이 분명히 나열됐을 때만 만들어.
필드
- name: 수단을 알아볼 짧은 이름. 은행 약칭 + 상품명 정도로 (예: "카뱅 청년미래적금", "카카오 세이프박스", "신한 딥드림", "국민 월급통장"). "~용도이고", "~위한거", 금액·날짜 같은 설명은 넣지 마.
- kind: credit(신용카드) | check(체크카드) | pay(간편결제) | bank(계좌: 통장·적금·예금·세이프박스·파킹통장·CMA 포함) | other(현금 등). "계좌이고", "적금", "세이프 박스"면 bank.
- bank: 계좌면 은행·기관 정식 이름 (카뱅·카카오 → 카카오뱅크, 케뱅 → 케이뱅크, 토스 → 토스뱅크, 국민·KB → KB국민은행, 신한 → 신한은행, 농협 → NH농협은행). issuer: 카드면 카드사(신한카드 등). billDay: 신용카드 결제일 숫자.
- use: 계좌 용도. installment(적금) | deposit(예금·비상금·저축·세이프박스·파킹) | salary(월급이 들어오는 통장이라고 분명히 말할 때만) | checking(생활비·입출금) | other.
  "급여지연 대비 비상금"은 salary가 아니라 deposit. 비상금·저축 목적을 salary로 넣지 마.
- memo: 계좌 운영에 필요한 내용을 빠짐없이 짧게: 이체일 · 자동/수동이체 · 금액 · 목적 · 배경. 예: "매월 12일 자동이체 · 월 50만원 입금 · 저축용", "매월 12일 수동이체 · 월 30만원 저축 · 비상금(급여지연·긴급상황·상해 및 사고 대비)". 사용자가 메모에 써 달라고 한 내용은 반드시 넣어.
- payAccount: 카드 대금이 빠지는 계좌 이름이 적혀 있으면 그 이름, 없으면 "".
- 카드번호·계좌번호는 옮겨 적지 마. 글에 없는 수단·값은 만들지 마(모르면 빈 문자열·null).
예시
입력: "토스페이, 신한 딥드림 신용카드(결제일 14일)" → items 2개: {"name":"토스페이","kind":"pay"}, {"name":"신한 딥드림","kind":"credit","issuer":"신한카드","billDay":14}
입력: "케뱅 파킹통장 여행 자금 모으는 중이고 매달 20만원씩 넣어" → items 1개: {"name":"케뱅 파킹통장","kind":"bank","bank":"케이뱅크","use":"deposit","memo":"월 20만원 입금 · 여행 자금"}
반드시 이 형식의 JSON 하나만 답해: {"items":[{"name":"","kind":"bank","issuer":"","billDay":null,"bank":"","use":"","payAccount":"","memo":""}]}`;
const pgDupOf=x=>S.pays.find(p=>nkey(p.name)===nkey(x.name));
function pgMark(list){return list.map(x=>({...x,dup:!!pgDupOf(x),on:!pgDupOf(x)}))}
function pmGenHTML(where){const R=PG.res;let h=`<details class="aipaste aigen" ${R||PG.err?'open':''}><summary>붙여넣기 / 한 줄 설명으로 자동 생성</summary><p class="note" style="margin:6px 0 8px">평소 쓰는 카드·페이·통장을 자유롭게 적거나 붙여넣으면 AI가 신용·체크카드, 간편결제, 계좌, 현금으로 나눠 보여 드려요. 카드번호·계좌번호는 적지 마세요. 알아볼 수 있는 이름이면 충분해요.</p>
  <textarea id="pgText" maxlength="2000" placeholder="예) 신한 딥드림 신용카드(결제일 14일), 카카오뱅크 생활비 통장, 토스페이, 네이버페이, 국민 월급통장">${esc(lsGet('ss-pg-draft')||'')}</textarea><div class="acts" style="margin-top:8px"><button type="button" class="pri" data-pgrun ${PG.busy?'disabled':''}>${PG.busy?'분류하는 중…':'AI로 분류하기'}</button></div>`;
  if(PG.err)h+=`<p class="benerr" role="alert">${esc(PG.err)}</p>`;
  if(R){const n=R.filter(x=>x.on).length;h+=`<div class="pgprev" id="pgPrev"><p class="note" style="margin:10px 0 6px">${PG.src==='rules'?'AI 대신 기본 규칙으로 나눴어요. 꼭 확인해 주세요. ':''}${R.length}개를 찾았어요. 체크한 것만 반영돼요. <b>이미 있음</b> 표시는 같은 이름이 등록돼 있다는 뜻이고, 체크하면 새로 만들지 않고 빈 정보(카드사·결제일·은행·용도)만 채워 합쳐요.</p>
    ${R.map((x,i)=>`<div class="scanit ${x.dup?'dupr':''} ${x.on?'':'offit'}" data-pgi="${i}"><label class="sck"><input type="checkbox" name="on" ${x.on?'checked':''} aria-label="${esc(x.name)} 반영"></label><div class="scf"><label class="scp"><span>이름${x.dup?' <b class="neg">이미 있음</b>':''}</span><input name="name" value="${esc(x.name)}" maxlength="30"></label><label><span>종류</span><select name="kind">${Object.entries(PG_KIND).map(([k,l])=>`<option value="${k}" ${x.kind===k?'selected':''}>${l}</option>`).join('')}</select></label>${x.kind==='credit'||x.kind==='check'?`<label><span>카드사</span><input name="issuer" value="${esc(x.issuer)}" maxlength="20"></label><label><span>결제일 (매월)</span><input name="billDay" inputmode="numeric" maxlength="2" value="${x.billDay||''}" placeholder="${x.kind==='credit'?'예: 14':'—'}"></label>`:x.kind==='bank'?`<label><span>은행 / 기관</span><input name="bank" value="${esc(x.bank)}" maxlength="20"></label><label><span>용도</span><select name="use">${[['checking','생활비 · 입출금'],['salary','월급 통장'],['deposit','예금 · 비상금 · 저축'],['installment','적금'],['other','기타']].map(([v,l])=>`<option value="${v}" ${x.use===v?'selected':''}>${l}</option>`).join('')}</select></label>`:''}<label class="wide"><span>메모 (이체일 · 금액 · 목적)</span><input name="memo" value="${esc(x.memo)}" maxlength="200"></label></div></div>`).join('')}
    <div class="acts" style="margin-top:10px"><button type="button" class="pri" data-pgapply ${n?'':'disabled'}>${n?`체크한 ${n}개 반영`:'반영할 항목을 체크해 주세요'}</button><button type="button" class="ghost" data-pgclear>미리보기 닫기</button></div></div>`}
  return h+'</details>'}
function pgRedraw(){for(const el of $$('.aigen.aipaste')){if(!el.querySelector('#pgText'))continue;el.outerHTML=pmGenHTML()}}
function pgRead(){const R=PG.res;if(!R)return;for(const r of $$('#pgPrev [data-pgi]')){const x=R[+r.dataset.pgi],g=n=>r.querySelector(`[name=${n}]`);if(!x)continue;x.on=g('on').checked;x.name=g('name').value.trim();x.kind=g('kind').value;if(g('issuer'))x.issuer=g('issuer').value.trim();if(g('billDay'))x.billDay=int(g('billDay').value)||null;if(g('bank'))x.bank=g('bank').value.trim();if(g('use'))x.use=g('use').value;x.memo=g('memo').value.trim();x.dup=!!pgDupOf(x)}}
async function pgRun(){if(PG.busy)return;const tx=(($('#pgText')||{}).value||'').trim();if(tx.length<2){toast('쓰는 카드·페이·통장을 적어 주세요.');return}lsSet('ss-pg-draft',tx);PG.busy=true;PG.err='';pgRedraw();
  try{const prompt=PG_PROMPT+'\n\n입력:\n'+tx.slice(0,2000);
    const r=await aiTry(prompt,{modelTier:'quick',cache:false});let L=r.ok?pgGuard(pgNorm(r.r.items),tx):[];
    if(L.length)PG.src='ai';else{L=pgNorm(pgRules(tx));PG.src='rules';if(!r.ok&&r.code!=='unavailable'&&r.code!=='off')PG.err=aiWhy(r.code)}
    PG.res=pgMark(L);if(!L.length)PG.err='수단을 찾지 못했어요. 쉼표로 나눠 적어 주세요.'}
  finally{PG.busy=false;pgRedraw()}}
/* 반영: 새 이름은 추가 + 유형별 목록(기록하기 버튼)에 넣고, 같은 이름은 빈 정보만 채운다 */
function pgMerge(s,list){let pays=[...s.pays];const info={...(s.acctInfo||{})},added=[],merged=[];const idOfName=n=>(pays.find(p=>nkey(p.name)===nkey(n))||{}).id||'';
  for(const x of list){const kind=x.kind==='credit'||x.kind==='check'?'card':x.kind==='pay'?'pay':x.kind==='bank'?'bank':'other',ex=pays.find(p=>nkey(p.name)===nkey(x.name));
    if(ex){const u={...ex};if(kind==='card'){if(!u.issuer&&x.issuer)u.issuer=x.issuer;if(!u.billDay&&x.billDay)u.billDay=x.billDay;if(!u.ctype&&ex.kind==='card')u.ctype=x.kind}if(!u.desc&&x.memo)u.desc=x.memo;pays=pays.map(p=>p.id===ex.id?normPay(u):p);
      if(kind==='bank'){const i=info[ex.id]||infoOf(ex.id);info[ex.id]={...i,inst:i.inst||x.bank,memo:i.memo||x.memo,type:i.type&&i.type!=='checking'?i.type:(x.use||i.type||'checking')}}merged.push(ex.id);continue}
    const id='p'+uid8()+added.length;pays.push(normPay({id,name:x.name,kind,ctype:kind==='card'?x.kind:'',billDay:kind==='card'?x.billDay:null,issuer:kind==='card'?x.issuer:'',desc:x.memo||'',benefits:[]}));
    if(kind==='bank')info[id]={...infoOf(id),type:x.use||'checking',inst:x.bank||'',memo:x.memo||''};added.push({id,kind,x})}
  for(const a of added)if(a.kind==='card'&&a.x.acct){const aid=idOfName(a.x.acct);if(aid)pays=pays.map(p=>p.id===a.id?normPay({...p,acct:aid}):p)}
  const G={};for(const t of TO4){const cur=(s.payGroups||{})[t];if(!cur)continue;const want=added.filter(a=>t==='var'?a.kind!=='bank':t==='fix'?true:a.kind==='bank'||a.kind==='other');G[t]=[...cur,...want.filter(a=>!cur.some(c=>c.id===a.id)).map(a=>({id:a.id,show:true}))]}
  return{s:{...s,pays,acctInfo:info,payGroups:{...(s.payGroups||{}),...G}},added:added.length,merged:merged.length}}
async function pgApply(){if(guardDemo())return;pgRead();const L=(PG.res||[]).filter(x=>x.on&&x.name);if(!L.length){toast('반영할 항목을 체크해 주세요.');return}
  const prevS=S,r=pgMerge(S,L);S=r.s;try{await saveS();PG.res=null;lsSet('ss-pg-draft','');dirtySet=false;render(true);okToast(`기록 수단 ${r.added}개를 추가${r.merged?`하고 ${r.merged}개는 기존 항목에 합쳤`:'했'}어요. 기록하기에 바로 보여요.`)}catch(e){S=prevS;fail(e)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-pgrun],[data-pgapply],[data-pgclear]');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.pgrun!==undefined)pgRun();else if(d.pgapply!==undefined)pgApply();else{PG.res=null;PG.err='';pgRedraw()}},true);
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#pgPrev')){pgRead();pgRedraw()}});
document.addEventListener('input',e=>{if(e.target.id==='pgText')lsSet('ss-pg-draft',e.target.value)});

/* ========== 6) 회사 복지 안내글 붙여넣어 자동 등록 ==========
   "복지포인트 연 120만 원 12월 15일 마감, 체력단련비 월 10만 원 영수증 청구 매월 말일 마감, 도서구입비 분기 15만 원"
   → 항목명 · 한도 · 주기 · 조건/청구 방식 · 마감일. 분기 한도는 앱의 주기(월·연)에 맞춰 연 한도(×4)로 바꾸고 설명에 원래 조건을 남긴다.
   마감일: 매월 N일(말일=31) → 월 단위 복지의 청구 마감(deadlineDay), 날짜(월-일) → 연간 마감(deadline). 둘 다 D-Day · 알림 종 · 접속 팝업에 나온다. */
const WG={busy:false,res:null,err:'',src:''};
const WF_PER={monthly:'월간',quarterly:'분기',yearly:'연간',once:'연 1회'};
function wgRules(text){const out=[];for(let seg of String(text||'').split(/[\n,;]+|(?<=원)\s*[·/]\s*/)){seg=seg.trim().replace(/^[\s\-*•\d.)]+/,'');if(seg.length<2)continue;
    const am=new RegExp(WON_RE).exec(seg),limit=am?korWon(am[1]):null;
    const per=/분기/.test(seg)?'quarterly':/(?:^|\s)연\s*(?:최대\s*)?\d|연간|매년|1년/.test(seg)?'yearly':/매월|월간|매달|월\s*한도|(?:^|\s)월\s*(?:최대\s*)?\d/.test(seg)?'monthly':/1회|한\s*번/.test(seg)?'once':'yearly';
    let deadlineDay=null,deadline='';const md=/(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(seg);if(md)deadline=`${pad(+md[1])}-${pad(+md[2])}`;else if(/말일/.test(seg))deadlineDay=31;else{const dd=/매월\s*(\d{1,2})\s*일/.exec(seg)||/(\d{1,2})\s*일\s*(?:까지|마감)/.exec(seg);if(dd)deadlineDay=+dd[1]}
    const name=seg.split(/\s(?:연|월|매월|분기|연간|월간|최대|1인당)\s|\d/)[0].replace(/[:：]/g,'').trim().slice(0,30);if(!name)continue;
    const kind=/상여|수당|지급|상품권|선물|명절/.test(seg)&&!/청구|영수증/.test(seg)?'grant':/건강검진|휴가|휴양|콘도|교육 지원$/.test(name)&&!limit?'nonmoney':'claim';
    const how=(/(영수증[^,.]*청구|사후 청구|후청구|선신청|신청 후 사용|카드 결제|포인트로 사용|증빙[^,.]*)/.exec(seg)||[])[1]||'';
    out.push({name,limit,per,kind,cond:how,deadlineDay,deadline,post:/영수증|후청구|사후/.test(seg),group:'회사 복지',note:clip(seg,80)})}
  return out.slice(0,20)}
function wgNorm(list){const P=Object.keys(WF_PER),seen=new Set();return(Array.isArray(list)?list:[]).filter(x=>x&&typeof x==='object').slice(0,20).map(x=>{const dl=x.deadline&&typeof x.deadline==='object'?x.deadline:{};
    let deadline=/^\d{2}-\d{2}$/.test(dl.date||'')?dl.date:/^\d{4}-(\d{2}-\d{2})$/.test(dl.date||'')?dl.date.slice(5):'';const dday=+dl.day>=1&&+dl.day<=31?Math.round(+dl.day):dl.lastDay?31:null;
    return{name:clip(x.name,30).trim(),limit:toInt(x.limit),per:P.includes(x.period)?x.period:'yearly',kind:['claim','grant','nonmoney'].includes(x.kind)?x.kind:'claim',cond:clip(x.claimMethod||x.condition,60),deadlineDay:dday,deadline,post:!!x.receiptClaim,group:clip(x.group,20)||'회사 복지',note:clip(x.condition,80)}}).filter(x=>{const k=nkey(x.name);if(!x.name||seen.has(k))return false;seen.add(k);return true})}
const wgDup=x=>S.welfare.find(w=>nkey(w.name)===nkey(x.name));
/* 미리보기 항목 → 앱의 복지 데이터 (normWf) */
function wgToWf(x){const q=x.per==='quarterly',freq=x.per==='monthly'?'monthly':x.per==='once'?'oncePerYear':'yearly';
  const desc=[x.per==='quarterly'&&x.limit?`분기 ${won(x.limit)} (연 ${won(x.limit*4)}로 계산)`:'',x.cond].filter(Boolean).join(' · ').slice(0,100);
  return normWf({id:'w'+uid8()+Math.random().toString(36).slice(2,4),name:x.name,group:x.group||'회사 복지',kind:x.kind,frequency:freq,limit:x.limit===null?null:q?x.limit*4:x.limit,count:freq==='oncePerYear'?1:null,deadlineDay:freq==='monthly'?(x.deadlineDay||20):null,deadline:freq!=='monthly'?x.deadline:'',post:x.post,desc,check:[x.limit===null&&x.kind!=='nonmoney'?'한도':'',q?'분기 한도':''].filter(Boolean)})}
function wgHTML(){const R=WG.res;let h=`<p class="note" style="margin:0 0 8px">사내 공지나 복지 규정을 그대로 붙여넣으면 AI가 항목명 · 지원 한도 · 주기 · 사용 조건/청구 방식 · 마감일을 읽어 미리보기로 보여 드려요. 마감일이 있으면 D-Day와 알림(종 · 접속 팝업)에 함께 나와요.</p>
  <textarea id="wgText" maxlength="6000" placeholder="예) 복지포인트 연 120만 원 12월 15일 마감, 체력단련비 월 10만 원 영수증 청구 매월 말일 마감, 도서구입비 분기 15만 원">${esc(lsGet('ss-wg-draft')||'')}</textarea><div class="acts" style="margin-top:8px"><button type="button" class="pri" data-wgrun ${WG.busy?'disabled':''}>${WG.busy?'읽는 중…':'안내글 읽기'}</button></div>`;
  if(WG.err)h+=`<p class="benerr" role="alert">${esc(WG.err)}</p>`;
  if(R){const n=R.filter(x=>x.on).length;h+=`<div id="wgPrev"><h3 class="h3s">찾은 복지 ${R.length}개${WG.src==='rules'?' <span class="dday soft">기본 규칙</span>':''}</h3><p class="note" style="margin:0 0 6px">${WG.src==='rules'?'AI 대신 기본 규칙으로 읽었어요. 꼭 확인해 주세요. ':''}이미 같은 이름의 복지가 있으면 체크를 풀어 뒀어요. 분기 한도는 연 한도(×4)로 계산해요.</p>
    ${R.map((x,i)=>`<div class="scanit ${x.dup?'dupr':''} ${x.on?'':'offit'}" data-wgi="${i}"><label class="sck"><input type="checkbox" name="on" ${x.on?'checked':''} aria-label="${esc(x.name)} 등록"></label><div class="scf"><label class="scp"><span>복지명${x.dup?' <b class="neg">이미 있음</b>':''}</span><input name="name" value="${esc(x.name)}" maxlength="30"></label><label class="sca"><span>지원 한도 (원)</span><input name="limit" inputmode="numeric" value="${esc(fmtN(x.limit))}" placeholder="확인 필요"></label><label><span>주기</span><select name="per">${Object.entries(WF_PER).map(([k,l])=>`<option value="${k}" ${x.per===k?'selected':''}>${l}</option>`).join('')}</select></label><label><span>유형</span><select name="kind">${Object.entries(WK).map(([k,l])=>`<option value="${k}" ${x.kind===k?'selected':''}>${l}</option>`).join('')}</select></label><label><span>${x.per==='monthly'?'매월 청구 마감일 (말일=31)':'신청·사용 마감 (월-일)'}</span>${x.per==='monthly'?`<input name="dday" inputmode="numeric" maxlength="2" value="${x.deadlineDay||''}" placeholder="기본 20">`:`<input name="dl" value="${esc(x.deadline)}" maxlength="5" placeholder="예: 12-15">`}</label><label><span>청구 방식 · 조건</span><input name="cond" value="${esc(x.cond)}" maxlength="60"></label></div></div>`).join('')}
    </div>`}
  return`<div class="wggen aigen">${h}</div>`}
function openWfGen(){WG.err='';openDrawer('복지 안내글 붙여넣어 자동 등록',wgHTML(),'<button type="button" data-wgclose>닫기</button><button type="button" class="pri" id="wgSave" hidden>등록</button>');wgFoot()}
function wgFoot(){const b=$('#wgSave');if(!b)return;const n=(WG.res||[]).filter(x=>x.on).length;b.hidden=!WG.res;b.disabled=!n;b.textContent=n?`체크한 ${n}개 등록`:'등록할 항목을 체크해 주세요'}
function wgRedraw(){const el=$('.wggen');if(el){el.outerHTML=wgHTML();wgFoot()}}
function wgRead(){const R=WG.res;if(!R)return;for(const r of $$('#wgPrev [data-wgi]')){const x=R[+r.dataset.wgi],g=n=>r.querySelector(`[name=${n}]`);if(!x)continue;x.on=g('on').checked;x.name=g('name').value.trim();x.limit=toInt(g('limit').value);x.per=g('per').value;x.kind=g('kind').value;x.cond=g('cond').value.trim();if(g('dday'))x.deadlineDay=int(g('dday').value)>=1&&int(g('dday').value)<=31?int(g('dday').value):null;if(g('dl'))x.deadline=/^\d{1,2}-\d{1,2}$/.test(g('dl').value.trim())?g('dl').value.trim().split('-').map(v=>pad(+v)).join('-'):'';x.dup=!!wgDup(x)}}
async function wgRun(){if(WG.busy)return;const tx=(($('#wgText')||{}).value||'').trim();if(tx.length<4){toast('복지 안내글을 붙여넣어 주세요.');return}lsSet('ss-wg-draft',tx);WG.busy=true;WG.err='';wgRedraw();
  try{const prompt=`회사 복지 안내글(사내 공지·규정)이야. 여기에 적힌 복지 항목만 뽑아 줘. 글에 없는 숫자는 만들지 말고 null.\n- name: 복지 항목명 짧게, group: 분류(없으면 "회사 복지")\n- limit: 지원 한도 금액(원, 정수). period: monthly(월) | quarterly(분기) | yearly(연) | once(연 1회)\n- kind: claim(사용 후 신청·청구하거나 포인트로 쓰는 것) | grant(회사가 정해진 날 지급: 상여·명절 선물 등) | nonmoney(금액 없는 혜택: 휴가·검진 등)\n- claimMethod: 청구 방식·사용 조건 짧게(예: 영수증 청구), receiptClaim: 영수증으로 사후 청구하면 true\n- deadline: 신청·사용·청구 마감. 매월 N일이면 {"day":N}, 매월 말일이면 {"lastDay":true}, 특정 날짜면 {"date":"MM-DD"}, 없으면 {}\n- condition: 원문에서 그 항목 조건을 짧게\n반드시 이 형식의 JSON 하나만 답해: {"items":[{"name":"","group":"","limit":null,"period":"yearly","kind":"claim","claimMethod":"","receiptClaim":false,"deadline":{},"condition":""}]}\n\n안내글:\n${tx.slice(0,6000)}`;
    const r=await aiTry(prompt,{modelTier:'quick',cache:false});let L=r.ok?wgNorm(r.r.items):[];
    if(L.length)WG.src='ai';else{L=wgRules(tx);WG.src='rules';if(!r.ok&&r.code!=='unavailable'&&r.code!=='off')WG.err=aiWhy(r.code)}
    WG.res=L.map(x=>({...x,dup:!!wgDup(x),on:!wgDup(x)}));if(!L.length)WG.err='복지 항목을 찾지 못했어요. 항목마다 이름과 금액이 보이게 붙여넣어 주세요.'}
  finally{WG.busy=false;wgRedraw()}}
async function wgApply(){if(guardDemo())return;wgRead();const L=(WG.res||[]).filter(x=>x.on&&x.name);if(!L.length)return;const ws=L.map(wgToWf),prevS=S;
  S={...S,welfare:[...S.welfare,...ws],welfareAll:[...(S.welfareAll||S.welfare),...ws]};drw.close();try{await saveS();WG.res=null;lsSet('ss-wg-draft','');render(true);okToast(`회사 복지 ${ws.length}개를 등록했어요.${ws.some(w=>w.deadline||w.frequency==='monthly')?' 마감일은 D-Day와 알림에 함께 나와요.':''}`)}catch(e){S=prevS;fail(e)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-wfgen],[data-wgrun],[data-wgclose],#wgSave');if(!b)return;ev.stopImmediatePropagation();const d=b.dataset;
  if(d.wfgen!==undefined)openWfGen();else if(d.wgrun!==undefined)wgRun();else if(d.wgclose!==undefined)drw.close();else wgApply()},true);
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#wgPrev')){wgRead();wgRedraw()}});
document.addEventListener('input',e=>{if(e.target.id==='wgText')lsSet('ss-wg-draft',e.target.value)});

/* 복지 마감 → 접속 팝업 · 알림 종 (납부 마감과 같은 규칙: 기한 지남 · 임박)
   월 단위 신청형: 이번 달 청구 마감 D-3 이내 또는 지났는데 미신청. 연간 마감(월-일)이 있는 복지: D-7 이내 또는 7일 안에 지났는데 아직 사용·신청 전. */
function wfDone(w){const x=wfInfo(w,CURK);if(x.kind==='nonmoney')return x.done;if(x.kind==='grant')return x.paidY>0;if(yearKeys(CURK).some(q=>((MOx()[q]||{wf:{}}).wf[w.id]||{}).done))return true;return x.left!==null&&x.left<=0}
/* popup=true: 접속 팝업용 — 이름이 (예시)로 시작하는 예시 복지는 팝업에는 띄우지 않는다(D-Day·알림 종·완료 체크는 그대로). 이름에서 (예시)를 지우면 팝업에도 나온다. */
const isExampleWf=w=>/^\s*\(예시\)/.test(w.name||'');
function wfDueNow(popup){const out=[];for(const w of S.welfare||[]){if(popup&&isExampleWf(w))continue;try{if(freqOf(w)==='monthly'){if(w.kind!=='claim'||mStatus(w,CURK)==='applied')continue;const n=dDayOf(w);if(n<=3)out.push({w,n,due:`${CURK}-${pad(deadlineOf(w,CURK))}`,monthly:true})}
    else if(w.deadline){const due=`${CURK.slice(0,4)}-${w.deadline}`;if(!isYmd(due))continue;const n=dDiff(TODAY,due);if(n<=7&&n>=-7&&!wfDone(w))out.push({w,n,due,monthly:false})}}catch(e){}}return out.sort((a,b)=>a.n-b.n)}
const wfDueBadge=o=>`<span class="dday ${o.n<0?'over':o.n<=3?'hot':'soft'}">${o.n>=0&&o.n<=3?'<span aria-hidden="true">⏰</span> ':''}${o.n<0?`${-o.n}일 지남`:dDayTxt(o.n)}</span>`;
function wfDueRowHTML(o){const w=o.w,lbl=o.monthly?'신청 완료':w.kind==='grant'?'수령 완료':'사용 완료';return`<div class="duerow"><div class="dw"><b>${esc(w.name)}</b> ${wfDueBadge(o)}<small class="sub">회사 복지 · ${o.monthly?`${kShort(CURK)} 청구 마감 ${+o.due.slice(8)}일`:`${+o.due.slice(5,7)}월 ${+o.due.slice(8)}일 마감`}${w.limit!==null?` · 한도 ${esc(won(w.limit))}`:''}</small></div><div class="acts"><button type="button" class="pri" data-wfduedone="${esc(w.id)}">${lbl}</button><a class="go" href="#welfare">복지 보기</a></div></div>`}
function wfDueMark(id){const w=S.welfare.find(x=>x.id===id);if(!w)return;if(demo){toast('예시를 보는 중에는 저장되지 않아요. 예시를 끄고 다시 해 주세요.');return}
  if(freqOf(w)==='monthly'){const r=wfRec(CURK,id),m=wfMonth(w,CURK),cl=Math.min(m.used,w.limit??m.used);r.applied=cl>0?cl:(w.limit||0);r.ad=TODAY;saveMonth(CURK,true);toast(`${w.name} ${kShort(CURK)} 신청 완료로 표시했어요.`)}
  else if(w.kind==='grant'){const r=wfRec(CURK,id);r.paid=w.limit||0;r.done=true;saveMonth(CURK,true);toast(`${w.name} 수령 완료로 표시했어요.`)}
  else{setWfDone(id,true);toast(`${w.name} 올해 사용 완료로 표시했어요.`)}
  render(true);dueDlgDraw()}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-wfduedone]');if(!b)return;ev.stopImmediatePropagation();wfDueMark(b.dataset.wfduedone)},true);
function wfYearBadge(w,x){if(!w.deadline)return'';const due=`${CURK.slice(0,4)}-${w.deadline}`;if(!isYmd(due))return'';if(wfDone(w))return`<span class="dday done">✓ ${+w.deadline.slice(0,2)}/${+w.deadline.slice(3)} 마감 전 완료</span>`;const n=dDiff(TODAY,due);return`<span class="dday ${n<0?'over':n<=7?'hot':'soft'}" title="${+w.deadline.slice(0,2)}월 ${+w.deadline.slice(3)}일 마감">${n<0?'기한 지남':dDayTxt(n)}</span>`}

/* ========== 7) AI 연결 상태 (설정 → 금융 비서 AI) ========== 웹 버전에서만: 서버에 어떤 AI 키가 있는지만 묻는다 (키 값은 오지 않음) */
let AIST=null;
function aiStatusHTML(){if(!window.SS_SB)return'';if(AIST===null){AIST='…';fetch('/api/assistant',{method:'GET'}).then(r=>r.ok?r.json():null).then(j=>{AIST=j||{ready:false,unknown:true}}).catch(()=>{AIST={ready:false,unknown:true}}).finally(()=>{const el=$('#aiSt');if(el)el.outerHTML=aiStatusHTML()})}
  const t=AIST==='…'?'AI 연결 확인 중…':AIST.unknown?'AI 연결 상태를 확인하지 못했어요.':AIST.ready?`AI 연결됨 · ${AIST.provider==='gemini'?'Google Gemini':'Anthropic Claude'}${AIST.model?` (${AIST.model})`:''} — 비서 · 캡처 인식 · 붙여넣기 읽기에 써요.`:'AI 키가 아직 없어요 — 기본 규칙 분석으로 동작해요. (Vercel에 GEMINI_API_KEY 또는 ANTHROPIC_API_KEY)';
  return`<p class="note" id="aiSt">${esc(t)}</p>`}

/* ========== 8) 편집 창 보호 · 초안 자동 저장 ==========
   기록하기 창(#sheet)과 편집 창(#drawer) 공통.
   - 바깥(배경)을 눌러도 작성 중이면 닫지 않는다. 글자를 드래그하다 배경에서 손을 떼는 경우도 닫지 않는다(누른 곳과 뗀 곳이 모두 배경일 때만).
   - ✕ · Esc로 닫을 때 작성 중이면 [계속 작성 / 저장하고 닫기 / 초안만 남기고 닫기]를 묻는다.
   - 입력이 바뀌면 1.2초 뒤(디바운스) + 작성 중에는 4초마다 localStorage에 초안을 저장한다. 같은 창을 다시 열면 복구할지 묻는다.
   - 저장·삭제 버튼을 누른 뒤 창이 닫히거나 내용이 바뀌면(=저장 성공) 그 초안은 지운다. */
const MG={sheet:{dirty:false,key:'',base:'',clear:false,down:null,t:0},drawer:{dirty:false,key:'',base:'',clear:false,down:null,t:0}};
const DRAFT_DAYS=14,DRAFT_MAX=30;
const mgDlg=w=>w==='sheet'?dlg:drw;
const mgOf=el=>el===dlg?'sheet':'drawer';
function mgFields(w){const root=w==='sheet'?$('#sForm'):$('#dBody');if(!root)return[];return[...root.querySelectorAll('input,select,textarea')].filter(el=>(el.name||el.id)&&el.type!=='file'&&el.type!=='password'&&el.type!=='button'&&!el.closest('.mgdraft,.mgbar,#sPmx'))}
function fKey(el){const f=el.closest('form[id]'),n=el.name||'#'+el.id,multi=!!el.name&&(el.type==='radio'||el.type==='checkbox')&&(f||el.ownerDocument).querySelectorAll(`[name="${CSS.escape(el.name)}"]`).length>1;return(f?f.id:'')+'|'+n+(multi?'|'+el.value:'')}
function mgValues(w){const v={};for(const el of mgFields(w)){const k=fKey(el);v[k]=el.type==='checkbox'||el.type==='radio'?el.checked:el.value}if(w==='sheet')v['@sh']={type:sh.type,cat:sh.cat,pay:sh.pay,pm:sh.pm,feel:sh.feel};return v}
const knownId=v=>{try{return JSON.stringify(S).includes('"'+v+'"')}catch(e){return false}};
/* 같은 편집 대상이면 같은 열쇠: 창 제목 + 폼 id + 저장된 데이터에 있는 id(새 항목이면 new) */
function mgKey(w){if(w==='sheet')return'ss-draft:sheet:'+(sh.id||'new');const f=$('#dBody form[id]'),title=($('#dTitle')||{}).textContent||'';if(!f&&!$('#dBody textarea'))return'';
  const ds=f?Object.entries(f.dataset).filter(([k])=>k!=='mode').map(([k,v])=>k+'='+(knownId(v)?v:'new')).join('&'):'';return'ss-draft:'+(f?f.id:'box')+':'+ds+':'+title}
function mgIndex(){try{return JSON.parse(lsGet('ss-drafts')||'[]')||[]}catch(e){return[]}}
function mgPrune(){const now_=Date.now(),L=mgIndex().filter(k=>{try{const d=JSON.parse(lsGet(k)||'null');if(d&&now_-d.at<DRAFT_DAYS*864e5)return true}catch(e){}try{localStorage.removeItem(k)}catch(e){}return false});while(L.length>DRAFT_MAX){const k=L.shift();try{localStorage.removeItem(k)}catch(e){}}lsSet('ss-drafts',JSON.stringify(L))}
function mgWrite(w){const m=MG[w];if(!m.key||!m.dirty)return;const v=mgValues(w),j=JSON.stringify(v);if(j===m.base){mgDrop(m.key);return}
  lsSet(m.key,JSON.stringify({at:Date.now(),title:w==='sheet'?'기록하기':($('#dTitle')||{}).textContent||'',v}));const L=mgIndex().filter(k=>k!==m.key);L.push(m.key);lsSet('ss-drafts',JSON.stringify(L))}
function mgDrop(k){if(!k)return;try{localStorage.removeItem(k)}catch(e){}lsSet('ss-drafts',JSON.stringify(mgIndex().filter(x=>x!==k)))}
function mgReadDraft(k){try{return JSON.parse(lsGet(k)||'null')}catch(e){return null}}
/* 창을 열거나 내용을 바꾸기 직전: 이전 내용 정리 (저장 버튼을 눌렀으면 초안 삭제, 아니면 작성 중 내용을 초안으로 보관) */
function mgLeave(w){const m=MG[w];clearTimeout(m.t);if(m.clear)mgDrop(m.key);else if(m.dirty)mgWrite(w);m.dirty=false;m.clear=false;m.key=''}
function mgOpen(w){const m=MG[w];m.key=mgKey(w);m.dirty=false;m.clear=false;m.base=JSON.stringify(mgValues(w));if(!m.key)return;mgPrune();const d=mgReadDraft(m.key);
  if(!d||!d.v||JSON.stringify(d.v)===m.base)return;const host=w==='sheet'?$('#sForm .shb'):$('#dBody');if(!host)return;const t=new Date(d.at);
  host.insertAdjacentHTML('afterbegin',`<div class="mgdraft" role="status"><span>저장하지 않은 초안이 있어요 · ${t.getMonth()+1}/${t.getDate()} ${pad(t.getHours())}:${pad(t.getMinutes())}</span><span class="acts"><button type="button" class="pri" data-mgrestore="${w}">초안 복구</button><button type="button" class="ghost" data-mgdrop="${w}">버리기</button></span></div>`)}
function mgRestore(w){const m=MG[w],d=mgReadDraft(m.key);if(!d)return;if(w==='sheet'&&d.v['@sh']){const o=d.v['@sh'];if(TY[o.type]&&o.type!==sh.type)setType(o.type);sh.cat=o.cat||sh.cat;sh.pay=o.pay||sh.pay;if(PMN[o.pm])sh.pm=o.pm;sh.feel=o.feel||'';drawSheet()}
  if(w==='drawer'){xfRowsFor(d.v);mlRowsFor(d.v)}
  const fs=mgFields(w);for(const el of fs){const k=fKey(el);if(!(k in d.v))continue;if(el.type==='checkbox'||el.type==='radio')el.checked=!!d.v[k];else el.value=d.v[k]}
  for(const el of fs){el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}
  const b=$(w==='sheet'?'#sheet .mgdraft':'#drawer .mgdraft');if(b)b.remove();m.dirty=true;if(w==='sheet')calcPreview();toast('초안을 복구했어요. 확인하고 저장해 주세요.')}
function mgPrimary(w){return w==='sheet'?$('#sForm [type=submit]')||$('#sForm .pri:not([data-mgsave]):not([data-mgrestore])'):($('#dFoot .pri')||$('#dBody .pri[data-savecard],#dBody .pri[data-duesave]'))}
/* 닫기 요청 (✕ · Esc · 배경) */
function guardClose(el,how){const w=mgOf(el),m=MG[w];if(!el.open)return;if(m.dirty&&how!=='force'){if(how==='backdrop'){toast('작성 중인 내용이 있어요. 닫으려면 ✕를 눌러 주세요. 초안은 자동으로 저장돼요.');el.querySelector('.shb')?.animate?.([{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(0)'}],{duration:240});return}mgAsk(w);return}el.close()}
function mgAsk(w){const el=mgDlg(w);if(el.querySelector('.mgbar'))return;const pri=mgPrimary(w),box=w==='sheet'?$('#sForm .shb'):$('#dBody');
  box.insertAdjacentHTML('afterbegin',`<div class="mgbar" role="alertdialog" aria-label="닫기 확인"><b>작성 중인 내용이 있어요.</b><span>닫아도 초안은 이 브라우저에 남아서, 다시 열면 복구할 수 있어요.</span><span class="acts"><button type="button" class="ghost" data-mgstay>계속 작성</button>${pri?`<button type="button" data-mgsave="${w}">저장하고 닫기</button>`:''}<button type="button" class="pri" data-mgclose="${w}">초안 남기고 닫기</button></span></div>`);
  box.scrollTop=0;const s_=el.querySelector('[data-mgstay]');if(s_)s_.focus()}
for(const el of[dlg,drw]){const w=mgOf(el);
  el.addEventListener('mousedown',ev=>{MG[w].down=ev.target});
  el.addEventListener('cancel',ev=>{if(MG[w].dirty){ev.preventDefault();mgAsk(w)}});
  el.addEventListener('close',()=>{mgLeave(w);const b=el.querySelector('.mgbar');if(b)b.remove()});
  el.addEventListener('input',ev=>{if(!ev.target.closest||ev.target.closest('.mgbar,.mgdraft,#sPmx')||ev.target.type==='file')return;const m=MG[w];if(!m.key){m.key=mgKey(w)}m.dirty=true;m.clear=false;clearTimeout(m.t);m.t=setTimeout(()=>mgWrite(w),1200)});
  el.addEventListener('change',ev=>{if(ev.target.closest('.mgbar,.mgdraft,#sPmx')||ev.target.type==='file'||!ev.isTrusted)return;const m=MG[w];m.dirty=true;m.clear=false;clearTimeout(m.t);m.t=setTimeout(()=>mgWrite(w),1200)});
  /* 저장 · 삭제 버튼 → 이어서 창이 닫히거나 내용이 바뀌면 초안 삭제 */
  el.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b||b.closest('.mgbar,.mgdraft,#sPmx'))return;const k=Object.keys(b.dataset)[0]||'';
    if(b.closest('#dFoot')&&b.classList.contains('pri')||b.type==='submit'||/save|del/i.test(k)||/^(benSave|sDel|sMore|scanSave|wgSave)$/.test(b.id))MG[w].clear=true},true)}
setInterval(()=>{for(const w of['sheet','drawer'])if(MG[w].dirty&&mgDlg(w).open)mgWrite(w)},4000);
window.addEventListener('pagehide',()=>{for(const w of['sheet','drawer'])if(MG[w].dirty)mgWrite(w)});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-mgrestore],[data-mgdrop],[data-mgstay],[data-mgsave],[data-mgclose]');if(!b)return;ev.stopImmediatePropagation();ev.preventDefault();const d=b.dataset;
  if(d.mgrestore)mgRestore(d.mgrestore);else if(d.mgdrop){mgDrop(MG[d.mgdrop].key);b.closest('.mgdraft').remove()}
  else if(d.mgstay!==undefined)b.closest('.mgbar').remove();
  else if(d.mgsave){const w=d.mgsave,p=mgPrimary(w);b.closest('.mgbar').remove();if(!p)return;MG[w].clear=true;if(w==='sheet')$('#sForm').requestSubmit();else p.click()}
  else if(d.mgclose){const w=d.mgclose;MG[w].clear=false;mgWrite(w);b.closest('.mgbar').remove();MG[w].dirty=false;mgDlg(w).close()}},true);
/* 기록하기 저장이 통과하면 그 초안은 지움 (연속 기록하기로 창이 열려 있어도) */
function mgSaved(w){const m=MG[w];mgDrop(m.key);m.dirty=false;m.clear=false;clearTimeout(m.t);m.base=JSON.stringify(mgValues(w))}

/* ========== 9) 결제수단의 카드 = 카드 혜택 탭의 카드 (하나의 데이터) ==========
   카드는 S.pays의 kind:'card' 한 건뿐이다. 결제수단 설정 · 기록하기 · 카드 혜택 탭이 모두 같은 항목을 읽고 쓴다.
   - 어디서 카드를 새로 만들든 변동·고정지출 결제수단 목록에도 넣는다(목록을 직접 정해 둔 경우).
   - 지우기: 거래가 있으면 숨김(보관) 처리해 과거 내역·실적이 깨지지 않게, 거래가 없으면 삭제.
   - 이름이 같거나 비슷하게 따로 등록된 카드(예: 결제수단 '신한카드'(기타) ↔ 혜택 탭 '신한 딥드림')는 처음 한 번 자동으로 합친다(mig8). */
const cardKey=n=>String(n||'').toLowerCase().replace(/[(（][^)）]*[)）]/g,'').replace(/신용|체크|카드|card|[\s·\-_.]/g,'');
function ensureGroups(s,id,kind,also){const want=new Set(kind==='card'||kind==='pay'?['var','fix']:kind==='bank'?['fix','in','sav']:['var','fix']);if(also)want.add(also);
  const G={...(s.payGroups||{})};for(const t of want){const cur=G[t];if(!Array.isArray(cur))continue;if(!cur.some(x=>x.id===id))G[t]=[...cur,{id,show:true}]}return{...s,payGroups:G}}
function safeRemovePay(s,id){const n=usesOfPay(id).length,payGroups=Object.fromEntries(TO4.map(z=>[z,(((s.payGroups||{})[z])||groupOf(z)).filter(x=>x.id!==id)])),payDef=Object.fromEntries(Object.entries(s.payDef||{}).map(([z,v])=>[z,v===id?'':v]));
  return{s:{...s,pays:n?s.pays.map(p=>p.id===id?normPay({...p,off:true}):p):s.pays.filter(p=>p.id!==id),payGroups,payDef},archived:n>0,n}}
/* 자동 매칭 계획: 거래는 금액을 건드리지 않고 pay(·card)만 옮긴다 */
function planCardLink(S0,E0){const cardsL=S0.pays.filter(p=>p.kind==='card'&&!p.off),moves=[],conv=[];const uses=id=>E0.filter(e=>e.pay===id||e.card===id).length;
  for(const p of S0.pays){if(p.kind==='card'||p.kind==='bank'||p.off||!/카드|card/i.test(p.name))continue;const k=cardKey(p.name);if(!k)continue;
    let m=cardsL.filter(c=>cardKey(c.name)===k);if(!m.length)m=cardsL.filter(c=>{const ck=cardKey(c.name);return ck&&Math.min(ck.length,k.length)>=2&&(ck.includes(k)||k.includes(ck))});
    if(m.length===1)moves.push({from:p.id,to:m[0].id,fromName:p.name,toName:m[0].name});else if(!m.length)conv.push(p.id)}
  const byK={};for(const c of cardsL){const k=cardKey(c.name);if(k)(byK[k]=byK[k]||[]).push(c)}
  for(const L of Object.values(byK))if(L.length>1){const keep=L.slice().sort((a,b)=>b.benefits.length-a.benefits.length||uses(b.id)-uses(a.id))[0];for(const c of L)if(c!==keep)moves.push({from:c.id,to:keep.id,fromName:c.name,toName:keep.name})}
  if(!moves.length&&!conv.length)return null;
  let pays=S0.pays.map(p=>conv.includes(p.id)?normPay({...p,kind:'card',ctype:p.ctype||''}):p);
  for(const m of moves){const A=pays.find(p=>p.id===m.from),B=pays.find(p=>p.id===m.to);if(!A||!B)continue;const have=new Set(B.benefits.map(b=>nkey(b.name)));
    const nb=normPay({...B,acct:B.acct||A.acct||'',billDay:B.billDay||A.billDay||null,issuer:B.issuer||A.issuer||'',ctype:B.ctype||A.ctype||'',desc:B.desc||A.desc||'',color:B.color||A.color||'',excl:[...new Set([...(B.excl||[]),...(A.excl||[])])],benefits:[...B.benefits,...(A.benefits||[]).filter(b=>!have.has(nkey(b.name)))]});
    pays=pays.filter(p=>p.id!==m.from).map(p=>p.id===m.to?nb:p)}
  const to=id=>{let x=id,g=0;while(g++<5){const m=moves.find(m=>m.from===x);if(!m)break;x=m.to}return x};
  const groups={};for(const t of TO4){const cur=(S0.payGroups||{})[t];if(!Array.isArray(cur))continue;const out=[];for(const x of cur){const id=to(x.id);if(!out.some(y=>y.id===id))out.push({...x,id})}groups[t]=out}
  const payDef=Object.fromEntries(Object.entries(S0.payDef||{}).map(([z,v])=>[z,to(v)])),alias={...(S0.payAlias||{})};for(const m of moves)alias[m.from]=to(m.to);
  const upd=[],cnt={};for(const e of E0){const np=to(e.pay),nc=e.card?to(e.card):e.card;if(np!==e.pay||nc!==e.card){upd.push({...e,pay:np,...(e.card?{card:nc}:{})});if(np!==e.pay)cnt[e.pay]=(cnt[e.pay]||0)+1}}
  let S1={...S0,pays,payGroups:{...(S0.payGroups||{}),...groups},payDef,payAlias:alias};for(const id of conv)S1=ensureGroups(S1,id,'card');
  return{S1,upd,moves,conv,cnt,to}}
let mig8ing=false;
async function maybeMigrate8(){if(mig8ing||demo||window.SS_DEMO_PAGE&&mode!=='db'||!loaded||!sReady||!eReady||!mReady||!S.mig7||S.mig8)return;mig8ing=true;
  try{const E0=rawAll().slice(),P=planCardLink(S,E0);if(!P){S={...S,mig8:true};await saveS();return}
    const E1=E0.map(e=>P.upd.find(u=>u.id===e.id)||e),V=verifyMigration(E0,E1,P.S1);if(!V.ok){console.error('card link check failed',V);S={...S,mig8:true};await saveS();return}
    for(let i=0;i<P.upd.length;i+=10)await Promise.all(P.upd.slice(i,i+10).map(e=>mode==='db'?retry(()=>col.doc(e.id).set(rawOf(e))):Promise.resolve()));if(mode!=='db'){E=E1;saveLocal()}
    /* 월별 카드 실적 기록(cb)도 합친 카드로 */
    for(const[k,m]of Object.entries(MO)){let ch=false;for(const mv of P.moves)if(m.cb&&m.cb[mv.from]){const t=P.to(mv.from);if(!m.cb[t])m.cb[t]=m.cb[mv.from];delete m.cb[mv.from];ch=true}if(ch)saveMonth(k,true)}
    S={...P.S1,mig8:true,cardLinkLog:{at:Date.now(),merged:P.moves.map(m=>({from:m.fromName,to:m.toName,moved:P.cnt[m.from]||0})),converted:P.conv.map(id=>(S.pays.find(p=>p.id===id)||{}).name||id)}};await saveS();render(true);
    toast(`카드를 하나로 연결했어요: ${[...P.moves.map(m=>`${m.fromName} → ${m.toName}`),...P.conv.map(id=>`${(P.S1.pays.find(p=>p.id===id)||{}).name} (카드로)`)].join(', ')}. 거래 금액은 그대로예요.`)}catch(e){console.error(e)}finally{mig8ing=false}}

/* ========== 10) 기록하기 창 안에서 결제수단 바로 관리 ==========
   [수단 관리]를 누르면 결제수단 칩 아래에 편집 칸이 열린다. 금액·사용처 등 작성 중인 값은 그대로 두고, 저장하면 칩만 다시 그린다. */
let pmxOpen=false;
const pmxLink=(p)=>{const card=p.kind==='card',L=S.pays.filter(q=>q.id!==p.id&&!q.off&&(card?q.kind==='bank':q.kind==='bank'||q.kind==='card')),v=card?p.acct:p.link;return`<select data-x="link" aria-label="${card?'결제(출금) 계좌':'연결 계좌·카드'}"><option value="">${card?'결제 계좌 없음':'연결 없음'}</option>${L.map(q=>`<option value="${esc(q.id)}" ${q.id===v?'selected':''}>${esc(q.name)}</option>`).join('')}</select>`};
function pmxDraw(){const box=$('#sPmx');if(!box)return;box.hidden=!pmxOpen;const btn=$('[data-pmx]');if(btn)btn.setAttribute('aria-expanded',pmxOpen);if(!pmxOpen){box.innerHTML='';return}const t=sh.type,G=groupOf(t).map(x=>({x,p:payOf(x.id)})).filter(o=>o.p&&S.pays.includes(o.p)&&!o.p.off);
  box.innerHTML=`<div class="pmx"><p class="note" style="margin:0 0 8px">${GT[t]} — 여기서 바꾼 이름·연결 계좌·순서는 설정과 카드 혜택 탭에도 그대로 반영돼요. 작성 중인 금액·내역은 지워지지 않아요.</p>
  <ul class="pmxl" id="pmxList">${G.map(({x,p})=>`<li data-pid="${esc(p.id)}"><button type="button" class="ghost ord dnd-h" aria-label="${esc(p.name)} 끌어서 순서 바꾸기 (키보드 ↑↓)">⠿</button><input data-x="name" value="${esc(p.name)}" maxlength="30" aria-label="이름"><select data-x="kind" aria-label="종류">${Object.entries(PKIND).map(([k,l])=>`<option value="${k}" ${p.kind===k?'selected':''}>${l}</option>`).join('')}</select>${pmxLink(p)}${p.kind==='card'?`<label class="pmxbd"><input data-x="bill" inputmode="numeric" maxlength="2" value="${p.billDay||''}" placeholder="—" aria-label="결제일">일 결제</label>`:''}<label class="pmxshow"><input type="checkbox" data-x="show" ${x.show?'checked':''}> 버튼</label><button type="button" class="ghost" data-pmxdel="${esc(p.id)}">삭제</button></li>`).join('')}</ul>
  <div class="pmxnew"><input id="pmxName" maxlength="30" placeholder="새 수단 이름 (예: 신한 딥드림)" aria-label="새 수단 이름"><select id="pmxKind" aria-label="새 수단 종류">${Object.entries(PKIND).map(([k,l])=>`<option value="${k}" ${k===(t==='in'||t==='sav'||sh.pm&&sh.pm!=='card'?'bank':'card')?'selected':''}>${l}</option>`).join('')}</select><select id="pmxLinkNew" aria-label="연결 계좌"><option value="">연결 계좌 없음</option>${S.pays.filter(q=>q.kind==='bank'&&!q.off).map(q=>`<option value="${esc(q.id)}">${esc(q.name)}</option>`).join('')}</select><button type="button" data-pmxadd>+ 추가</button></div>
  <div class="acts" style="margin-top:10px"><button type="button" class="ghost" data-pmxclose>닫기</button><button type="button" class="pri" data-pmxsave>변경 저장</button></div><p class="note" id="pmxMsg" role="status" style="min-height:18px;margin:4px 0 0"></p></div>`}
async function pmxSave(quiet){if(guardDemo())return false;const t=sh.type,rows=$$('#pmxList li');if(rows.some(r=>!r.querySelector('[data-x=name]').value.trim())){$('#pmxMsg').textContent='이름을 비워 둘 수 없어요.';return false}
  const pays=S.pays.map(p=>{const r=rows.find(r=>r.dataset.pid===p.id);if(!r)return p;const g=x=>r.querySelector(`[data-x=${x}]`),kind=g('kind').value,link=g('link').value,bd=g('bill')?int(g('bill').value):p.billDay;
    return normPay({...p,name:g('name').value.trim(),kind,...(kind==='card'?{acct:link,billDay:bd>=1&&bd<=31?bd:null,ctype:p.ctype||''}:{link})})});
  const order=rows.map(r=>({id:r.dataset.pid,show:r.querySelector('[data-x=show]').checked})),rest=groupOf(t).filter(x=>!order.some(o=>o.id===x.id));
  const prevS=S;S={...S,pays,payGroups:{...Object.fromEntries(TO4.map(z=>[z,groupOf(z)])),[t]:[...order,...rest]}};for(const p of pays)if(p.kind==='card'&&(prevS.pays.find(q=>q.id===p.id)||{}).kind!=='card')S=ensureGroups(S,p.id,'card');
  try{await saveS();drawSheet();if(!quiet){$('#pmxMsg').textContent='저장했어요. 설정과 카드 혜택 탭에도 반영됐어요.';}render();return true}catch(e){S=prevS;fail(e);return false}}
async function pmxAdd(){if(guardDemo())return;const name=$('#pmxName').value.trim(),kind=$('#pmxKind').value,link=$('#pmxLinkNew').value,t=sh.type;if(!name){$('#pmxMsg').textContent='새 수단 이름을 적어 주세요.';$('#pmxName').focus();return}
  if(S.pays.some(p=>!p.off&&nmk(p.name)===nmk(name))){$('#pmxMsg').textContent='같은 이름의 수단이 이미 있어요.';return}
  const id=(kind==='card'?'k':'p')+uid8(),p=normPay({id,name,kind,...(kind==='card'?{acct:link,ctype:'',benefits:[]}:{link})}),prevS=S;
  S=ensureGroups({...S,pays:[...S.pays,p],payGroups:Object.fromEntries(TO4.map(z=>[z,groupOf(z)]))},id,kind,t);
  try{await saveS();sh.pay=id;sh.pm=pmByPay(S.pays.find(p=>p.id===id),sh.pm);drawSheet();pmxDraw();$('#pmxMsg').textContent=`${name}을(를) 추가하고 골라 뒀어요.${kind==='card'?' 카드 혜택 탭에도 같은 카드로 생겼어요.':''}`;render()}catch(e){S=prevS;fail(e)}}
async function pmxDel(id,b){if(guardDemo())return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 삭제';return}const p=payOf(id),r=safeRemovePay(S,id),prevS=S;S=r.s;
  try{await saveS();if(sh.pay===id)sh.pay=defPay(sh.type)||(payChoices(sh.type,true)[0]||{}).id||'';drawSheet();pmxDraw();$('#pmxMsg').textContent=r.archived?`${p.name}은(는) 거래 ${r.n}건이 있어서 숨겨 뒀어요. 지난 내역·카드 실적은 그대로예요.`:`${p.name}을(를) 삭제했어요.`;render()}catch(e){S=prevS;fail(e)}}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-pmx],[data-pmxsave],[data-pmxclose],[data-pmxadd],[data-pmxdel]');if(!b)return;ev.stopImmediatePropagation();ev.preventDefault();const d=b.dataset;
  if(d.pmx!==undefined){pmxOpen=!pmxOpen;pmxDraw();if(pmxOpen){const n=$('#pmxName');if(n)n.scrollIntoView({block:'nearest'})}}else if(d.pmxsave!==undefined)pmxSave();else if(d.pmxclose!==undefined){pmxOpen=false;pmxDraw()}else if(d.pmxadd!==undefined)pmxAdd();else if(d.pmxdel)pmxDel(d.pmxdel,b)},true);
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest&&e.target.closest('#sPmx')){e.preventDefault();if(e.target.id==='pmxName')pmxAdd()}});
dlg.addEventListener('close',()=>{pmxOpen=false;pmxDraw()});

/* ========== 11) 드래그 앤 드롭 정렬 (⠿ 손잡이) ==========
   마우스·터치 모두 Pointer Events. 끄는 동안 행이 실제 자리로 따라 움직이고(자리 비우기), 놓으면 입력 이벤트를 보내 '저장 안 된 변경'으로 표시된다.
   손잡이에 초점을 두고 ↑↓ 키로도 옮길 수 있다. 기존 ↑↓ 버튼은 그대로 쓸 수 있다. */
function dndRowOf(h){return h.closest('tr,li')}
function dndNotify(row){row.dispatchEvent(new Event('input',{bubbles:true}));row.dispatchEvent(new CustomEvent('dndmoved',{bubbles:true}))}
function dndScroller(el){let p=el.parentElement;while(p&&p!==document.body){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowY)&&p.scrollHeight>p.clientHeight)return p;p=p.parentElement}return null}
document.addEventListener('pointerdown',e=>{const h=e.target.closest('.dnd-h');if(!h||e.button>0)return;const row=dndRowOf(h),box=row&&row.parentElement;if(!box)return;e.preventDefault();
  const pid=e.pointerId;row.classList.add('dragging');box.classList.add('dnd-on');const sc=dndScroller(box);let moved=false;
  /* 행을 옮기면 포인터 캡처가 풀리므로 문서 전체에서 같은 포인터를 따라간다 */
  const move=ev=>{if(ev.pointerId!==pid)return;ev.preventDefault();const y=ev.clientY,sibs=[...box.children].filter(x=>x!==row&&!x.hidden);let before=null;for(const s of sibs){const r=s.getBoundingClientRect();if(y<r.top+r.height/2){before=s;break}}
    if(before!==row.nextElementSibling&&!(before===null&&row===box.lastElementChild)){box.insertBefore(row,before);moved=true}
    const vh=sc?sc.getBoundingClientRect():{top:0,bottom:innerHeight};if(y<vh.top+40)(sc||window).scrollBy(0,-12);else if(y>vh.bottom-40)(sc||window).scrollBy(0,12)};
  const end=ev=>{if(ev.pointerId!==pid)return;document.removeEventListener('pointermove',move,true);document.removeEventListener('pointerup',end,true);document.removeEventListener('pointercancel',end,true);row.classList.remove('dragging');box.classList.remove('dnd-on');if(moved)dndNotify(row)};
  document.addEventListener('pointermove',move,{capture:true,passive:false});document.addEventListener('pointerup',end,true);document.addEventListener('pointercancel',end,true)});
document.addEventListener('keydown',e=>{const h=e.target.closest&&e.target.closest('.dnd-h');if(!h||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;e.preventDefault();const row=dndRowOf(h),box=row.parentElement;
  if(e.key==='ArrowUp'&&row.previousElementSibling)box.insertBefore(row,row.previousElementSibling);else if(e.key==='ArrowDown'&&row.nextElementSibling)box.insertBefore(row.nextElementSibling,row);else return;h.focus();dndNotify(row)});
document.addEventListener('click',e=>{if(e.target.closest('.dnd-h'))e.preventDefault()},true);

/* ========== 12) 회사 복지 (예시) 기본값 ==========
   새 가계부에서 복지가 비어 있으면 한 번 채워 둔다(wfSeeded). 이미 쓰는 복지는 건드리지 않는다. 이름의 (예시)·금액·마감일은 언제든 고치거나 지울 수 있다. */
let wfSeeding=false;
async function wfSeedAuto(){if(wfSeeding||S.wfSeeded||demo||window.SS_DEMO_PAGE||!loaded||!sReady)return;if((S.welfareAll||S.welfare||[]).length){S={...S,wfSeeded:true};saveS().catch(()=>{});return}wfSeeding=true;
  try{const r=seedInto(S,{wfOnly:true});S={...r.s,wfSeeded:true};await saveS();render(true);toast(`회사 복지 예시 ${r.n}개를 넣어 뒀어요. 회사 기준에 맞게 이름·금액·마감일을 고쳐 쓰세요.`)}catch(e){console.error(e)}finally{wfSeeding=false}}

/* 체험용 예시 납부 항목 (저장되지 않음) */
function demoDues(){const k1=shiftK(CURK,1),soon=new Date(now.getFullYear(),now.getMonth(),now.getDate()+2);return[normDue({id:'dDemo1',name:'가스비',amount:42000,repeat:'once',date:ymd(soon),cat:'',memo:'예시 · 고지서 앱에서 납부'}),normDue({id:'dDemo2',name:'월세 (직접 이체)',amount:300000,repeat:'monthly',day:Math.min(25,daysOf(CURK)),start:CURK,memo:'예시'}),normDue({id:'dDemo3',name:'자동차세',amount:null,repeat:'once',date:`${k1}-${pad(Math.min(30,daysOf(k1)))}`,memo:'예시'})].filter(Boolean)}

/* 테스트용으로 순수 함수 노출 (화면 동작에는 영향 없음) */
/* ================= 13. 지출 탭 빠른 이동 =================
   지출 탭의 섹션 제목을 읽어 목차를 만든다. 데스크톱은 오른쪽에 붙어 따라오는 목차, 좁은 화면은 위쪽 칩 바.
   스크롤 위치에 맞춰 지금 보는 섹션을 표시하고, 누르면 그 섹션으로 부드럽게 이동한다. */
const XNAV_SHORT={'카테고리별 지출':'분류별 지출','예산 대비 실제 지출':'예산 대비','고정비 vs 변동비 · 결제 수단':'고정·변동 · 결제수단','월별 총지출 추이':'월별 추이','날짜별 지출':'날짜별 지출','간편 소비 평가':'소비 평가','평가 자동 요약':'평가 요약','카드별 사용 금액':'카드별 사용','평소보다 증가한 소비':'증가한 소비','반복 결제 · 구독':'반복 결제·구독','가장 많이 사용한 가맹점':'가맹점 순위','전월 대비 변화':'전월 대비','소비 패턴':'소비 패턴','최근 거래 내역':'상세 거래 내역','가져오기 · 내보내기':'가져오기·내보내기'};
let xnavSecs=[],xnavAct='',xnavPin='',xnavPinT=0,xnavRaf=0;
function xnavTitle(sec){const h=sec.querySelector(':scope>.ch h2');if(!h)return'';const c=h.cloneNode(true);c.querySelectorAll('em,.vonly').forEach(x=>x.remove());return c.textContent.replace(/\s+/g,' ').trim()}
const xnavBar=()=>matchMedia('(max-width:1199px)').matches;
function xnavTop(){const tb=document.querySelector('.topbar');if(!tb)return 0;const cs=getComputedStyle(tb);return cs.position==='sticky'||cs.position==='fixed'?Math.max(0,tb.getBoundingClientRect().bottom):0}
function xnavOff(){const n=$('#xnav');return xnavTop()+(n&&xnavBar()?n.offsetHeight:0)}
function xnavInit(){const nav=$('#xnav');if(!nav){xnavSecs=[];return}document.documentElement.style.setProperty('--tbh',xnavTop()+'px');
  const L=[],top=$('#xs-sum');if(top)L.push({el:top,id:'xs-sum',t:'요약',full:'요약 · 이번 달 지출'});
  $$('.xg>section.c').forEach((sec,i)=>{const t=xnavTitle(sec);if(!t)return;if(!sec.id)sec.id='xs-'+i;L.push({el:sec,id:sec.id,t:XNAV_SHORT[t]||(t.length>14?t.slice(0,13)+'…':t),full:t})});
  xnavSecs=L;nav.innerHTML=`<p class="xnt">빠른 이동</p><ol>${L.map(x=>`<li><a href="#${esc(x.id)}" data-xgo="${esc(x.id)}" title="${esc(x.full)}">${esc(x.t)}</a></li>`).join('')}</ol>`;xnavAct='';xnavSpy(true)}
function xnavMark(id){xnavAct=id;$$('#xnav a').forEach(a=>{const on=a.dataset.xgo===id;a.classList.toggle('on',on);if(on){a.setAttribute('aria-current','location');const ol=a.closest('ol');if(ol&&ol.scrollWidth>ol.clientWidth+2)ol.scrollLeft=a.offsetLeft-ol.clientWidth/2+a.offsetWidth/2}else a.removeAttribute('aria-current')})}
function xnavSpy(force){if(!xnavSecs.length||!document.body.contains(xnavSecs[0].el))return;if(xnavPin&&!force)return;const off=xnavOff()+Math.min(160,innerHeight*.22);let cur=xnavSecs[0].id;
  for(const x of xnavSecs)if(x.el.getBoundingClientRect().top-off<=0)cur=x.id;
  if(scrollY>40&&innerHeight+scrollY>=document.documentElement.scrollHeight-4)cur=xnavSecs[xnavSecs.length-1].id;
  if(cur!==xnavAct||force)xnavMark(cur)}
function xnavGo(id){const x=xnavSecs.find(q=>q.id===id);if(!x)return;const y=x.el.getBoundingClientRect().top+scrollY-xnavOff()-10;
  xnavPin=id;xnavMark(id);clearTimeout(xnavPinT);xnavPinT=setTimeout(()=>{xnavPin=''},1200);
  window.scrollTo({top:Math.max(0,y),behavior:RM()?'auto':'smooth'});const h=x.el.querySelector('h2')||x.el;h.setAttribute('tabindex','-1');try{h.focus({preventScroll:true})}catch(e){}}
addEventListener('scroll',()=>{if(xnavPin){clearTimeout(xnavPinT);xnavPinT=setTimeout(()=>{xnavPin=''},250);return}if(xnavRaf)return;xnavRaf=requestAnimationFrame(()=>{xnavRaf=0;xnavSpy()})},{passive:true});
addEventListener('resize',()=>{if($('#xnav')){document.documentElement.style.setProperty('--tbh',xnavTop()+'px');xnavSpy(true)}});
document.addEventListener('click',ev=>{const a=ev.target.closest&&ev.target.closest('[data-xgo]');if(!a)return;ev.preventDefault();xnavGo(a.dataset.xgo)});

/* 새 수단 이름을 적으면 종류를 짐작해 맞춘다: "카카오뱅크"는 계좌, "카카오뱅크 체크카드"는 카드 (직접 고른 뒤에는 건드리지 않음) */
document.addEventListener('change',ev=>{const t=ev.target;if(t&&t.matches&&t.matches('#pmxKind,#pmF [name=kind]'))t.dataset.touched='1'},true);
document.addEventListener('input',ev=>{const t=ev.target;if(!t||!t.matches)return;const sel=t.id==='pmxName'?$('#pmxKind'):t.matches('#pmF [name=name]')?$('#pmF [name=kind]'):null;if(!sel||sel.dataset.touched)return;const k=guessKind(t.value);if(k)sel.value=k},true);

window.SS_AI_TEST={put:e=>putEntry(normE(e)),ctxTop:()=>aiContext(mkey()).topMerchantsVariableOnly,catIds:t=>(S.cats[t]||[]).map(c=>c.id),xnavActive:()=>xnavAct,sheetPm:()=>sh.pm,pmOf:id=>{const e=all().find(x=>x.id===id);return e?pmOf(e):null},topPlaces:k=>topPlaces(inMonth(k||mkey())),needsPay:id=>{const e=all().find(x=>x.id===id);return e?needsPay(e):null},guessKind,cardSpent:id=>{const c=S.pays.find(p=>p.id===id);return c?cardInfo(c,mkey()).total:null},sheetPay:()=>sh.pay,isCard:id=>cards().some(c=>c.id===id),dueRules,cardRules,cgRules,cgMerge,scanItems,normDue,dueOccs,occState,pgRules,pgMerge,pgGuard,pgNorm,wgRules,wgToWf};
