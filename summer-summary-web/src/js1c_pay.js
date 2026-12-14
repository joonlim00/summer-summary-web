
/* ================= 기록 수단 (유형별 결제·수령·출금 수단) =================
   S.pays      : 수단 마스터 하나 (이름·종류·색·연결 계좌/카드). 카드 혜택(benefits)도 카드 수단에 붙어 있어 따로 복제하지 않는다.
   S.payGroups : {var|fix|in|sav: [{id, show}]} — 유형마다 독립된 목록과 순서. show=false면 기록하기 기본 버튼에서 숨김(더보기에는 보임).
   S.payDef    : {var|fix|in|sav: payId} — 기록하기 기본값.
   S.payAlias  : {병합 전 id: 병합 후 id} — 병합 뒤에도 예전 id가 올바른 수단을 가리키게 한다.
   거래(entry.pay)는 언제나 S.pays의 id 하나만 가리킨다. 그룹은 '어디에 보여줄지'만 정한다. */
const GT={var:'변동지출 결제수단',fix:'고정지출 결제수단',in:'수입 수령수단',sav:'저축 출금 계좌'};
const GL={var:'결제수단',fix:'결제수단',in:'수령수단',sav:'출금 계좌'};
const PCOL=['#E4907F','#C2B5E8','#97ADC9','#A9C49A','#EAD9A2','#2E2D2A','#BDB7AC'];
/* 읽을 때 저축으로 바꿔 보여주는 옛 기록(legacy)은 저장할 때 원래 유형·카테고리로 되돌려 쓴다 */
const rawOf=e=>{if(!e.legacy)return e;const[t,...c]=e.legacy.split(':');const o={...e,type:t,cat:c.join(':')};delete o.legacy;return o};
const nmk=s=>String(s||'').replace(/\s+/g,'').toLowerCase();
const etcPay=()=>S.pays.find(p=>nmk(p.name)==='기타');
const isSavProductPay=p=>S.cats.sav.some(a=>a.kind!=='legacy'&&nmk(a.name)===nmk(p.name));
function defaultGroups(s){const live=s.pays.filter(p=>!p.off),cards=live.filter(p=>p.kind==='card'),banks=live.filter(p=>p.kind==='bank'&&!s.cats.sav.some(a=>a.kind!=='legacy'&&nmk(a.name)===nmk(p.name))),cash=live.filter(p=>p.kind==='other'&&nmk(p.name)!=='기타'),pay=live.filter(p=>p.kind==='pay'),etc=live.filter(p=>nmk(p.name)==='기타');
  const g=a=>a.map(p=>({id:p.id,show:true}));
  return{var:g([...cards.slice(0,3),...cash.slice(0,1)]),fix:g([...banks,...cards,...pay,...cash.slice(0,1)]),in:g([...banks,...cash.slice(0,1)]),sav:g([...banks,...cash.slice(0,1)])}}
function groupOf(t){const G=(S.payGroups||{})[t];return G||defaultGroups(S)[t]}
const groupHas=(t,id)=>groupOf(t).some(x=>x.id===id);
/* 기록하기에 보일 버튼: 그룹의 show 항목. extra=true면 그룹 밖의 활성 수단(기타 포함)까지 */
function payChoices(t,extra){const G=groupOf(t),main=G.filter(x=>x.show).map(x=>payOf(x.id)).filter(p=>p&&S.pays.includes(p)&&!p.off);if(!extra)return main;
  const rest=S.pays.filter(p=>!p.off&&!main.includes(p)&&(t==='var'||t==='fix'||p.kind!=='card')&&!isSavProductPay(p));return[...main,...rest]}
/* 결제수단 확인이 필요한 거래: '기타'에 묶였거나, 그 유형의 수단 목록에 없는 수단을 쓰는 거래 */
function needsPay(e){if(e.type==='ccp')return false;const p=S.pays.find(x=>x.id===e.pay);if(!p)return true;if(nmk(p.name)==='기타')return true;if(isExp(e)&&(p.kind==='bank'||p.kind==='other'))return false;return!groupHas(e.type,p.id)&&!(S.payAlias||{})[e.pay]}
const needsPayE=()=>all().filter(needsPay);
const usesOfPay=id=>rawAll().filter(e=>e.pay===id||e.card===id);

/* ================= 마이그레이션: 이름만 다른 중복 수단 병합 =================
   규칙(이름 기준, 공백 무시): MERGE_RULES에 [옛 이름, 새 이름]으로 적는다 (웹 버전은 비어 있음)
   - 옛 수단이 '카드'면 모든 거래를 옮기고 옛 수단은 지운다(payAlias에 기록).
   - 옛 수단이 '은행 계좌'면 지출(변동·고정) 거래만 카드로 옮기고, 수입·저축 거래는 계좌에 그대로 둔다(급여 입금은 카드가 아니므로).
     계좌는 수입·저축 목록에만 남고 지출 목록에서는 빠진다.
   - 존재하지 않는 수단을 가리키는 거래는 '기타'로 옮기고 원래 값을 payWas에 남긴다.
   - 금액은 건드리지 않는다. 전후 유형별 합계·건수·카드별 합계를 비교해 migLog에 남긴다. */
const MERGE_RULES=[];
function planMigration(S0,E0){const by=n=>S0.pays.find(p=>nmk(p.name)===nmk(n)),moves=[];
  for(const[a,b]of MERGE_RULES){const A=by(a),B=by(b);if(A&&B&&A.id!==B.id)moves.push({from:A.id,to:B.id,fromName:A.name,toName:B.name,scope:A.kind==='card'?'all':'exp',drop:A.kind==='card'})}
  let pays=S0.pays.filter(p=>!moves.some(m=>m.drop&&m.from===p.id));let etc=pays.find(p=>nmk(p.name)==='기타');
  const upd=[],cnt={};let orphan=0;
  for(const e of E0){if(e.type==='ccp')continue;const m=moves.find(m=>m.from===e.pay&&(m.scope==='all'||isExp(e)));
    if(m){upd.push({...e,pay:m.to});cnt[m.from]=(cnt[m.from]||0)+1;continue}
    if(!pays.some(p=>p.id===e.pay)&&!moves.some(m=>m.from===e.pay)){if(!etc){etc=normPay({id:'p_etc',name:'기타',kind:'other'});pays=[...pays,etc]}upd.push({...e,pay:etc.id,payWas:e.pay||'(없음)'});orphan++}}
  const alias={...(S0.payAlias||{})};for(const m of moves)if(m.drop)alias[m.from]=m.to;
  const S1={...S0,pays,payAlias:alias};const G=defaultGroups(S1);
  /* 은행 계좌로 남은 수단은 지출 목록에서 뺀다 */
  for(const m of moves)if(!m.drop){G.fix=G.fix.filter(x=>x.id!==m.from);G.var=G.var.filter(x=>x.id!==m.from)}
  const keepG=S0.payGroups&&TO4.every(t=>S0.payGroups[t]);const groups=keepG?S0.payGroups:G;
  const used=(t,list)=>{const c={};for(const e of[...E0.filter(x=>!upd.some(u=>u.id===x.id)),...upd])if(e.type===t)c[e.pay]=(c[e.pay]||0)+1;return(list.slice().sort((a,b)=>(c[b.id]||0)-(c[a.id]||0))[0]||{}).id||''};
  const def={...(S0.payDef||{})};for(const t of TO4)if(!def[t]||!groups[t].some(x=>x.id===def[t]))def[t]=used(t,groups[t]);
  return{moves,upd,orphan,cnt,S1:{...S1,payGroups:groups,payDef:def}}}
function totalsOf(es,S_){const o={n:0,byType:{},byPay:{}};for(const e of es){if(e.type==='ccp')continue;o.n++;o.byType[e.type]=(o.byType[e.type]||0)+e.amount;const id=(S_.payAlias||{})[e.pay]||e.pay;o.byPay[id]=(o.byPay[id]||0)+e.amount}return o}
function verifyMigration(E0,E1,S1){const a=totalsOf(E0,S1),b=totalsOf(E1,S1),same=(x,y)=>JSON.stringify(Object.entries(x).sort())===JSON.stringify(Object.entries(y).sort());
  return{ok:a.n===b.n&&same(a.byType,b.byType),before:a,after:b}}
let migrating=false;
async function maybeMigrate(){if(S.mig5){if(S.mig6)maybeMigrate7();else maybeMigrate6();return}if(migrating||demo||!loaded||!sReady||!eReady)return;migrating=true;
  try{const E0=rawAll().slice(),P=planMigration(S,E0),E1=E0.map(e=>P.upd.find(u=>u.id===e.id)||e),V=verifyMigration(E0,E1,P.S1);
    if(!V.ok){console.error('migration check failed',V);status('결제수단 정리 중 합계 검증에 실패해 변경하지 않았어요. 설정에서 다시 시도할 수 있어요.');return}
    for(let i=0;i<P.upd.length;i+=10)await Promise.all(P.upd.slice(i,i+10).map(e=>mode==='db'?retry(()=>col.doc(e.id).set(rawOf(e))):Promise.resolve()));
    if(mode!=='db'){E=E1}
    const log={at:Date.now(),merged:P.moves.map(m=>({from:m.fromName,to:m.toName,moved:P.cnt[m.from]||0,removed:m.drop})),orphan:P.orphan,n:V.before.n,byTypeBefore:V.before.byType,byTypeAfter:V.after.byType,ok:true};
    S={...P.S1,mig5:true,migLog:log};await saveS();
    if(P.moves.length||P.orphan)toast(`결제수단을 정리했어요: ${P.moves.map(m=>`${m.fromName} → ${m.toName} ${P.cnt[m.from]||0}건`).join(', ')}${P.orphan?`, 연결 없는 거래 ${P.orphan}건 → 기타`:''}. 합계는 그대로예요.`);
    render();setTimeout(maybeMigrate6,0)}catch(e){console.error(e)}finally{migrating=false}}
/* 복지: S.welfare = 활성 항목, S.welfareAll = 비활성 포함 전체(설정 편집용). 저장 직전에 둘을 맞춘다. */
function syncWf(){const off=(S.welfareAll||[]).filter(w=>w.off&&!S.welfare.some(x=>x.id===w.id)),order=(S.welfareAll||[]).map(w=>w.id),all_=[...S.welfare,...off].sort((a,b)=>{const i=order.indexOf(a.id),j=order.indexOf(b.id);return(i<0?1e9:i)-(j<0?1e9:j)});S.welfareAll=all_}

/* ================= 결제 방식: 카드 결제 / 계좌 자동이체 / 계좌이체·현금 =================
   지출(변동·고정)마다 pm을 둔다. 예전 기록에 pm이 없으면 결제수단 종류로 정한다(카드·간편결제 → 카드, 계좌·현금 → 계좌이체·현금).
   카드 실적·혜택은 카드 결제만, 계좌 자동이체·계좌이체는 계좌 출금으로만 잡는다. 계좌 수단에는 카드 연동 안내를 띄우지 않는다. */
const PMN={card:'카드 결제',auto:'계좌 자동이체',xfer:'계좌이체·현금'};
const isCardLike=p=>!!p&&(p.kind==='card'||p.kind==='pay');
const pmByPay=(p,cur)=>isCardLike(p)?'card':cur==='auto'&&p&&p.kind==='bank'?'auto':'xfer';
function pmOf(e){if(!e||!isExp(e))return'';if(e.pm==='card'||e.pm==='auto'||e.pm==='xfer')return e.pm;const p=S.pays.find(x=>x.id===e.pay);return p?pmByPay(p):''}
/* 지출 목록 배지: 카드 결제는 배지 없음 */
function pmBadge(e){const m=pmOf(e);if(!m||m==='card')return'';const p=S.pays.find(x=>x.id===e.pay);return m==='auto'?'<span class="chip pmb pmb-auto">자동이체</span>':`<span class="chip pmb">${p&&p.kind==='other'?'현금':'계좌'}</span>`}
/* 이름으로 수단 종류 짐작: 같은 은행 이름이라도 "체크카드"면 카드, "통장·계좌"면 계좌 */
function guessKind(name){const n=String(name||'');if(/카드|card/i.test(n))return'card';if(/페이|pay|머니/i.test(n))return'pay';if(/현금|cash/i.test(n))return'other';if(/은행|뱅크|통장|계좌|적금|예금|세이프\s*박스|저축|증권|bank/i.test(n))return'bank';return''}

/* ================= 가장 많이 사용한 가맹점: 변동지출만 =================
   고정지출·카드대금·이체성 내역(사용처나 카테고리 이름에 이체·송금·카드대금 등)은 뺀다. 지출 탭과 AI 비서가 같은 기준을 쓴다. */
const XFER_RE=/카드\s*대금|카드값|이체|송금|계좌\s*이동|환전|충전/;
function isPlaceVar(e){if(!e||e.type!=='var'||!e.place||e.void)return false;if(XFER_RE.test(e.place))return false;const c=catOf('var',e.cat);return!(c&&XFER_RE.test(c.name||''))}
function topPlaces(es,n=8){const mp={};for(const e of es.filter(isPlaceVar)){const k=nkey(e.place),q=mp[k]||(mp[k]={p:e.place,v:0,n:0});q.v+=e.amount;q.n++}return Object.values(mp).sort((a,b)=>b.v-a.v||b.n-a.n).slice(0,n)}
