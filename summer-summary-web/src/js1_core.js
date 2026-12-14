{
/* ================= utils ================= */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>{const v=Math.round(n).toLocaleString('ko-KR');return typeof S!=='undefined'&&S.ui&&S.ui.cur==='₩'?(v.startsWith('-')?'-₩'+v.slice(1):'₩'+v):v+'원'};
const short=n=>{n=Math.round(n);const a=Math.abs(n);if(a>=10000){const v=a/10000;return(n<0?'-':'')+(v>=100?Math.round(v).toLocaleString('ko-KR'):Math.round(v*10)/10)+'만'}return n.toLocaleString('ko-KR')};
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const num=s=>Number(String(s??'').replace(/[^\d.]/g,''))||0;
const int=s=>Math.round(num(String(s??'').replace(/\./g,'')));
const fmtN=n=>n?Math.round(n).toLocaleString('ko-KR'):'';
const sum=a=>a.reduce((t,e)=>t+e.amount,0);
const uid8=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
/* 서비스 이름·부제 기본값 (사용자는 설정 → 화면 및 개인화에서 바꿀 수 있음) */
const BRAND={name:'Summer Summary.',sub:'쓰는 돈부터 자라는 저축까지',en:'Spend softly, save steadily.'};
const DOW=['일','월','화','수','목','금','토'];
const TY={var:{n:'변동지출',c:'var(--tv)'},fix:{n:'고정지출',c:'var(--tf)'},in:{n:'수입',c:'var(--ti)'},sav:{n:'저축',c:'var(--pinkD)'},ccp:{n:'카드대금 결제',c:'#6F5DB5'},xfer:{n:'계좌 이체',c:'#6F8BAE'}};
const TO4=['var','fix','in','sav'];
const isExp=e=>e.type==='var'||e.type==='fix';
const TO=['var','fix','in'];
const PAL=['var(--ink)','var(--dusty)','var(--lav)','var(--sage)','var(--mute)','var(--sub)'];
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const dtxt=d=>d===0?'같아요':`${won(Math.abs(d))} ${d>0?'더':'덜'}`;
const sgn=d=>d>0?'+':d<0?'−':'';


/* ================= data model =================
   Transaction        : entries (E)            {id,date,type,cat,pay,place,amount,ex,feel,tags,at}
   TransactionEvaluation: feel 'good'|'bad'|'' + tags[]
   Card / CardBenefit : S.pays (kind 'card')   benefits[] — each benefit carries its OWN 전월 실적 기준
   CardPerformance    : computed by cardInfo(card, monthKey)
   WelfareBenefit     : S.welfare[]            kind 'claim'(신청형) | 'grant'(지급형) | 'nonmoney'
   WelfareUsage       : months/<YYYY-MM>.wf[id] {used,applied,approved,paid,done}  (null = 자동/미입력)
   FinancialAssistantPlan : months/<YYYY-MM>.ai {mode,draft{catId:amt},ext(AI 결과)}
   unknown amounts are kept as null (never 0) and shown as '확인 필요' */
const mk=(p,a)=>a.map((x,i)=>{const[name,save]=Array.isArray(x)?x:[x];return{id:p+(i+1),name,budget:0,save:!!save}});
const SAVK={installment:'적금',irregular:'비정기 입금',isa:'ISA·증권',deposit:'예금',emergency:'비상금',invest:'투자',legacy:'이전 기록'},INVK=['isa','invest'];
function normAcc(a){return{id:String(a.id),name:String(a.name||''),off:!!a.off,link:String(a.link||''),budget:0,save:false,kind:SAVK[a.kind]?a.kind:'irregular',cycle:a.cycle==='fixed'?'fixed':'irregular',monthly:nOrNull(a.monthly),goal:nOrNull(a.goal),opening:nOrNull(a.opening),emergency:!!a.emergency,hidden:!!a.hidden}}
const SAV_DEF=()=>[{id:'s1',name:'예시 적금',kind:'installment',cycle:'fixed'},{id:'s2',name:'자유 저축',kind:'irregular',cycle:'irregular'},{id:'s3',name:'ISA 계좌',kind:'isa',cycle:'irregular'},{id:'s4',name:'비상금',kind:'emergency',cycle:'irregular',emergency:true}].map(normAcc);
const LEGACY_ACC=()=>normAcc({id:'sLegacy',name:'이전 저축·투자 기록',kind:'legacy',hidden:true});
const DEF=()=>{const c={in:mk('i',['월급','부수입','용돈','기타']),
  var:mk('v',['생활비','식비','카페 / 간식','미용','외식','건강 / 병원','쇼핑','취미 / 여가',['추가적금 / 주식',1],'이벤트','경조사','교통비','여행','기타','술','생필품']),
  fix:mk('f',['관리비 / 가스비','월세','교통비','정기구독',['저축 및 적금',1],'통신비','운동','보험','기타'])};
  const leg=[];for(const t of['var','fix']){leg.push(...c[t].filter(x=>x.save).map(x=>t+':'+x.id));c[t]=c[t].filter(x=>!x.save)}c.sav=[...SAV_DEF(),LEGACY_ACC()];
  return{ver:2,cats:c,legacySave:leg,goal:{emergency:null},pays:[['예시 은행 A','bank'],['예시 은행 B','bank'],['신용카드','card'],['현금 / 송금','other'],['기타','other']].map(([name,kind],i)=>normPay({id:'p'+(i+1),name,kind})),
  welfare:[],welfareStart:'',seed4:false,aiOn:true,weekStart:1,importType:'var',assetBal:{},extraAssets:[],assetHist:[],total:0,weekly:0,payGroups:normPG({}),payDef:{},payAlias:{},mig5:false,migLog:null,savGoals:{},savOpt:{inv:false,viz:'mountain'},ui:normUI({}),mig6:false,migLog6:null,budBackup:null,budLegacy:null,budConflicts:[],dues:[],mig8:false,wfSeeded:false,nav:null,cardLinkLog:null,...normAssets({})}};
function normBal(o){const r={};for(const[k,v]of Object.entries(o&&typeof o==='object'?o:{}))if(v&&Number.isFinite(+v.v))r[k]={v:+v.v,p:nOrNull(v.p),at:+v.at||0};return r}
const AKIND={cash:'입출금',deposit:'예금',stock:'주식·증권',isa:'ISA',fund:'펀드',other:'기타'};
function normXA(a){return{id:String(a.id),name:String(a.name||''),group:['bank','invest'].includes(a.group)?a.group:'bank',kind:AKIND[a.kind]?a.kind:'other'}}
const nOrNull=v=>v===null||v===undefined||v===''||!Number.isFinite(+v)?null:+v;
/* 혜택 한도 주기: month 월 · year 연 · day 일 · once 건당(1회 결제당) / 횟수 주기: day · month · year / 결제 구분: '' 전체 · online · offline · app 앱 결제 · autopay 자동이체 · subscription 정기결제 */
const CAPL={month:'월',year:'연',day:'일',once:'건당'},CNTL={day:'일',month:'월',year:'연'},CHL={online:'온라인',offline:'오프라인',app:'앱 결제',autopay:'자동이체',subscription:'정기결제'};
function normBen(b){const c=b.count&&+b.count.n>0?{n:+b.count.n,per:CNTL[b.count.per]?b.count.per:'month'}:null;
  return{id:String(b.id||'b'+uid8()),name:String(b.name||''),kind:['fixed','rate','percent','point','member','free','other'].includes(b.kind)?b.kind:'other',capPer:CAPL[b.capPer]?b.capPer:'month',amount:nOrNull(b.amount),rate:nOrNull(b.rate),cap:nOrNull(b.cap),minSpend:nOrNull(b.minSpend),count:c,cond:String(b.cond||''),match:String(b.match||''),channel:CHL[b.channel]?b.channel:'',check:Array.isArray(b.check)?b.check.map(String):[]}}
function normPay(p){const o={id:String(p.id),name:String(p.name||''),off:!!p.off,kind:['bank','card','pay','other'].includes(p.kind)?p.kind:'other',excl:Array.isArray(p.excl)?p.excl.map(String):[],
  ctype:['check','credit'].includes(p.ctype)?p.ctype:(p.ctype===''?'':'credit'),billDay:+p.billDay>=1&&+p.billDay<=31?+p.billDay:null,acct:String(p.acct||''),color:/^#[0-9a-fA-F]{6}$/.test(p.color||'')?p.color:'',link:String(p.link||''),issuer:String(p.issuer||''),desc:String(p.desc||p.benefit||'')};
  let bs=Array.isArray(p.benefits)?p.benefits.map(normBen):null;
  if(!bs){bs=[];if(+p.target||+p.rate||+p.cap)bs.push(normBen({id:'b1',name:'기본 혜택',kind:+p.rate?'rate':'other',rate:+p.rate||null,cap:+p.cap||null,minSpend:+p.target||null,cond:p.cond||''}))}
  o.benefits=bs;return o}
const WK={claim:'신청형',grant:'지급형',nonmoney:'비금전'};
function normWf(w){const fq=['monthly','yearly','oncePerYear'].includes(w.frequency)?w.frequency:(w.period==='month'?'monthly':+w.count===1?'oncePerYear':'yearly');return{frequency:fq,id:String(w.id),name:String(w.name||''),group:String(w.group||'기타'),kind:['claim','grant','nonmoney'].includes(w.kind)?w.kind:'claim',period:fq==='monthly'?'month':'year',limit:nOrNull(w.limit),count:fq==='oncePerYear'?1:nOrNull(w.count),
  payDate:/^\d{2}-\d{2}$/.test(w.payDate||'')?w.payDate:'',deadline:fq!=='monthly'&&/^\d{2}-\d{2}$/.test(w.deadline||'')?w.deadline:'',deadlineDay:fq==='monthly'?(+w.deadlineDay>=1&&+w.deadlineDay<=31?Math.round(+w.deadlineDay):20):null,btn:['apply','receive','use'].includes(w.btn)?w.btn:(fq==='monthly'&&w.kind!=='nonmoney'?'apply':w.kind==='grant'?'receive':'use'),off:!!w.off,post:!!w.post,desc:String(w.desc||''),cats:Array.isArray(w.cats)?w.cats.map(String):[],check:Array.isArray(w.check)?w.check.map(String):[]}}
function normS(d){if(!d||d.ver!==2||!d.cats||!Array.isArray(d.pays))return null;const cs={},leg=new Set(Array.isArray(d.legacySave)?d.legacySave.map(String):[]);for(const t of TO)cs[t]=(Array.isArray(d.cats[t])?d.cats[t]:[]).map(c=>({id:String(c.id),name:String(c.name),budget:+c.budget||0,save:!!c.save,off:!!c.off,icon:String(c.icon||'').slice(0,4)}));
  for(const t of['var','fix']){for(const c of cs[t])if(c.save)leg.add(t+':'+c.id);cs[t]=cs[t].filter(c=>!c.save)}
  cs.sav=Array.isArray(d.cats.sav)?d.cats.sav.map(normAcc):SAV_DEF();if(!cs.sav.some(a=>a.id==='sLegacy'))cs.sav.push(LEGACY_ACC());
  const wf=(Array.isArray(d.welfareAll)&&d.welfareAll.length?d.welfareAll:Array.isArray(d.welfare)?d.welfare:[]).map(normWf);for(const w of(Array.isArray(d.welfare)?d.welfare:[]))if(!wf.some(x=>x.id===String(w.id)))wf.push(normWf(w));
  for(const p of(Array.isArray(d.perks)?d.perks:[]))if(!wf.some(w=>w.id===String(p.id)))wf.push(normWf({id:p.id,name:p.name,group:p.provider||'기타',kind:'claim',period:p.period,limit:+p.limit||null,desc:[p.desc,p.rate,p.cond].filter(Boolean).join(' · ')}));
  return{ver:2,cats:cs,legacySave:[...leg],goal:{emergency:nOrNull((d.goal||{}).emergency)},pays:d.pays.map(normPay),welfare:wf.filter(w=>!w.off),welfareAll:wf,welfareStart:/^\d{4}-\d{2}$/.test(d.welfareStart||'')?d.welfareStart:'',seed4:!!d.seed4,aiOn:d.aiOn!==false,weekStart:d.weekStart===0?0:1,importType:['var','fix','in','sav','auto'].includes(d.importType)?d.importType:'var',assetBal:normBal(d.assetBal),extraAssets:(Array.isArray(d.extraAssets)?d.extraAssets:[]).map(normXA),assetHist:(Array.isArray(d.assetHist)?d.assetHist:[]).filter(x=>x&&+x.at&&Number.isFinite(+x.total)).slice(-90).map(x=>({at:+x.at,total:+x.total})),total:+d.total||0,weekly:+d.weekly||0,payGroups:normPG(d.payGroups),payDef:d.payDef&&typeof d.payDef==='object'?Object.fromEntries(Object.entries(d.payDef).map(([k,v])=>[k,String(v)])):{},payAlias:d.payAlias&&typeof d.payAlias==='object'?Object.fromEntries(Object.entries(d.payAlias).map(([k,v])=>[k,String(v)])):{},mig5:!!d.mig5,migLog:d.migLog&&typeof d.migLog==='object'?d.migLog:null,savGoals:Object.fromEntries(Object.entries(d.savGoals&&typeof d.savGoals==='object'?d.savGoals:{}).filter(([y,v])=>/^\d{4}$/.test(y)&&+v>0).map(([y,v])=>[y,Math.round(+v)])),savOpt:{inv:!!(d.savOpt||{}).inv,viz:(d.savOpt||{}).viz==='sprout'?'sprout':'mountain'},ui:normUI(d.ui),mig6:!!d.mig6,migLog6:d.migLog6&&typeof d.migLog6==='object'?d.migLog6:null,budBackup:d.budBackup&&typeof d.budBackup==='object'?d.budBackup:null,budLegacy:d.budLegacy&&typeof d.budLegacy==='object'?d.budLegacy:null,budConflicts:Array.isArray(d.budConflicts)?d.budConflicts:[],dues:(Array.isArray(d.dues)?d.dues:[]).map(normDue).filter(Boolean),mig8:!!d.mig8,wfSeeded:!!d.wfSeeded,nav:d.nav&&typeof d.nav==='object'?d.nav:null,cardLinkLog:d.cardLinkLog&&typeof d.cardLinkLog==='object'?d.cardLinkLog:null,...normAssets(d)}}
function normPG(g){const o={};for(const t of TO4)o[t]=Array.isArray((g||{})[t])?g[t].filter(x=>x&&x.id).map(x=>({id:String(x.id),show:x.show!==false})):null;return o}
const TAGS={good:['꼭 필요했음','가성비 좋음','계획한 소비','할인·혜택 사용','만족도가 높음'],bad:['충동구매','예상보다 비쌌음','중복 소비','거의 사용하지 않음','계획에 없던 소비']};
const remapE=e=>e&&(e.type==='var'||e.type==='fix')&&(S.legacySave||[]).includes(e.type+':'+e.cat)?{...e,type:'sav',cat:'sLegacy',legacy:e.type+':'+e.cat,feel:'',tags:[]}:e;
const normE=e=>remapE(normE0(e));
const normE0=e=>e&&typeof e.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(e.date)&&Number.isFinite(+e.amount)?(()=>{const feel=e.feel==='good'||e.feel==='bad'?e.feel:'';return{id:String(e.id),date:e.date,type:TY[e.type]?e.type:'var',cat:String(e.cat||''),pay:String(e.pay||''),place:String(e.place||e.memo||''),amount:Math.round(+e.amount),ex:!!e.ex,feel,tags:feel&&Array.isArray(e.tags)?e.tags.map(String).filter(t=>TAGS[feel].includes(t)):[],at:+e.at||0,...(e.inst&&typeof e.inst==='object'?{inst:normInst(e.inst)}:{}),...(e.void?{void:true}:{}),...((e.type==='var'||e.type==='fix')&&(e.pm==='card'||e.pm==='auto'||e.pm==='xfer')?{pm:e.pm}:{}),...(e.payWas?{payWas:String(e.payWas)}:{}),...(e.acct?{acct:String(e.acct)}:{}),...(e.type==='xfer'?{to:String(e.to||'')}:{}),...(e.type==='ccp'?{card:String(e.card||''),bill:/^\d{4}-\d\d$/.test(e.bill||'')?e.bill:e.date.slice(0,7),st:e.st==='failed'?'failed':'paid',exp:nOrNull(e.exp)}:{})}})():null;
const PLANF=[['income','다음 달 예상 수입'],['fix','고정 지출'],['var','변동 지출'],['save','저축'],['invest','투자'],['reserve','경조사·비상금']];
function normMo(d){d=d||{};const p={},l={},cb={},wf={},dp=d.plan||{};for(const[k]of PLANF)p[k]=+dp[k]||0;for(const[k,v]of Object.entries(dp.limits||{}))if(+v>0)l[k]=+v;p.limits=l;
  for(const[k,v]of Object.entries(d.cb||{})){const u={};for(const[b,n]of Object.entries((v||{}).uses||{}))if(+n>=0)u[b]=+n;cb[k]={actual:nOrNull((v||{}).actual),discount:nOrNull((v||{}).discount),uses:u}}
  for(const[k,v]of Object.entries(d.wf||{}))wf[k]={used:nOrNull(v.used),applied:nOrNull(v.applied),approved:nOrNull(v.approved),paid:nOrNull(v.paid),done:!!v.done,ad:/^\d{4}-\d\d-\d\d$/.test(v.ad||'')?v.ad:'',add:v.add&&typeof v.add==='object'?{u:+v.add.u||0,a:+v.add.a||0,p:+v.add.p||0}:null};
  for(const[k,v]of Object.entries(d.perk||{}))if(+v&&!wf[k])wf[k]={used:+v,applied:+v,approved:null,paid:+v,done:false};
  const ai=d.ai&&typeof d.ai==='object'?{mode:['base','save','relax'].includes(d.ai.mode)?d.ai.mode:'base',draft:Object.fromEntries(Object.entries(d.ai.draft||{}).filter(([,v])=>+v>=0).map(([k,v])=>[k,+v])),ext:d.ai.ext&&typeof d.ai.ext==='object'?d.ai.ext:null}:{mode:'base',draft:{},ext:null};
  return{bud:normBud(d.bud),budPrev:normBud(d.budPrev),hasPrev:!!d.hasPrev,memo:d.memo&&typeof d.memo==='object'?d.memo:{},plan:p,planPrev:d.planPrev&&typeof d.planPrev==='object'?d.planPrev:null,cb,wf,ai,saved:+d.saved||0}}

/* ---- initial data the user supplied (registered only when they press 등록하기) ---- */
const SEED_CARDS=[
 {id:'cDemoA',name:'예시 체크카드 A',kind:'card',ctype:'check',issuer:'예시 카드사',desc:'영화관 할인 (예시)',benefits:[
  {id:'movie',name:'영화관 할인',kind:'fixed',amount:3000,cap:3000,minSpend:200000,count:{n:1,per:'month'},cond:'영화관 가맹점 결제 시 (예시)',match:'시네마'}]},
 {id:'cDemoB',name:'예시 신용카드 B',kind:'card',ctype:'credit',issuer:'예시 카드사',desc:'캐시백 (예시)',benefits:[
  {id:'all',name:'전 가맹점 캐시백',kind:'rate',rate:0.5,cap:null,minSpend:300000,cond:'국내 가맹점 결제 시 (예시)',check:['월 최대 캐시백 한도']}]}];
const SEED_WF=[
 /* 새 가계부 기본 예시. 이름 앞 (예시)는 예시 데이터라는 표시 — 회사 기준에 맞춰 이름·금액·마감일을 고치거나 지우면 된다.
    월 단위: 매월 말일(31 → 짧은 달은 말일) 청구 마감 / 연 단위: deadline(월-일) 연간 마감 → D-Day · 알림 종 · 접속 팝업 · 완료 체크 */
 {id:'wx_fit',group:'건강지원비',name:'(예시) 건강지원비 - 체력단련비 지원',kind:'claim',frequency:'monthly',limit:50000,deadlineDay:31,post:true,desc:'월 최대 50,000원 · 영수증 청구 (예시)',cats:['fix:운동']},
 {id:'wx_checkup',group:'건강지원비',name:'(예시) 건강지원비 - 건강검진비 지원',kind:'claim',frequency:'oncePerYear',limit:300000,count:1,deadline:'11-30',desc:'연 1회 · 최대 300,000원 · 11월 30일까지 검진·청구 (예시)',cats:[]},
 {id:'wx_dev',group:'자기개발',name:'(예시) 자기개발 및 도서 지원비',kind:'claim',frequency:'monthly',limit:100000,deadlineDay:31,desc:'월 최대 100,000원 · 도서·강의 (예시)',cats:[]},
 {id:'wx_show',group:'문화생활',name:'(예시) 공연 관람 지원비',kind:'claim',frequency:'yearly',limit:200000,deadline:'12-15',desc:'연 최대 200,000원 · 12월 15일까지 청구 (예시)',cats:[]},
 {id:'wx_bday',group:'생일 복지',name:'(예시) 생일 축하 상품권 및 당일 반차',kind:'grant',frequency:'oncePerYear',limit:100000,count:1,deadline:'06-15',payDate:'06-15',desc:'상품권 100,000원 지급 · 생일 당일 반차 사용 가능 · 마감일을 내 생일로 바꿔 주세요 (예시)',check:['생일 날짜']},
 {id:'wx_seol',group:'명절상여금',name:'(예시) 명절상여금 (설)',kind:'grant',frequency:'oncePerYear',limit:300000,count:1,deadline:'02-05',payDate:'02-05',desc:'설 명절 300,000원 지급 · 해마다 설 날짜에 맞춰 바꿔 주세요 (예시)',check:['지급 예정일']},
 {id:'wx_chuseok',group:'명절상여금',name:'(예시) 명절상여금 (추석)',kind:'grant',frequency:'oncePerYear',limit:300000,count:1,deadline:'09-13',payDate:'09-13',desc:'추석 명절 300,000원 지급 · 해마다 추석 날짜에 맞춰 바꿔 주세요 (예시)',check:['지급 예정일']}];
function seedInto(s,opt){const o=JSON.parse(JSON.stringify(s));const nm=x=>String(x).replace(/\s+/g,'');let n=0;
  for(const c of opt&&opt.wfOnly?[]:SEED_CARDS)if(!o.pays.some(p=>nm(p.name)===nm(c.name))){o.pays.push(normPay(c));n++}
  for(const w of SEED_WF)if(!o.welfare.some(x=>x.id===w.id||nm(x.name)===nm(w.name))){const ww=normWf(w);ww.cats=(w.cats||[]).map(r=>{const[t,name]=r.split(':');const c=o.cats[t].find(q=>nm(q.name)===nm(name));return c?t+':'+c.id:null}).filter(Boolean);o.welfare.push(ww);if(Array.isArray(o.welfareAll)&&o.welfareAll.length)o.welfareAll.push(ww);n++}
  o.seed4=true;return{s:o,n}}

function userPath(id){if(!id)throw new Error('사용자 정보가 없어요');return`data/users/${id}/ledger`}
let S=DEF(),realS=null,E=[],D=[],MO={},MD={},demo=false,mode='loading',base=null,col=null,mcol=null,loaded=false,lastDel=null;
const now=new Date(),TODAY=ymd(now);let Y=now.getFullYear(),M=now.getMonth(),sel=TODAY,page='home';
const ui={io:'sheets',etab:'var',xtab:'exp',stab:'var',q:'',qt:'',qp:'',qf:''};

const rawAll=()=>demo?D:E;
/* all(): 소비·수입·저축 기록만. 카드대금 결제(ccp)와 취소된 구매(void)는 여기서 빠지므로 어떤 소비 통계에도 다시 더해지지 않는다. */
const all=()=>rawAll().filter(e=>e.type!=='ccp'&&e.type!=='xfer'&&!e.void),MOx=()=>demo?MD:MO;
const catOf=(t,id)=>(S.cats[t]||[]).find(c=>c.id===id)||{id,name:'미분류',budget:0,save:false};
const catRef=r=>{const[t,...x]=String(r).split(':');return catOf(t,x.join(':'))};
const payOf=id=>S.pays.find(p=>p.id===id)||(S.payAlias&&S.payAlias[id]&&S.pays.find(p=>p.id===S.payAlias[id]))||normPay({id,name:id?'삭제된 수단':'—'});
const cards=()=>S.pays.filter(p=>p.kind==='card');
const keyOf=(y,m)=>{const d=new Date(y,m,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const kY=k=>+k.slice(0,4),kM=k=>+k.slice(5)-1,kLabel=k=>`${kY(k)}년 ${kM(k)+1}월`,kShort=k=>`${kM(k)+1}월`;
const shiftK=(k,n)=>keyOf(kY(k),kM(k)+n);
const mkey=()=>keyOf(Y,M),CURK=keyOf(now.getFullYear(),now.getMonth());
const daysOf=k=>new Date(kY(k),kM(k)+1,0).getDate(),nDays=()=>daysOf(mkey());
const inMonth=k=>all().filter(e=>e.date.slice(0,7)===k),monthE=()=>inMonth(mkey());
const isCur=()=>mkey()===CURK;
const elapsedK=k=>k===CURK?now.getDate():k<CURK?daysOf(k):0,elapsed=()=>elapsedK(mkey());
const daysLeft=()=>daysOf(CURK)-now.getDate();
const mo=k=>MOx()[k]||(MOx()[k]=normMo({}));
function st(es){const o={in:0,fix:0,var:0,sav:0,n:0};for(const e of es){if(e.type==='ccp'||e.type==='xfer'||e.void)continue;o.n++;o[e.type]+=e.amount}o.exp=o.fix+o.var;o.save=o.sav;o.saving=o.sav;o.left=o.in-o.exp-o.sav;return o}
const prevSame=k=>{const es=inMonth(shiftK(k,-1));if(k!==CURK)return es;const d=now.getDate();return es.filter(e=>+e.date.slice(8)<=d)};
/* ================= 월별 예산 (연·월 단위로 독립) =================
   months/<YYYY-MM>.bud = MonthlyCategoryBudget 묶음 {var:{catId:금액}, fix:{…}, in:{예상 수입}, sav:{상품별 월 저축 목표}, total, weekly, src, at}
   - 사용자(경로)·월(문서 id)·카테고리(키)가 고유 조합이 된다. 다른 달 값을 절대 대신 쓰지 않는다.
   - 예산이 없으면 0 = '미설정'. 지난달 값은 사용자가 '지난달 예산 복사'를 눌러 저장할 때만 이 달로 들어온다. */
function normBud(b){if(!b||typeof b!=='object')return null;const nm=o=>Object.fromEntries(Object.entries(o&&typeof o==='object'?o:{}).filter(([,v])=>Number.isFinite(+v)&&+v>=0&&v!==''&&v!==null).map(([k,v])=>[k,Math.round(+v)]));
  const r={var:nm(b.var),fix:nm(b.fix),in:nm(b.in),sav:nm(b.sav),total:nOrNull(b.total),weekly:nOrNull(b.weekly),fixTotal:nOrNull(b.fixTotal),src:String(b.src||''),at:+b.at||0};return r}
const budOf=k=>(MOx()[k]||{}).bud||null;
const budHas=k=>{const b=budOf(k);return!!b&&(['var','fix','in','sav'].some(t=>Object.keys(b[t]).length)||b.total>0||b.fixTotal>0)};
const budSum=(k,t)=>{const b=budOf(k);if(!b)return 0;const v=Object.values(b[t]||{}).reduce((a,x)=>a+x,0);return t==='fix'&&!v&&b.fixTotal?b.fixTotal:v};
const bOf=t=>budSum(mkey(),t);
const planFor=k=>null;
const gVarK=k=>budSum(k,'var');
const gFixK=k=>budSum(k,'fix');
const gTotK=k=>{const b=budOf(k);return b&&b.total>0?b.total:gVarK(k)+gFixK(k)};
const limOf=(t,id,k)=>{const b=budOf(k);return b&&b[t]&&b[t][id]||0};
const weeklyOf=k=>{const b=budOf(k);return b&&b.weekly>0?b.weekly:0};
/* 주간·일일·페이스 계산의 기준 예산. '전체 지출 목표'(total)가 0보다 크면 카테고리 예산 입력 여부와 상관없이 그것을 최우선으로 쓴다.
   주간 예산은 변동지출을 재는 것이라, 전체 목표에서 고정지출 몫(고정 예산 합계, 없으면 이 달 기록된 고정지출)을 뺀 금액을 쓴다.
   전체 목표가 비었거나 0이면 지금처럼 변동 카테고리 예산 합계. */
const varBaseK=k=>{const b=budOf(k);if(b&&b.total>0){const fx=gFixK(k)||st(inMonth(k)).fix||0;return{v:Math.max(0,b.total-fx),from:'total',fix:fx,src:fx?`전체 지출 목표 ${won(b.total)} − 고정지출 ${won(fx)}`:`전체 지출 목표 ${won(b.total)} 기준`}}return{v:gVarK(k),from:'cats',fix:0,src:budgetSrc(k)}};
const budgetSrc=k=>{const b=budOf(k);return budHas(k)?(b.src||`${kLabel(k)} 예산 기준`):`${kShort(k)} 예산 미설정`};
function avg3(k){const ks=[1,2,3].map(i=>shiftK(k,-i)).filter(x=>inMonth(x).length),ss=ks.map(x=>st(inMonth(x))),o={n:ks.length,exp:0,var:0,fix:0,in:0,sav:0,save:0,cat:{}};
  for(const s of ss)for(const f of['exp','var','fix','in','sav'])o[f]+=s[f]/ks.length;for(const x of ks)for(const e of inMonth(x)){const id=e.type+':'+e.cat;o.cat[id]=(o.cat[id]||0)+e.amount/ks.length}return o}
const byCat=(es,t)=>{const o={};for(const e of es)if(!t||e.type===t){const id=(t?'':e.type+':')+e.cat;o[id]=(o[id]||0)+e.amount}return o};

/* ================= card performance (per benefit) ================= */
const recog=(c,es)=>sum(es.filter(e=>isExp(e)&&e.pay===c.id&&!e.ex&&!(c.excl||[]).includes(e.type+':'+e.cat)));
const BST={done:'실적 달성',near:'실적 달성 임박',short:'실적 미달',none:'실적 조건 없음',check:'조건 확인 필요'};
const BICON={done:'✓',near:'◐',short:'○',none:'–',check:'?'};
const cbOf=(k,id)=>(MOx()[k]||{cb:{}}).cb[id]||{actual:null,discount:null,uses:{}};
/* 가맹점 키워드는 쉼표 · 가운뎃점 · / 로 여러 개 (예: "교보문고, YES24, 알라딘") — 하나라도 들어가면 이용 1회 */
const matchKeys=m=>String(m||'').split(/\s*[,·ㆍ/|]\s*/).map(x=>x.trim().toLowerCase()).filter(Boolean);
function usesOf(c,b,k){const m=cbOf(k,c.id).uses[b.id];if(m!==undefined)return m;const ks=matchKeys(b.match);if(!ks.length)return 0;return inMonth(k).filter(e=>isExp(e)&&e.pay===c.id&&ks.some(q=>e.place.toLowerCase().includes(q))).length}
function benStat(c,b,k){const u=recog(c,inMonth(k)),pu=recog(c,inMonth(shiftK(k,-1))),ms=b.minSpend;let s;
  if(ms===null)s=b.check.some(x=>/실적/.test(x))?'check':'none';else if(u>=ms)s='done';else{const proj=k===CURK?u/now.getDate()*daysOf(k):u;s=u>=ms*.8||(k===CURK&&proj>=ms)?'near':'short'}
  const active=ms===null||pu>=ms,mu=usesOf(c,b,k);let yu=0;for(let i=0;i<12;i++)yu+=usesOf(c,b,`${k.slice(0,4)}-${pad(i+1)}`);
  const cntM=b=>b.count.n*(b.count.per==='day'?daysOf(k):1),allowed=b.count?Math.max(0,b.count.per==='year'?b.count.n-yu+mu:cntM(b)-mu):Infinity;
  let est=0,estHi=0,unknown=false;if(active){if(b.kind==='fixed'&&b.amount){const n=b.count?Math.min(mu,b.count.per==='year'?mu:cntM(b)):mu,capM=b.cap===null?Infinity:b.capPer==='day'?b.cap*daysOf(k):b.capPer==='once'?Infinity:b.cap;est=estHi=Math.min(capM,(b.capPer==='once'&&b.cap!==null?Math.min(b.amount,b.cap):b.amount)*n)}else if(b.kind==='rate'&&b.rate){est=null;unknown=b.cap===null}else if(b.kind==='percent'){est=null;unknown=true}}
  return{u,pu,ms,s,active,rem:ms!==null?Math.max(0,ms-u):0,p:ms?Math.min(1,u/ms):null,mu,yu,left:allowed,est,unknown}}
function cardInfo(c,k){const es=inMonth(k),total=sum(es.filter(e=>isExp(e)&&e.pay===c.id)),u=recog(c,es),B=c.benefits.map(b=>({b,...benStat(c,b,k)}));
  const rb=B.filter(x=>x.b.kind==='rate'&&x.active&&x.b.rate),lo=rb.length?Math.min(...rb.map(x=>x.b.rate)):0,hi=rb.length?Math.max(...rb.map(x=>x.b.rate)):0,capR=rb.length&&rb.every(x=>x.b.cap!==null)?Math.min(...rb.map(x=>x.b.cap)):Infinity;
  const fx=B.reduce((a,x)=>a+(typeof x.est==='number'?x.est:0),0),estLo=fx+Math.min(capR,Math.round(u*lo/100)),estHi=fx+Math.min(capR,Math.round(u*hi/100));
  const order=['done','near','short','check','none'],best=B.length?B.map(x=>x.s).sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0]:'none';
  const checks=[...new Set([...(c.ctype?[]:['카드 종류']),...c.benefits.flatMap(b=>b.check)])],lg=cbOf(k,c.id);
  return{c,total,u,B,estLo,estHi,lo,hi,best,checks,actual:lg.actual,discount:lg.discount,unknownCap:rb.some(x=>x.b.cap===null)}}
const ctypeTxt=c=>c.ctype==='check'?'체크카드':c.ctype==='credit'?'신용카드':'카드 종류 확인 필요';

/* ================= welfare usage ================= */
const WST={avail:'사용 가능',usedDone:'사용 완료',before:'신청 전',applied:'신청 완료',wait:'지급 대기',paid:'지급 완료',soon:'기한 임박',expired:'기한 만료',check:'상세 조건 확인 필요'};
const postOf=w=>!!(w.post||w.id==='w_fit'||w.id==='wx_fit'||/운동비|체력단련/.test(w.name));
const linkedSpend=(w,k)=>sum(inMonth(k).filter(e=>isExp(e)&&w.cats.includes(e.type+':'+e.cat)));
function wfMonth(w,k){const r=(MOx()[k]||{wf:{}}).wf[w.id]||{used:null,applied:null,approved:null,paid:null,done:false},auto=r.used===null&&w.cats.length?linkedSpend(w,k):null;
  return{used:r.used??auto??0,autoUsed:r.used===null&&auto!==null,applied:r.applied??0,approved:r.approved,paid:r.paid??0,done:r.done}}
const yearKeys=k=>Array.from({length:12},(_,i)=>`${k.slice(0,4)}-${pad(i+1)}`);
function eligibleMonths(y){const s=S.welfareStart;if(!s)return 12;const sy=+s.slice(0,4),sm=+s.slice(5);return sy<y?12:sy>y?0:13-sm}
function wfInfo(w,k){const y=kY(k),cur=k.slice(0,4)===CURK.slice(0,4);
  if(w.kind==='nonmoney'){const done=yearKeys(k).some(x=>wfMonth(w,x).done);return{w,kind:w.kind,s:done?'usedDone':'avail',done,yearCap:0,usedY:0,appliedY:0,paidY:0,left:0,usable:0}}
  const ms=w.period==='month'?wfMonth(w,k):null,Y12=yearKeys(k).map(x=>wfMonth(w,x)),usedY=Y12.reduce((a,x)=>a+x.used,0),appliedY=Y12.reduce((a,x)=>a+x.applied,0),paidY=Y12.reduce((a,x)=>a+x.paid,0);
  const yearCap=w.limit===null?null:w.period==='month'?w.limit*eligibleMonths(y):w.limit;let s,left,usable;
  if(w.kind==='grant'){s=paidY>0?'paid':'wait';left=w.limit===null?null:Math.max(0,w.limit-paidY);usable=left}
  else if(w.period==='month'){const u=Math.min(ms.used,w.limit??ms.used);left=w.limit===null?null:Math.max(0,w.limit-Math.max(ms.used,ms.applied));
    s=ms.paid>0&&ms.paid>=ms.applied?'paid':ms.applied>0?'wait':u>0?'before':k<CURK?'expired':k===CURK&&daysLeft()<=7&&left?'soon':'avail';
    const futureM=cur?Math.min(11-now.getMonth(),eligibleMonths(y)):0;usable=w.limit===null?null:(k>=CURK?left:0)+(k===CURK?w.limit*futureM:0)}
  else{const used=Math.max(usedY,appliedY,paidY);left=w.limit===null?null:Math.max(0,w.limit-used);
    s=paidY>0&&paidY>=appliedY&&left===0?'paid':appliedY>paidY?'wait':usedY>appliedY?'before':y<now.getFullYear()?'expired':(now.getMonth()===11&&left)?'soon':paidY>0?'paid':'avail';usable=left}
  const unapplied=w.kind==='claim'?(w.period==='month'?Math.max(0,Math.min(ms.used,w.limit??ms.used)-ms.applied):Math.max(0,Math.min(usedY,w.limit??usedY)-appliedY)):0;
  return{w,kind:w.kind,s,ms,usedY,appliedY,paidY,yearCap,left,usable,unapplied,check:w.check.length>0}}
function wfTotals(k){const L=S.welfare.map(w=>wfInfo(w,k)),m=L.filter(x=>x.kind!=='nonmoney'),sumN=f=>m.reduce((a,x)=>a+(x[f]||0),0);
  return{L,cap:sumN('yearCap'),used:sumN('usedY'),applied:sumN('appliedY'),paid:sumN('paidY'),usable:sumN('usable'),unapplied:sumN('unapplied'),nonmoney:L.length-m.length,unknown:m.some(x=>x.yearCap===null)}}
/* ================= savings (SavingAccount / SavingTransaction / SavingGoal) ================= */
const savAccts=()=>S.cats.sav.filter(a=>!a.hidden||all().some(e=>e.type==='sav'&&e.cat===a.id));
const savE=(id)=>all().filter(e=>e.type==='sav'&&(!id||e.cat===id));
function accStat(a,k){const es=savE(a.id),endK=k,cum=sum(es.filter(e=>e.date.slice(0,7)<=endK)),month=sum(es.filter(e=>e.date.slice(0,7)===k)),year=sum(es.filter(e=>e.date.slice(0,4)===k.slice(0,4)&&e.date.slice(0,7)<=k));
  const first=es.map(e=>e.date.slice(0,7)).sort()[0];let span=1;if(first){span=Math.max(1,Math.min(12,(kY(k)-kY(first))*12+kM(k)-kM(first)+1))}const recent=sum(es.filter(e=>e.date.slice(0,7)<=k&&e.date.slice(0,7)>shiftK(k,-span)));
  const bal=(a.opening||0)+cum;return{a,cum,bal,hasOpening:a.opening!==null,month,year,avg:first?Math.round(recent/span):0,goalP:a.goal?bal/a.goal:null,invest:INVK.includes(a.kind)}}
const emergencyBal=k=>savAccts().filter(a=>a.emergency).reduce((t,a)=>t+accStat(a,k).bal,0);
const yearSav=k=>sum(savE().filter(e=>e.date.slice(0,4)===k.slice(0,4)&&e.date.slice(0,7)<=k));
const yearIn=k=>sum(all().filter(e=>e.type==='in'&&e.date.slice(0,4)===k.slice(0,4)&&e.date.slice(0,7)<=k));
const rateOf=(sv,inc)=>inc?Math.round(sv/inc*1000)/10:null;

/* ================= toast & status ================= */
let tt;function toast(msg,act,fn){$('#tmsg').textContent=msg;const b=$('#tact');b.hidden=!act;if(act){b.textContent=act;b.onclick=()=>{fn();$('#toast').classList.remove('show')}}$('#toast').classList.add('show');clearTimeout(tt);tt=setTimeout(()=>$('#toast').classList.remove('show'),5000)}
const LOCALMSG=window.SS_DEMO_PAGE?'체험 화면이에요. 기록은 <b>이 브라우저에만</b> 저장돼요. <a href="login.html">로그인</a>하면 어디서든 이어서 쓸 수 있어요.':'계정에 연결하지 못해 <b>이 브라우저에만</b> 저장돼요. <a href="login.html">다시 로그인</a>해 주세요.';
function status(h){const s=$('#status');s.hidden=!h;s.innerHTML=h||''}
function banner(){const lm=mode==='local'?LOCALMSG+' ':'';
  if(demo)status('예시 데이터를 보는 중이에요 — 저장되지 않아요. 직접 기록하면 예시는 사라져요. <button type="button" id="demoOff">예시 끄기</button>');
  else if(loaded&&!E.length)status(lm+'아직 기록이 없어요. <b>+ 기록하기</b>로 첫 내역을 남기거나 설정에서 구글 시트 내역을 가져오세요. <button type="button" id="demoOn">예시 데이터로 둘러보기</button>');
  else if(loaded&&$('#status').querySelector('#demoOn,#demoOff'))status(mode==='local'?LOCALMSG:'')}

/* ================= storage ================= */
function saveLocal(){lsSet('gagyebu-v2',JSON.stringify({E,S,MO}))}
function loadLocal(){try{const j=JSON.parse(lsGet('gagyebu-v2')||'null');if(j){S=normS(j.S)||S;E=(j.E||[]).map(normE).filter(Boolean);MO={};for(const[k,v]of Object.entries(j.MO||{}))MO[k]=normMo(v)}}catch(e){}}
async function retry(fn){try{return await fn()}catch(e){if(e&&(e.code==='unavailable'||e.code==='resource_exhausted')){await new Promise(r=>setTimeout(r,800+Math.random()*700));return fn()}throw e}}
function fail(e){failHook();toast(e&&e.code==='quota_exceeded'?'저장 공간이 가득 찼어요. 오래된 내역을 지워 주세요.':'저장하지 못했어요. 잠시 후 다시 시도해 주세요.')}
async function putEntry(e){if(demo)stopDemo();if(mode==='db')await retry(()=>col.doc(e.id).set(e));else{const i=E.findIndex(x=>x.id===e.id);i<0?E.push(e):E[i]=e;saveLocal();render()}}
async function delEntry(id){if(mode==='db')await retry(()=>col.doc(id).delete());else{E=E.filter(x=>x.id!==id);saveLocal();render()}}
let sChain=Promise.resolve();
function saveS(){syncWf();const data=JSON.parse(JSON.stringify(S));const p=sChain.then(async()=>{if(mode==='db')await retry(()=>base.set(data));else saveLocal();savedHook()});sChain=p.catch(()=>{});render();return p}
const mT={};let mChain=Promise.resolve();
function saveMonth(k,now_){if(demo)return;clearTimeout(mT[k]);const go=()=>{const m=MO[k];if(!m)return;m.saved=Date.now();const data=JSON.parse(JSON.stringify(m));mChain=mChain.then(async()=>{if(mode==='db')await retry(()=>mcol.doc(k).set(data));else saveLocal();savedHook();const s=$('#savedAt');if(s)s.textContent='저장됨 · '+new Date().toTimeString().slice(0,5)}).catch(fail)};if(now_)go();else mT[k]=setTimeout(go,800)}
const guardDemo=()=>{if(demo){toast('예시를 보는 중에는 저장되지 않아요. 예시를 끄고 다시 해 주세요.');return true}return false};

let sReady=false,eReady=false,mReady=false;
async function init(){
  let db=null,user=null,id=null;
  try{if(window.claude&&claude.use)[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);id=user?await user.id():null}catch(e){}
  if(!db||!id){mode='local';loadLocal();loaded=true;sReady=eReady=mReady=true;status(LOCALMSG);render();maybeMigrate();if(window.SS_DEMO_PAGE&&!E.length)startDemo();return}
  mode='db';base=db.doc(userPath(id));col=base.collection('entries');mcol=base.collection('months');
  let got=false;const timer=setTimeout(()=>{if(!got)status('데이터를 아직 불러오지 못했어요. 연결이 느릴 수 있어요 — 잠시 기다려 주세요.')},10000);
  base.onSnapshot(s=>{const n=normS(s.exists?s.data():null);if(n){if(demo)realS=n;else{S=n;E=E.map(remapE)}}if(!s.metadata||!s.metadata.fromCache)sReady=true;render();maybeMigrate()},()=>{});
  mcol.onSnapshot(s=>{if(!s.metadata||!s.metadata.fromCache)mReady=true;const n={};for(const d of s.docs)n[d.id]=normMo(d.data());for(const k of Object.keys(mT))if(MO[k])n[k]=MO[k];MO=n;render();maybeMigrate()},()=>{});
  col.onSnapshot(s=>{E=s.docs.map(d=>normE({...d.data(),id:d.id})).filter(Boolean);if(!s.metadata.fromCache){got=true;clearTimeout(timer);if($('#status').textContent.startsWith('데이터를'))status('')}loaded=true;render();if(got)eReady=true;maybeMigrate()},()=>{clearTimeout(timer);loaded=true;status('데이터를 불러오지 못했어요. 페이지를 다시 열어 주세요.');render()});
}


/* ================= demo (sample data — flagged by `demo`, never saved) ================= */
function startDemo(){
  realS=S;S=seedInto(S).s;S.goal={emergency:3000000};S.dues=demoDues();const s4=S.cats.sav.find(a=>a.id==='s4');if(s4)s4.opening=600000;const s1=S.cats.sav.find(a=>a.id==='s1');if(s1){s1.monthly=500000;s1.goal=12000000}const fc=(t,n)=>S.cats[t].find(c=>c.name===n)||S.cats[t][0];
  [['var','식비',300000],['var','외식',200000],['var','카페 / 간식',80000],['var','생활비',100000],['var','쇼핑',150000],['var','취미 / 여가',100000],['var','교통비',60000],['var','술',80000],['var','생필품',50000],['var','미용',60000],['var','경조사',100000],['fix','관리비 / 가스비',150000],['fix','월세',450000],['fix','정기구독',30000],['fix','통신비',60000],['fix','운동',60000],['fix','보험',55000],['fix','교통비',62000]].forEach(([t,n,b])=>fc(t,n).budget=b);
  const P=n=>(S.pays.find(p=>p.name===n)||{}).id||'',KB=P('예시 신용카드 B'),SH=P('예시 체크카드 A');
  const T=[['식비','동네 마트',KB,15000,52000],['카페 / 간식','동네 카페',KB,4500,7800],['외식','동네 김치찌개',KB,9000,16000],['교통비','택시',KB,7000,18000],['쇼핑','온라인 쇼핑몰',KB,29000,89000],['생필품','생활용품점',SH,3000,15000],['술','이자카야',KB,25000,60000],['카페 / 간식','편의점',P('예시 은행 B'),2500,6000],['생활비','세탁소',P('현금 / 송금'),6000,12000],['외식','배달 앱',KB,18000,32000]];
  const r=(a,b)=>Math.round((a+Math.random()*(b-a))/100)*100;D=[];MD={};let k=0;
  const gen=(y,m,n)=>{const add=(d,t,cn,place,pay,a,feel='',tags=[])=>{if(d<=n)D.push({id:'demo'+k++,date:`${y}-${pad(m+1)}-${pad(d)}`,type:t,cat:fc(t,cn).id,pay,place,amount:a,ex:false,feel,tags,at:k})};
    add(1,'fix','관리비 / 가스비','관리사무소',P('예시 은행 A'),148000);add(1,'fix','월세','월세',P('예시 은행 A'),300000);add(2,'fix','보험','실손보험',P('예시 은행 A'),55000);add(3,'fix','운동','동네 체육관',KB,60000);add(5,'fix','정기구독','영상 구독',KB,17000);add(5,'fix','정기구독','음악 구독',KB,10900);add(10,'sav','예시 적금','적금 자동이체',P('예시 은행 B'),500000);add(26,'sav','비상금','비상금 모으기',P('예시 은행 B'),150000);if(m%2)add(15,'sav','자유 저축','여유자금',P('예시 은행 A'),r(50000,120000));add(15,'fix','통신비','통신사',KB,58000);add(1,'fix','교통비','교통카드',KB,62000);
    add(5,'in','월급','월급',P('예시 은행 A'),2600000);add(3,'in','부수입','부업 정산',P('예시 은행 B'),180000);
    add(13,'var','취미 / 여가','동네 시네마',SH,15000,'good',['할인·혜택 사용']);add(12,'var','미용','미용실',KB,55000,'good',['꼭 필요했음']);add(8,'var','외식','친구 생일 저녁',KB,64000,'good',['만족도가 높음']);
    add(23,'var','쇼핑','세일 니트',KB,79000,'bad',['충동구매','거의 사용하지 않음']);add(27,'var','술','2차 이자카야',KB,48000,'bad',['계획에 없던 소비']);add(19,'var','외식','배달 앱',KB,31000,'bad',['예상보다 비쌌음']);add(25,'sav','ISA 계좌','ETF 매수',P('예시 은행 B'),200000);
    if(m%3===0)add(18,'var','경조사','친구 결혼식',P('현금 / 송금'),100000,'good',['꼭 필요했음']);if(m===8)add(9,'var','여행','여행 항공권',KB,286000);
    for(let d=1;d<=n;d++){const c=Math.floor(Math.random()*3)+(d%6===0?0:1);for(let j=0;j<c;j++){const t=T[Math.floor(Math.random()*T.length)];add(d,'var',t[0],t[1],t[2],r(t[3],t[4]))}}
    const key=`${y}-${pad(m+1)}`,mm=normMo({});const past=key<CURK;
    mm.wf.wx_fit={used:null,applied:past?50000:null,approved:past?50000:null,paid:past?50000:null,done:false};
    if(m%2===0)mm.wf.wx_dev={used:32000,applied:past?32000:null,approved:null,paid:past?32000:null,done:false};
    if(m===8)mm.wf.wx_chuseok={used:null,applied:null,approved:null,paid:300000,done:true};if(m===8)mm.wf.wx_show={used:66000,applied:66000,approved:66000,paid:66000,done:false};
    if(key<CURK){mm.bud=normBud({var:Object.fromEntries(S.cats.var.filter(c=>c.budget).map(c=>[c.id,c.budget])),fix:Object.fromEntries(S.cats.fix.filter(c=>c.budget).map(c=>[c.id,c.budget])),in:{[fc('in','월급').id]:2600000},sav:{s1:500000},src:'예시 예산',at:1})}
    MD[key]=mm};
  for(let i=4;i>=0;i--){const q=new Date(now.getFullYear(),now.getMonth()-i,1);gen(q.getFullYear(),q.getMonth(),i?new Date(q.getFullYear(),q.getMonth()+1,0).getDate():now.getDate())}
  demo=true;
  {const P=n=>(S.pays.find(p=>p.name===n)||{}).id,asOf=ymd(new Date(now.getFullYear(),now.getMonth(),1)),info={};
    [['예시 은행 A',1650000,'salary'],['예시 은행 B',480000,'checking']].forEach(([n,v,t])=>{const id=P(n);if(id)info[id]={base:v,asOf,type:t,inTotal:true,inCash:true,last4:'',inst:n,memo:'',recAt:Date.now()-3*864e5}});
    for(const c of S.pays.filter(p=>p.kind==='card'))S.pays=S.pays.map(p=>p.id===c.id?{...p,acct:P('예시 은행 A')||'',ctype:p.ctype||'check'}:p);
    S.acctInfo=info;S.extraAccts=[];S.debts=[];S.trades=[];S.adjLog=[];S.priceLog=[];S.fx={USDKRW:{baseCurrency:'USD',quoteCurrency:'KRW',rate:1380,prev:1376,date:lastTradingDate('US'),at:Date.now()-3600e3,provider:'mock',status:'ok'}};S.invOpt={...S.invOpt,fxMode:'current',maxShare:40};S.mkt=normMkt({lastOk:Date.now()-3600e3});S.closes=[];S.invSnaps=[];S.quotes={};
    S.invAccts=[{id:'iDemoIsa',name:'ISA 계좌',broker:'예시 증권',type:'isa',cur:'KRW',cash:84000,unk:0,init:{total:null,date:asOf,resolved:true},linkSav:'s3',inTotal:true,off:false},{id:'iDemoUs',name:'해외주식 계좌',broker:'예시 증권',type:'overseas',cur:'USD',cash:120000,unk:0,init:{total:null,date:asOf,resolved:true},linkSav:'',inTotal:true,off:false}];
    const hp=(acct,sym,q,avg,i)=>{const x=SYMS.find(z=>z.sym===sym),pr=MOCKP[sym],w=1+((hash(sym)%120)-60)/1000;const r=regionOf(x.market),pd=r==='KR'?ymdShift(lastTradingDate('KR'),-1):lastTradingDate('US');return{id:'hD'+i,acct,market:x.market,sym,name:x.name,qty:q,avg,cost:avg*q,cur:x.cur,price:+(pr*w).toFixed(pr>1000?0:2),prev:+(pr*(w-.006)).toFixed(pr>1000?0:2),priceDate:tradingDay(r,pd)?pd:lastTradingDate(r),priceAt:Date.now()-3600e3,mktAt:0,fetchedAt:Date.now()-3600e3,provSym:'',src:'mock',priceMode:'auto',closeId:'',pmemo:'',pend:'',status:'close',fxBuy:x.cur==='USD'?1340:null,inTotal:true,order:i}};
    S.holdings=[hp('iDemoIsa','360750',40,19800,1),hp('iDemoIsa','449170',12,102000,2),hp('iDemoIsa','069500',8,37500,3),hp('iDemoUs','AAPL',3.5,190,4),hp('iDemoUs','SCHD',20,27.5,5),hp('iDemoUs','TSLA',1,380,6)];
    const T=assetModel();S.snaps=[];for(let i=180;i>=1;i-=3){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i),f=1-i*.0009+Math.sin(i/9)*.006;S.snaps.push({d:ymd(d),total:Math.round(T.total*f),liab:Math.round(T.liab*(1+i/400)),net:Math.round(T.total*f-T.liab*(1+i/400)),cash:Math.round(T.g.cash*f),sav:Math.round(T.g.sav*(1-i*.002)),inv:Math.round(T.g.inv*(f-.01)),other:0})}
    S.snaps.push({d:ymd(new Date(now-864e5)),total:Math.round(T.total-96000),liab:T.liab,net:Math.round(T.net-96000),cash:T.g.cash,sav:T.g.sav,inv:Math.round(T.g.inv-96000),other:0})}
  for(const key of Object.keys(MD)){if(key>=CURK)continue;for(const c of cards()){const x=cardInfo(c,key);if(x.estLo)MD[key].cb[c.id]={actual:x.estLo,discount:null,uses:{}}}}
  const early=now.getDate()<7;if(early){const pm=shiftK(CURK,-1);Y=kY(pm);M=kM(pm);sel=null}else{Y=now.getFullYear();M=now.getMonth();sel=TODAY}
  render(true);toast(early?'샘플 데이터예요. 달이 막 시작돼서 지난달부터 보여드려요.':'샘플 데이터예요. 저장되지 않아요.')
}
function stopDemo(){demo=false;D=[];MD={};if(realS){S=realS;realS=null}render(true)}
