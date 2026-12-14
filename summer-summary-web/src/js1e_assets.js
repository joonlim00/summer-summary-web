
/* ================= 내 자산 · 통합 자산 모델 (Stock) =================
   계정(AssetAccount)
   - 은행·현금 계좌 = 결제수단 중 '계좌'(S.pays kind bank, 저축 상품과 이름이 같은 것은 제외) + 직접 추가한 계좌(S.extraAccts).
     계좌별 추가 정보는 S.acctInfo[id] = {base 기준 잔액, asOf 기준일, type, inTotal, inCash, last4, inst, memo, recAt}
   - 저축 상품 = S.cats.sav (잔액 = 시작 잔액 + 저축 기록). 투자 계좌에 연결된 상품은 투자 계좌가 원본이 된다.
   - 투자 계좌 = S.invAccts {id,name,broker,type,cur,cash,unk(미분류),init:{total,date,resolved},linkSav}
   - 보유 종목 = S.holdings {id,acct,market,sym,name,qty,avg,cost,cur,price,prev,priceAt,src,status,fxBuy,order}
   - 매매 기록 = S.trades, 잔액 조정 = S.adjLog, 스냅샷 = S.snaps, 기타 부채 = S.debts, 시세 캐시 = S.quotes, 환율 = S.fx
   거래(entry)가 어느 계좌에 영향을 주는지는 acctOfEntry()가 한 곳에서 정한다. 연결이 없으면 임의로 정하지 않고 '계좌 확인 필요'로 둔다. */
function normAssets(d){d=d||{};const arr=a=>Array.isArray(a)?a:[],obj=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{},n=v=>v===null||v===undefined||v===''||!Number.isFinite(+v)?null:+v,dt=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?s:'';
  const AT=['checking','salary','deposit','installment','invlink','cash','other'];
  const info={};for(const[k,v]of Object.entries(obj(d.acctInfo)))info[k]={base:n(v.base),asOf:dt(v.asOf),type:AT.includes(v.type)?v.type:'checking',inTotal:v.inTotal!==false,inCash:v.inCash!==false,last4:String(v.last4||'').replace(/\D/g,'').slice(-4),inst:String(v.inst||''),memo:String(v.memo||'').slice(0,300),recAt:+v.recAt||0,cur:'KRW'};
  return{acctInfo:info,extraAccts:arr(d.extraAccts).filter(a=>a&&a.id).map(a=>({id:String(a.id),name:String(a.name||''),off:!!a.off})),
    invAccts:arr(d.invAccts).filter(a=>a&&a.id).map(a=>({id:String(a.id),name:String(a.name||''),broker:String(a.broker||''),type:['general','isa','pension','overseas','other'].includes(a.type)?a.type:'general',cur:a.cur==='USD'?'USD':'KRW',cash:n(a.cash)||0,unk:n(a.unk)||0,init:a.init&&typeof a.init==='object'?{total:n(a.init.total),date:dt(a.init.date),resolved:!!a.init.resolved}:{total:null,date:'',resolved:false},linkSav:String(a.linkSav||''),inTotal:a.inTotal!==false,off:!!a.off})),
    holdings:arr(d.holdings).filter(h=>h&&h.id).map(h=>{const raw=String(h.sym||'').toUpperCase(),kr=/^([0-9A-Z]{6})\.(KS|KQ)$/.exec(raw),mk=['KRX','KOSDAQ','NYSE','NASDAQ','OTHER'].includes(h.market)?h.market:'OTHER';return{id:String(h.id),acct:String(h.acct||''),market:kr&&mk==='OTHER'?(kr[2]==='KQ'?'KOSDAQ':'KRX'):mk,sym:kr?kr[1]:raw,provSym:String(h.provSym||(kr?raw:'')),mktAt:+h.mktAt||0,fetchedAt:+h.fetchedAt||0,delayMin:n(h.delayMin),watch:!!h.watch,name:String(h.name||''),qty:n(h.qty)||0,avg:n(h.avg),cost:n(h.cost),cur:h.cur==='USD'?'USD':'KRW',price:n(h.price),prev:n(h.prev),priceAt:+h.priceAt||0,src:String(h.src||'manual'),priceMode:h.priceMode==='auto'?'auto':'manual',priceDate:dt(h.priceDate)||legacyPriceDate(h,mk,kr),closeId:String(h.closeId||''),pmemo:String(h.pmemo||'').slice(0,80),pend:String(h.pend||''),pendSkip:String(h.pendSkip||''),status:['close','manual','failed','limit'].includes(h.status)?h.status:h.priceMode==='auto'&&['fresh','realtime','delayed'].includes(h.status)?'close':h.status==='failed'?'failed':'manual',fxBuy:n(h.fxBuy),inTotal:h.inTotal!==false,order:+h.order||0}}),invSnaps:arr(d.invSnaps).filter(x=>x&&x.acct&&dt(x.d)).slice(-1500),
    trades:arr(d.trades).filter(t=>t&&t.id).slice(-500),adjLog:arr(d.adjLog).filter(x=>x&&x.id).slice(-300),snaps:arr(d.snaps).filter(x=>x&&dt(x.d)).slice(-500),debts:arr(d.debts).filter(x=>x&&x.id).map(x=>({id:String(x.id),name:String(x.name||''),amount:n(x.amount)||0,memo:String(x.memo||'')})),
    quotes:obj(d.quotes),fx:obj(d.fx),priceLog:arr(d.priceLog).slice(-100),invOpt:{provider:['manual','server','production','mock'].includes((d.invOpt||{}).provider)?d.invOpt.provider:'manual',fxMode:(d.invOpt||{}).fxMode==='purchase'?'purchase':'current',maxShare:n((d.invOpt||{}).maxShare),lastRefresh:+(d.invOpt||{}).lastRefresh||0,lastManual:+(d.invOpt||{}).lastManual||0,interval:['open','1h','6h','12h','1d','off'].includes((d.invOpt||{}).interval)?d.invOpt.interval:'12h'},closes:arr(d.closes).filter(c=>c&&c.symbol&&dt(c.tradingDate)&&+c.closePrice>0).slice(-600),mkt:normMkt(d.mkt),mig7:!!d.mig7,assetBackup:d.assetBackup||null}}
/* 시장 데이터 설정 — API 키는 여기에 두지 않는다 (GitHub Secrets · Supabase Secret · 서버 환경변수에만) */
function normMkt(m){m=m&&typeof m==='object'?m:{};const run=m.lastRun&&typeof m.lastRun==='object'?m.lastRun:null;
  return{mode:m.mode==='manual'?'manual':'daily',us:['alpha-vantage','manual'].includes(m.us)?m.us:'alpha-vantage',kr:['data-go-kr','manual'].includes(m.kr)?m.kr:'data-go-kr',auto:m.auto!==false,cur:'KRW',fxAuto:m.fxAuto!==false,showSrc:m.showSrc!==false,lastOk:+m.lastOk||0,lastRead:+m.lastRead||0,lastRun:run,failed:Array.isArray(m.failed)?m.failed.map(String).slice(0,100):[]}}
/* 예전 기록에는 가격 기준일이 없어 입력 시각만 있다 → 그 시각의 '마지막 거래일'로 본다 (토요일에 넣은 값은 금요일 종가) */
function legacyPriceDate(h,mk,kr){const t=+h.mktAt||+h.priceAt;if(!t)return'';try{const r=regionOf(kr?(kr[2]==='KQ'?'KOSDAQ':'KRX'):mk);return r?lastTradingDate(r,t):new Date(t).toISOString().slice(0,10)}catch(e){return new Date(t).toISOString().slice(0,10)}}
const ATYPE={checking:'입출금',salary:'급여',deposit:'예금',installment:'적금',invlink:'투자 연결',cash:'현금',other:'기타'};
const ITYPE={general:'일반',isa:'ISA',pension:'연금',overseas:'해외주식',other:'기타'};

let hideAmt=lsGet('ss-hide')==='1';
const mv=v=>v===null||v===undefined?'—':hideAmt?'••••••원':won(v);
const mvs=v=>hideAmt?'••••••':`${v>0?'+':v<0?'−':''}${won(Math.abs(v))}`;
/* ---------- 계좌 목록 ---------- */
const bankAccts=()=>[...S.pays.filter(p=>p.kind==='bank'&&!p.off&&!isSavProductPay(p)).map(p=>({id:p.id,name:p.name,pay:true})),...S.extraAccts.filter(a=>!a.off).map(a=>({id:a.id,name:a.name,pay:false}))];
const infoOf=id=>S.acctInfo[id]||{base:null,asOf:'',type:'checking',inTotal:true,inCash:true,last4:'',inst:'',memo:'',recAt:0,cur:'KRW'};
const invOfSav=sid=>S.invAccts.find(a=>a.linkSav===sid&&!a.off)||null;
const acctName=id=>{if(!id)return'연결 계좌 없음';if(id.startsWith('inv:')){const a=S.invAccts.find(x=>x.id===id.slice(4));return a?a.name+' (투자 현금)':'삭제된 투자 계좌'}const b=bankAccts().find(x=>x.id===id);if(b)return b.name;const s=S.cats.sav.find(x=>x.id===id);return s?s.name:payOf(id).name};
/* 거래가 영향을 주는 출금(또는 입금) 계좌. null = 연결 없음(자산 계산 미반영), 'credit' = 신용카드(결제일에 카드대금으로 반영) */
function acctOfEntry(e){if(e.acct)return e.acct;const p=S.pays.find(x=>x.id===e.pay)||((S.payAlias||{})[e.pay]&&S.pays.find(x=>x.id===S.payAlias[e.pay]));if(!p)return null;
  if(p.kind==='bank')return isSavProductPay(p)?null:p.id;
  if(p.kind==='card'){if(p.ctype==='check')return p.acct||null;if(p.ctype==='credit')return isExp(e)?(billedBy(e)?'credit':null):p.acct||null;return p.acct||null}
  return p.link||null}
/* ---------- 계좌 잔액: 기준 잔액 + 기준일 '이후' 거래만 (기준일 이전 거래는 다시 더하지 않는다) ---------- */
function acctMoves(id){const I=infoOf(id),after=e=>!I.asOf||e.date>I.asOf,M=[];
  for(const e of rawAll()){if(e.void)continue;const d=e.date;
    if(e.type==='xfer'){if(e.pay===id&&after(e))M.push({e,d,v:-e.amount,k:'xfer'});if(e.to===id&&after(e))M.push({e,d,v:e.amount,k:'xfer'});continue}
    if(e.type==='ccp'){const src=e.pay||payOf(e.card).acct;if(src===id&&after(e)&&e.st!=='failed')M.push({e,d,v:-e.amount,k:'card'});continue}
    const a=acctOfEntry(e);if(a!==id||!after(e))continue;
    if(e.type==='in')M.push({e,d,v:e.amount,k:'in'});else if(e.type==='sav')M.push({e,d,v:-e.amount,k:'sav'});else if(isExp(e))M.push({e,d,v:-e.amount,k:'spend'})}
  /* 결제일이 지난 카드대금 중 출금 기록이 없는 회차(예상액 자동 반영) */
  for(const x of schedItems())if(x.status==='paid'&&x.auto&&(x.acct||payOf(x.card).acct)===id&&(!I.asOf||x.due>I.asOf))M.push({d:x.due,v:-(x.amt+x.fee),k:'card',auto:true,x});
  return M}
function acctBal(id){const I=infoOf(id);if(I.base===null)return null;return I.base+acctMoves(id).reduce((t,m)=>t+m.v,0)}
/* ---------- 투자 ---------- */
const fxRate=(cur,h)=>{if(cur==='KRW')return 1;if(S.invOpt.fxMode==='purchase'&&h&&h.fxBuy)return h.fxBuy;const r=S.fx[cur+'KRW'];return r&&r.rate>0?r.rate:null};
function holdVal(h){const fx=fxRate(h.cur,h),loc=h.price!==null?h.price*h.qty:null,krw=loc!==null&&fx?loc*fx:null,cost=h.cost!==null?h.cost:h.avg!==null?h.avg*h.qty:null,costK=cost!==null&&fx?(h.cur==='KRW'?cost:cost*(h.fxBuy||fx)):null;
  const pl=krw!==null&&costK!==null?krw-costK:null,day=h.price!==null&&h.prev!==null&&fx?(h.price-h.prev)*h.qty*fx:null,fq=h.cur!=='KRW'&&S.invOpt.fxMode!=='purchase'?S.fx[h.cur+'KRW']:null,fxEff=fq&&fq.prev>0&&loc!==null?loc*(fq.rate-fq.prev):0;
  return{h,fx,fxEff,loc,krw,cost,costK,pl,plPct:pl!==null&&costK?pl/costK*100:null,day,dayPct:h.price!==null&&h.prev?(h.price/h.prev-1)*100:null,need:h.price===null?'price':!fx?'fx':''}}
/* 투자 계좌 평가액 = 계좌 현금 + 보유 종목 평가액 + 미분류 자산. 초기 총평가액(init.total)은 검증 기준일 뿐 합산하지 않는다. */
function invVal(a){const H=S.holdings.filter(h=>h.acct===a.id&&h.qty>0&&!h.watch).map(holdVal),HT=H.filter(x=>x.h.inTotal),hv=HT.reduce((t,x)=>t+(x.krw||0),0),sv=a.linkSav?S.cats.sav.find(s=>s.id===a.linkSav):null;
  let cashIn=0;if(sv)cashIn=sum(savE(sv.id).filter(e=>!a.init.date||e.date>a.init.date));
  const xin=rawAll().filter(e=>e.type==='xfer'&&!e.void&&(!a.init.date||e.date>a.init.date)),cash=a.cash+cashIn+xin.filter(e=>e.to==='inv:'+a.id).reduce((t,e)=>t+e.amount,0)-xin.filter(e=>e.pay==='inv:'+a.id).reduce((t,e)=>t+e.amount,0);
  const value=cash+hv+a.unk,cost=HT.length&&HT.every(x=>x.costK!==null)?HT.reduce((t,x)=>t+x.costK,0):HT.length?null:0,costPart=HT.filter(x=>x.costK!==null).reduce((t,x)=>t+x.costK,0),pl=HT.filter(x=>x.pl!==null).reduce((t,x)=>t+x.pl,0),plBase=HT.filter(x=>x.pl!==null).reduce((t,x)=>t+x.costK,0);
  const diff=a.init.total!==null&&!a.init.resolved&&(H.length||a.cash)?a.init.total-(a.cash+hv+a.unk):0;
  const last=Math.max(0,...H.map(x=>x.h.fetchedAt||x.h.priceAt||0));
  /* 아직 초기 평가액·종목이 없으면 연결된 저축 상품의 원금(입금 합계)을 '평가 전 원금'으로 보여준다 */
  const pre=!H.length&&a.init.total===null&&!a.cash&&!a.unk&&sv?accStat(sv,CURK).bal:0;
  return{a,H,hv,cash,value:value+pre,pre,cost,costPart,pl,hasPl:HT.some(x=>x.pl!==null),plPct:plBase?pl/plBase*100:null,day:HT.reduce((t,x)=>t+(x.day||0)+(x.fxEff||0),0),diff:Math.abs(diff)>=1?diff:0,last,need:H.filter(x=>x.need).length}}
/* ---------- 전체 모델 ---------- */
const CASHT=['checking','salary','invlink','cash'];
function assetModel(){const B=bankAccts().map(b=>{const I=infoOf(b.id);return{...b,I,bal:acctBal(b.id),grp:I.inTotal?(['deposit','installment'].includes(I.type)?'sav':CASHT.includes(I.type)&&I.inCash?'cash':'other'):'excluded'}});
  const SV=S.cats.sav.filter(s=>s.kind!=='legacy'&&!s.off&&(!s.hidden||savE(s.id).length)).map(s=>{const x=accStat(s,CURK),inv=invOfSav(s.id);return{s,x,inv,grp:inv?'linked':INVK.includes(s.kind)?'inv':'sav'}});
  const IV=S.invAccts.filter(a=>!a.off).map(invVal);
  const D=debtInfo(),other=S.debts.reduce((t,x)=>t+x.amount,0);
  const g={cash:0,sav:0,inv:0,other:0};for(const b of B)if(b.bal!==null&&g[b.grp]!==undefined)g[b.grp]+=b.bal;
  for(const v of SV)if(v.grp==='sav')g.sav+=v.x.bal;else if(v.grp==='inv')g.inv+=v.x.bal;
  for(const v of IV)if(v.a.inTotal)g.inv+=v.value;
  const total=g.cash+g.sav+g.inv+g.other,liab=D.principal+other,net=total-liab;
  const unl=unlinkedEntries(),stale=B.filter(b=>b.I.base!==null&&b.I.asOf&&(Date.now()-new Date(b.I.asOf+'T00:00').getTime())>30*864e5),noBase=B.filter(b=>b.I.base===null);
  const last=Math.max(0,...B.map(b=>b.I.recAt||0),...IV.map(v=>v.last),S.invOpt.lastRefresh||0);
  return{B,SV,IV,D,other,g,total,liab,net,unl,stale,noBase,last}}
/* 연결 계좌가 없는 거래: 계좌 기준일이 하나라도 있으면 가장 이른 기준일 이후의 거래만 본다 */
function unlinkedEntries(){const ds=bankAccts().map(b=>infoOf(b.id).asOf).filter(Boolean).sort();if(!ds.length)return[];const from=ds[0];
  return all().filter(e=>e.date>from&&(e.type==='in'||e.type==='sav'||isExp(e))&&!acctOfEntry(e))}
/* ---------- 스냅샷 (하루 1개, 오늘 값은 덮어씀) ---------- */
let snapT=0;
/* AssetSnapshot {d snapshotDate,total,liab,net,cash,sav,inv,other,invPL,n holdingCount,quoteAt} · InvestmentSnapshot {acct,d,total,cash,sec,cost,pl,n}
   하루 1개만 저장하고 같은 날에는 최신 값으로 덮어쓴다. 과거 날짜는 건드리지 않는다. userId는 저장 위치(data/users/<id>/…)가 정한다. */
function snapOf(M){const I=invSummary(M),C=I.C;return{d:TODAY,priceDate:I.priceDate||'',autoN:C.ok,manualN:C.manual,needN:C.need,total:Math.round(M.total),liab:Math.round(M.liab),net:Math.round(M.net),cash:Math.round(M.g.cash),sav:Math.round(M.g.sav),inv:Math.round(M.g.inv),other:Math.round(M.g.other),invPL:I.pl===null?null:Math.round(I.pl),n:I.C.unique,quoteAt:I.quoteAt||0}}
function invSnapsOf(M){return M.IV.map(v=>({acct:v.a.id,d:TODAY,total:Math.round(v.value),cash:Math.round(v.cash),sec:Math.round(v.hv),cost:v.cost===null?null:Math.round(v.cost),pl:v.hasPl?Math.round(v.pl):null,n:v.H.length}))}
/* 같은 날짜는 최신 값으로 덮어쓰고(upsert), 지난 날짜는 그대로 둔다 */
const upsertSnap=(L,s)=>[...L.filter(x=>x.d!==s.d),s].sort((a,b)=>a.d.localeCompare(b.d)).slice(-500);
function takeSnap(M){if(demo||!loaded||mode==='loading')return;const s=snapOf(M),cur=S.snaps.find(x=>x.d===TODAY);
  if(cur&&['total','liab','net','inv','n','priceDate','autoN','manualN','needN'].every(k=>cur[k]===s[k]))return;if(Date.now()-snapT<6e4&&cur)return;snapT=Date.now();S={...S,snaps:upsertSnap(S.snaps,s),invSnaps:[...S.invSnaps.filter(x=>x.d!==TODAY),...invSnapsOf(M)].slice(-1500)};saveS().catch(()=>{})}
/* ---------- 변화 원인 (기간: from 초과 ~ to 이하) ---------- */
function causes(from,to,M,isDay){const r={income:0,spend:0,card:0,internal:0,div:0,adj:0,val:0,fx:0,n:0},inR=d=>d>from&&d<=to;
  for(const b of M.B){if(b.I.base===null)continue;for(const m of acctMoves(b.id)){if(!inR(m.d))continue;if(m.k==='in')r.income+=m.v;else if(m.k==='spend')r.spend+=m.v;else if(m.k==='card')r.card+=m.v;else r.internal+=Math.abs(m.v)}}
  for(const t of S.trades)if(inR(t.date)){if(t.type==='dividend')r.div+=t.amount||0;else if(t.type==='buy'||t.type==='sell')r.internal+=t.qty*t.price}
  for(const a of S.adjLog)if(inR(a.date))r.adj+=a.diff;
  if(isDay){const I=invSummary(M);r.val=I.dayPrice;r.fx=I.fxEff}else{for(const p of S.priceLog){const d=ymd(new Date(p.finishedAt||p.at||0));if(inR(d))r.val+=p.chg||0}}return r}

/* ---------- 마이그레이션: 기존 잔액 입력(assetBal)·추가 계좌(extraAssets)·자산 기록(assetHist) → 새 구조 ---------- */
let mig7ing=false;
async function maybeMigrate7(){if(mig7ing||demo||!loaded||!sReady||!eReady||!mReady||!S.mig6||S.mig7)return;mig7ing=true;
  try{const backup={at:Date.now(),assetBal:S.assetBal,extraAssets:S.extraAssets,assetHist:S.assetHist},info={...S.acctInfo},xa=[...S.extraAccts],inv=[...S.invAccts];
    for(const p of S.pays.filter(p=>p.kind==='bank'&&!isSavProductPay(p))){const b=S.assetBal[p.id];if(!info[p.id])info[p.id]={base:b?b.v:null,asOf:b?ymd(new Date(b.at)):'',type:'checking',inTotal:true,inCash:true,last4:'',inst:'',memo:'',recAt:b?b.at:0}}
    for(const a of S.extraAssets){const b=S.assetBal[a.id];if(a.group==='bank'){xa.push({id:a.id,name:a.name,off:false});info[a.id]={base:b?b.v:null,asOf:b?ymd(new Date(b.at)):'',type:a.kind==='deposit'?'deposit':'checking',inTotal:true,inCash:a.kind!=='deposit',last4:'',inst:'',memo:'',recAt:b?b.at:0}}
      else inv.push({id:a.id,name:a.name,broker:'',type:a.kind==='isa'?'isa':'general',cur:'KRW',cash:0,unk:0,init:{total:b?b.v:null,date:b?ymd(new Date(b.at)):'',resolved:false},linkSav:'',inTotal:true,off:false})}
    for(const s of S.cats.sav.filter(s=>INVK.includes(s.kind)&&!s.off))if(!inv.some(a=>a.linkSav===s.id)){const b=S.assetBal[s.id];inv.push({id:'i'+s.id,name:s.name,broker:'',type:s.kind==='isa'?'isa':'general',cur:'KRW',cash:0,unk:b?b.v:0,init:{total:b?b.v:null,date:b?ymd(new Date(b.at)):'',resolved:!!b},linkSav:s.id,inTotal:true,off:false})}
    const snaps=[...S.snaps];for(const h of S.assetHist){const d=ymd(new Date(h.at));const i=snaps.findIndex(x=>x.d===d);const s={d,total:h.total,liab:0,net:h.total,cash:0,sav:0,inv:0,other:0,legacy:true};if(i<0)snaps.push(s);else snaps[i]=s}
    const ui={...S.ui};if(ui.name==='Summer Sum')ui.name=BRAND.name;
    S={...S,acctInfo:info,extraAccts:xa,invAccts:inv,snaps:snaps.sort((a,b)=>a.d.localeCompare(b.d)),assetBackup:backup,ui,mig7:true};await saveS();render()}catch(e){console.error(e)}finally{mig7ing=false}}

/* ---------- 테스트 (가상 데이터, 저장 안 함) ---------- */
function assetTests(){const R=[],T=(n,c)=>R.push({name:n,ok:!!c}),keep={S,E,D,demo,MO};
  try{demo=false;MO={};const pays=[normPay({id:'bk',name:'테스트 은행',kind:'bank'}),normPay({id:'bk2',name:'테스트 은행2',kind:'bank'}),normPay({id:'chk',name:'체크카드',kind:'card',ctype:'check',acct:'bk'}),normPay({id:'cr',name:'신용카드',kind:'card',ctype:'credit',billDay:13,acct:'bk'})];
    S={...keep.S,pays,payAlias:{},cats:{...keep.S.cats,sav:[normAcc({id:'sv',name:'테스트 적금',kind:'installment'}),normAcc({id:'isa',name:'테스트 ISA',kind:'isa'})]},acctInfo:{bk:{base:2000000,asOf:'2026-12-01',type:'checking',inTotal:true,inCash:true},bk2:{base:500000,asOf:'2026-12-01',type:'checking',inTotal:true,inCash:true}},extraAccts:[],invAccts:[],holdings:[],trades:[],adjLog:[],debts:[],snaps:[],fx:{USDKRW:{rate:1400,at:1}},invOpt:{provider:'manual',fxMode:'current',maxShare:null,lastRefresh:0,lastManual:0,interval:'12h'},invSnaps:[],quotes:{},priceLog:[]};
    const ent=(o)=>normE({ex:false,feel:'',tags:[],at:1,place:'',cat:'v1',...o});
    E=[ent({id:'old',date:'2026-11-20',type:'in',cat:'i1',pay:'bk',amount:999999})];
    const b0=acctBal('bk');T('기준일 이전 거래는 현재 잔액에 다시 더하지 않음',b0===2000000);
    E.push(ent({id:'in1',date:'2026-12-02',type:'in',cat:'i1',pay:'bk',amount:3000000}));T('수입이 연결 계좌 잔액을 정확히 증가시킴',acctBal('bk')===5000000);
    E.push(ent({id:'ck',date:'2026-12-03',type:'var',pay:'chk',amount:20000}));T('체크카드 지출이 계좌 잔액을 감소시킴',acctBal('bk')===4980000);
    E.push(ent({id:'cr1',date:'2026-12-03',type:'var',pay:'cr',amount:300000,inst:{m:3,first:'2027-01-13',bill:13,acct:'bk'}}));T('신용카드 구매 시 계좌 잔액은 즉시 감소하지 않음',acctBal('bk')===4980000);
    const spendBefore=st(all()).exp;E.push(ent({id:'cp',date:'2027-01-13',type:'ccp',pay:'bk',card:'cr',bill:'2027-01',amount:100000,cat:''}));
    T('카드대금 결제 시에만 연결 계좌 잔액이 감소함',acctBal('bk')===4880000);T('신용카드 구매와 카드대금이 지출로 이중 집계되지 않음',st(all()).exp===spendBefore&&spendBefore===320000);
    let tot0=assetModel().total;E.push(ent({id:'x1',date:'2026-12-04',type:'xfer',pay:'bk',to:'bk2',amount:100000,cat:''}));T('계좌 간 이체가 총자산을 변경하지 않음',assetModel().total===tot0&&acctBal('bk2')===600000);
    tot0=assetModel().total;const sp0=st(all()).exp;E.push(ent({id:'s1',date:'2026-12-05',type:'sav',cat:'sv',pay:'bk',amount:500000}));T('저축 이체가 지출로 집계되지 않고 총자산도 변경하지 않음',st(all()).exp===sp0&&assetModel().total===tot0);
    S={...S,invAccts:[{id:'ia',name:'증권',broker:'',type:'general',cur:'KRW',cash:0,unk:0,init:{total:null,date:'2026-12-01',resolved:false},linkSav:'',inTotal:true,off:false}]};
    tot0=assetModel().total;E.push(ent({id:'x2',date:'2026-12-05',type:'xfer',pay:'bk',to:'inv:ia',amount:1000000,cat:''}));T('투자금 이체가 지출로 집계되지 않고 총자산도 그대로',st(all()).exp===sp0&&assetModel().total===tot0&&invVal(S.invAccts[0]).cash===1000000);
    tot0=assetModel().total;S=applyTrade(S,{type:'buy',acct:'ia',hid:null,sym:'005930',market:'KRX',name:'삼성전자',cur:'KRW',qty:10,price:70000,fee:0,tax:0,date:'2026-12-05'});
    T('주식 매수 후 현금과 투자 자산이 중복 합산되지 않음',assetModel().total===tot0&&invVal(S.invAccts[0]).cash===300000&&invVal(S.invAccts[0]).hv===700000);
    const h=S.holdings[0];T('종가 × 수량 = 평가액',holdVal({...h,price:71000}).krw===710000);
    T('해외주식은 환율로 원화 환산 (10주 × $200 × 1,400원)',holdVal({...h,cur:'USD',price:200,qty:10,fxBuy:null}).krw===2800000);
    S={...S,invAccts:[{...S.invAccts[0],init:{total:2000000,date:'2026-12-01',resolved:false}}]};const iv=invVal(S.invAccts[0]);T('초기 투자 총액과 종목 평가액이 중복 합산되지 않음',iv.value===iv.cash+iv.hv&&iv.value<2000000+iv.hv);
    const DI=debtInfo(),M=assetModel();T('남은 할부 원금이 순자산에서 한 번만 차감됨',M.liab===DI.principal&&M.net===M.total-DI.principal&&DI.principal===200000);
    T('같은 저축 상품이 저축과 내 자산에서 중복 합산되지 않음',M.SV.filter(v=>v.s.id==='sv').length===1&&M.g.sav===500000);
    T('ISA처럼 투자 계좌와 연결된 저축 상품은 한 번만 (투자 쪽에서) 계산',(S={...S,invAccts:[...S.invAccts,{id:'ib',name:'ISA',broker:'',type:'isa',cur:'KRW',cash:0,unk:0,init:{total:null,date:'',resolved:false},linkSav:'isa',inTotal:true,off:false}]},assetModel().SV.find(v=>v.s.id==='isa').grp==='linked'));
    T('잔액 조정은 수입·지출 통계에 들어가지 않음',(()=>{const e0=st(all());S=reconcile(S,'bk',5000000,'2026-12-06');const e1=st(all());return e0.exp===e1.exp&&e0.in===e1.in&&S.adjLog.length===1})());
    /* ---- 최근 종가 기반 자산 현황 (비동기 종가 갱신 테스트는 closeTests) ---- */
    const HB=(o)=>({id:'h'+uid8(),acct:'ia',market:'KRX',sym:'005930',provSym:'',priceMode:'manual',priceDate:'2026-12-04',closeId:'',pend:'',pendSkip:'',pmemo:'',name:'삼성전자',qty:10,avg:60000,cost:600000,cur:'KRW',price:70000,prev:69000,priceAt:Date.now(),mktAt:0,fetchedAt:0,delayMin:null,src:'직접 입력',status:'manual',fxBuy:null,inTotal:true,order:0,watch:false,...o});
    S={...S,invAccts:[...S.invAccts.filter(a=>a.id!=='ib'),{id:'ib2',name:'두번째 계좌',broker:'',type:'general',cur:'KRW',cash:0,unk:0,init:{total:null,date:'',resolved:false},linkSav:'',inTotal:true,off:false}],
      holdings:[HB({id:'hA'}),HB({id:'hB',acct:'ib2',qty:5}),HB({id:'hZ',sym:'000660',name:'SK하이닉스',qty:0}),HB({id:'hW',sym:'035420',name:'NAVER',qty:3,watch:true}),HB({id:'hU',market:'NASDAQ',sym:'AAPL',name:'Apple',cur:'USD',qty:2,avg:200,cost:400,price:250,prev:240,fxBuy:1300,acct:'ib2'})]};
    let C=holdingCounts();T('보유 수량이 0인 종목은 보유 종목 수에서 제외',!activeHoldings().some(h=>h.id==='hZ')&&C.items===3);
    T('같은 종목을 여러 계좌에 보유하면 고유 종목은 1개로 계산 (고유 2 · 계좌별 3)',C.unique===2&&C.items===3&&C.dom===1&&C.for===1);
    const tW=assetModel().total;T('관심 종목은 보유 종목 수와 총자산에 포함되지 않음',!activeHoldings().some(h=>h.watch)&&(S={...S,holdings:S.holdings.filter(h=>h.id!=='hW')},assetModel().total===tW));
    T('최근 종가 × 보유 수량 = 종목 평가액 (국내 10주 × 70,000원)',holdVal(S.holdings.find(h=>h.id==='hA')).krw===700000);
    T('해외 종목은 현지 통화 평가액 × 최신 정상 환율 (2주 × $250 × 1,400원)',holdVal(S.holdings.find(h=>h.id==='hU')).krw===700000&&holdVal(S.holdings.find(h=>h.id==='hU')).loc===500);
    {const sun=Date.parse('2026-12-06T03:00:00Z');T('주말에는 금요일 종가가 정상 데이터(최근 종가)로 유지되고 일주일 지난 종가만 오래된 종가',quoteState(HB({priceMode:'auto',status:'close',priceDate:'2026-12-04'}),sun)==='close'&&quoteState(HB({priceMode:'auto',status:'close',market:'NASDAQ',sym:'AAPL',cur:'USD',priceDate:'2026-12-04'}),sun)==='close'&&quoteState(HB({priceMode:'auto',status:'close',priceDate:'2026-11-26'}),sun)==='stale'&&marketStatus('KR',sun).s==='holiday')}
    {const sp0=st(all()),inc0=sp0.in;S=applyTrade(S,{type:'sell',acct:'ia',hid:'hA',sym:'005930',market:'KRX',name:'삼성전자',cur:'KRW',qty:2,price:70000,fee:0,tax:0,date:'2026-12-05'});const sp1=st(all());T('주식 매수·매도가 생활 지출·수입으로 계산되지 않음',sp1.exp===sp0.exp&&sp1.in===inc0)}
    {const M3=assetModel(),c=causes(ymdShift(TODAY,-1),TODAY,M3,true),I3=invSummary(M3);T('종가 변동에 따른 증감과 실제 입출금 증감이 따로 계산됨',Math.round(c.val)===Math.round(I3.dayPrice)&&c.val!==0&&c.income===causes(ymdShift(TODAY,-1),TODAY,{...M3,IV:[]},false).income)}
    T('다른 사용자의 데이터는 저장 위치가 분리됨 (사용자 정보 없으면 저장하지 않음)',userPath('u_a')!==userPath('u_b')&&userPath('u_a').includes('u_a')&&(()=>{try{userPath('');return false}catch(e){return true}})());
    {const src=[runCloseJob,linkCloses,upsertCloses,mkClose,normMkt,mktCell,openCloseSetup,mkMock().getDailyClose].map(String).join('')+JSON.stringify(PRV)+JSON.stringify(S.mkt);T('종가 공급자 코드와 설정에 API 키·외부 주소가 없음',!/https?:\/\//.test(src)&&!/(api[_-]?key|apikey|token|secret|service_role)\s*[:=]/i.test(src)&&!Object.keys(S.mkt).some(k=>/key|secret|token/i.test(k)))}
    T('삭제된 알림 기능의 데이터·화면·권한 요청이 없음',!('priceAlerts' in S)&&!('alertEvents' in S)&&!document.querySelector('[data-palert],[data-alertset]')&&typeof window.__ssAlert==='undefined');
  }catch(err){T('테스트 실행 오류: '+err,false)}finally{S=keep.S;E=keep.E;D=keep.D;demo=keep.demo;MO=keep.MO}return R}
/* ---------- 상태 변경 함수 (순수: 새 S를 돌려준다) ---------- */
function reconcile(S_,id,actual,date){const keepS=S;S=S_;const calc=acctBal(id);S=keepS;const I={...(S_.acctInfo[id]||infoOf(id))},adj=calc===null?null:{id:'adj'+uid8(),acct:id,date,prev:calc,actual,diff:actual-calc,at:Date.now(),reason:'실제 잔액 입력'};
  return{...S_,acctInfo:{...S_.acctInfo,[id]:{...I,base:actual,asOf:date,recAt:Date.now()}},adjLog:adj&&adj.diff?[...S_.adjLog,adj]:S_.adjLog}}
function applyTrade(S_,t){const id='t'+uid8();let H=[...S_.holdings],A=S_.invAccts.map(a=>({...a}));const a=A.find(x=>x.id===t.acct);if(!a)throw new Error('투자 계좌 없음');
  let h=t.hid?H.find(x=>x.id===t.hid):H.find(x=>x.acct===t.acct&&x.sym===t.sym);const gross=t.qty*t.price,fee=t.fee||0,tax=t.tax||0,fx=t.cur==='KRW'?1:(t.fx||fxRate(t.cur)||0);
  if(t.type==='buy'){if(!h){h={id:'h'+uid8(),acct:t.acct,market:t.market,sym:t.sym,name:t.name,qty:0,avg:null,cost:0,cur:t.cur,price:t.price,prev:null,priceAt:Date.now(),src:'manual',status:'manual',fxBuy:t.cur==='KRW'?null:fx,inTotal:true,order:H.length};H.push(h)}
    const nc=(h.cost??(h.avg!==null?h.avg*h.qty:0))+gross+fee,nq=h.qty+t.qty;H=H.map(x=>x.id===h.id?{...x,qty:nq,cost:nc,avg:nq?nc/nq:null}:x);a.cash-=(gross+fee+tax)*fx}
  else if(t.type==='sell'){if(!h||h.qty<t.qty)throw new Error('보유 수량보다 많이 팔 수 없어요');const ac=h.cost!==null&&h.qty?h.cost/h.qty:h.avg,real=ac!==null?gross-fee-tax-ac*t.qty:null;H=H.map(x=>x.id===h.id?{...x,qty:x.qty-t.qty,cost:ac!==null?x.cost!==null?x.cost-ac*t.qty:null:null}:x);a.cash+=(gross-fee-tax)*fx;t={...t,realized:real}}
  else if(t.type==='dividend'){a.cash+=((t.amount||0)-tax)*fx}
  return{...S_,holdings:H,invAccts:A,trades:[...S_.trades,{...t,id,amount:t.amount??gross,at:Date.now(),hid:h?h.id:null}]}}
