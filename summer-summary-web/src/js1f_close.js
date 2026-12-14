
/* ================= 최근 거래일 종가 (DailyMarketClose) =================
   이 앱은 실시간 시세를 다루지 않는다. 모든 종목은 '최근 거래일 종가'로 평가한다.
   - 가격 기준일(priceDate, 종가가 나온 거래일)과 동기화 시각(fetchedAt, 앱이 데이터를 가져온 시각)을 따로 둔다.
   - 종가는 평일 하루 1회 외부 예약 작업(GitHub Actions → Supabase)이 모은다. 이 페이지는 외부 주소를 부를 수 없어서
     페이지를 열 때 시세 API를 호출하지 않는다. 연결 전에는 직접 입력 · CSV 가져오기로 종가를 넣는다.
   - 조회 실패·한도 초과일 때는 마지막 정상 종가를 그대로 둔다. 가격·평가액을 0원으로 바꾸지 않는다. */
/* ---------- 장 운영 시간 · 휴장일 ----------
   주말·휴장일에는 마지막 거래일 종가가 정상 데이터다. 내장 휴장일표는 2026-12 ~ 2027년치 기본값이고,
   공급자가 돌려준 tradingDate가 있으면 그 날짜를 그대로 쓴다(오늘과 다르다는 이유만으로 실패 처리하지 않음). */
const HOLI={KR:['2026-12-25','2026-12-31','2027-01-01','2027-02-08','2027-02-09','2027-03-01','2027-05-05','2027-05-13','2027-08-16','2027-09-14','2027-09-15','2027-09-16','2027-10-04','2027-10-11','2027-12-27','2027-12-31'],
  US:['2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24']};
function nyOff(t){const y=new Date(t).getUTCFullYear(),nth=(m,k)=>{const d=new Date(Date.UTC(y,m,1)),add=(7-d.getUTCDay())%7;return Date.UTC(y,m,1+add+7*(k-1))};return t>=nth(2,2)+7*36e5&&t<nth(10,1)+6*36e5?-4:-5}
const MKT={KR:{off:()=>9,open:540,close:930,name:'국내'},US:{off:nyOff,open:570,close:960,name:'미국'}};
const regionOf=m=>m==='KRX'||m==='KOSDAQ'?'KR':m==='NYSE'||m==='NASDAQ'?'US':null;
function ymdShift(d,n){return new Date(Date.parse(d+'T00:00Z')+n*864e5).toISOString().slice(0,10)}
function mLocal(r,t){const x=new Date(t+MKT[r].off(t)*36e5);return{d:x.toISOString().slice(0,10),min:x.getUTCHours()*60+x.getUTCMinutes(),dow:x.getUTCDay()}}
const tradingDay=(r,d)=>{const w=new Date(d+'T00:00Z').getUTCDay();return w>0&&w<6&&!HOLI[r].includes(d)};
function marketStatus(r,t){t=t||Date.now();if(!MKT[r])return{s:'unknown',label:'장 정보 없음'};const L=mLocal(r,t),M=MKT[r];
  if(!tradingDay(r,L.d))return{s:'holiday',label:L.dow===0||L.dow===6?'주말 휴장':'휴장일'};if(L.min<M.open)return{s:'pre',label:'개장 전'};if(L.min<M.close)return{s:'open',label:'장중'};return{s:'closed',label:'장 마감'}}
/* 가장 최근에 끝난 정규장의 마감 시각 */
function lastClose(r,t){t=t||Date.now();const M=MKT[r],L=mLocal(r,t);let d=L.d;if(!(tradingDay(r,d)&&L.min>=M.close)){let i=0;do{d=ymdShift(d,-1)}while(!tradingDay(r,d)&&++i<20)}
  const u=Date.parse(d+'T00:00Z')+M.close*6e4;return u-M.off(u)*36e5}
/* 이미 끝난 가장 최근 정규장의 거래일 (YYYY-MM-DD, 해당 시장 현지 날짜) */
function lastTradingDate(r,t){t=t||Date.now();const M=MKT[r],L=mLocal(r,t);let d=L.d;if(!(tradingDay(r,d)&&L.min>=M.close)){let i=0;do{d=ymdShift(d,-1)}while(!tradingDay(r,d)&&++i<20)}return d}
/* a 다음 날부터 b까지(포함) 거래일 수 */
function tdBetween(r,a,b){if(!a||!b||a>=b)return 0;let n=0,d=a,i=0;while(d<b&&i++<400){d=ymdShift(d,1);if(tradingDay(r,d))n++}return n}
/* 공급자별 데이터 지연을 고려한 허용 거래일 수: 미국은 장 마감 다음 날 아침 실행(1), 공공데이터포털은 기준일 다음 영업일 오후 1시 이후 공개(2) */
const LAG={US:1,KR:2};

/* ---------- 공급자 ---------- */
const PRV={
  'alpha-vantage':{name:'Alpha Vantage',full:'Alpha Vantage · 무료 키 · 일별 종가',markets:['NYSE','NASDAQ'],perDay:25,perMin:5,note:'무료 키는 하루 25회. 종목당 1회 조회. 개인·비상업용.'},
  'data-go-kr':{name:'공공데이터포털 (금융위원회)',full:'금융위원회 주식시세정보 · 증권상품시세정보',markets:['KRX','KOSDAQ'],perDay:10000,perMin:null,note:'기준일 다음 영업일 오후 1시 이후 공개. 출처 표시 · 상업적 이용 금지 · 변경 금지(공공누리 제4유형).'},
  frankfurter:{name:'Frankfurter (ECB 기준 환율)',full:'Frankfurter · 유럽중앙은행 기준 환율',markets:[],perDay:null,perMin:null,note:'키 없이 무료. 영업일 하루 1회 기준 환율.'},
  manual:{name:'직접 입력',full:'직접 입력',markets:[],perDay:null,perMin:null,note:'외부 호출 없음.'},
  csv:{name:'CSV 가져오기',full:'CSV·시트에서 붙여넣은 종가',markets:[],perDay:null,perMin:null,note:'직접 가져온 값.'},
  mock:{name:'예시 종가 (실제 가격 아님)',full:'예시 데이터 전용',markets:[],perDay:25,perMin:null,note:'예시 데이터 화면에서만 써요.'}};
const prvName=id=>(PRV[id]||{}).name||id||'—';
/* 시장별 공급자: 미국 → Alpha Vantage, 한국 → 공공데이터포털, 기타·직접 추가 종목 → 직접 입력 */
function provFor(market){const m=S.mkt;if(m.mode==='manual')return'manual';const r=regionOf(market);if(r==='US')return m.us;if(r==='KR')return m.kr;return'manual'}
/* 외부 예약 작업이 연결되어 있는가: 이 아티팩트는 외부 주소를 부를 수 없어서 항상 false. 앱을 외부 호스팅으로 옮기고 어댑터를 붙이면 true가 된다 */
const backendLinked=()=>typeof window!=='undefined'&&!!window.SS_CLOSE_ADAPTER;

/* ---------- 종가 저장 (upsert · 고유 키: symbol + market + tradingDate + provider) ---------- */
const closeKey=c=>`${c.market}:${c.symbol}:${c.tradingDate}:${c.provider}`;
const qkey=h=>`${h.market}:${h.sym}`;
function mkClose(o){const now_=o.fetchedAt||Date.now(),pc=o.previousClose??null;return{id:'c'+hash(`${o.market}:${o.symbol}:${o.tradingDate}:${o.provider}`).toString(36),symbol:o.symbol,providerSymbol:o.providerSymbol||o.symbol,market:o.market,tradingDate:o.tradingDate,closePrice:+o.closePrice,adjustedClose:o.adjustedClose??null,currency:o.currency||(regionOf(o.market)==='KR'?'KRW':'USD'),previousClose:pc,changeAmount:pc?+(o.closePrice-pc).toFixed(4):null,changePercent:pc?+((o.closePrice/pc-1)*100).toFixed(4):null,provider:o.provider,fetchedAt:now_,status:'ok',isManual:!!o.isManual,createdAt:now_,updatedAt:now_}}
function upsertCloses(S_,list){const map=new Map(S_.closes.map(c=>[closeKey(c),c]));let added=0,updated=0;
  for(const c of list){if(!(c&&c.closePrice>0&&c.tradingDate))continue;const k=closeKey(c),o=map.get(k);if(o){map.set(k,{...o,...c,id:o.id,createdAt:o.createdAt,updatedAt:Date.now()});updated++}else{map.set(k,c);added++}}
  /* 종목마다 최근 15개 거래일만 보관 */
  const by={};for(const c of map.values())(by[`${c.market}:${c.symbol}`]=by[`${c.market}:${c.symbol}`]||[]).push(c);
  const out=Object.values(by).flatMap(L=>L.sort((a,b)=>b.tradingDate.localeCompare(a.tradingDate)||b.updatedAt-a.updatedAt).slice(0,15));
  return{S:{...S_,closes:out},added,updated}}
/* 최신 거래일 종가: 같은 종목 중 tradingDate가 가장 늦은 것 (같은 날이면 자동 공급자 값을 우선) */
function latestClose(S_,market,sym){let best=null;for(const c of S_.closes){if(c.market!==market||c.symbol!==sym||c.status!=='ok')continue;if(!best||c.tradingDate>best.tradingDate||(c.tradingDate===best.tradingDate&&best.isManual&&!c.isManual))best=c}return best}
/* 저장된 최신 종가를 보유 종목에 연결한다. 같은 종목을 여러 계좌에서 가져도 같은 종가 하나를 참조한다.
   자동 모드 종목은 더 새로운 종가로 바뀌고, 직접 입력 종목은 덮어쓰지 않고 '자동 종가 도착'으로 선택지를 남긴다. */
function linkCloses(S_){return{...S_,holdings:S_.holdings.map(h=>{const c=latestClose(S_,h.market,h.sym);if(!c)return h;
  if(h.priceMode==='auto'){if(h.price!==null&&h.priceDate&&c.tradingDate<h.priceDate)return h;if(h.closeId===c.id&&h.price===c.closePrice&&h.status==='close')return h;
    return{...h,price:c.closePrice,prev:c.previousClose??(h.priceDate&&h.priceDate<c.tradingDate?h.price:h.prev),priceDate:c.tradingDate,closeId:c.id,src:c.provider,fetchedAt:c.fetchedAt,priceAt:c.fetchedAt,status:'close',pend:''}}
  if(!c.isManual&&(!h.priceDate||c.tradingDate>h.priceDate)&&h.pend!==c.id&&h.pendSkip!==c.id)return{...h,pend:c.id};return h})}}

/* ---------- 종가 상태 ----------
   close 최근 종가 · manual 직접 입력 · failed 이번 갱신 실패 · limit 공급자 한도 초과 · stale 오래된 종가
   need 가격 입력 필요 · fx 환율 확인 필요 · loading 종가 확인 중 (휴장일 · 갱신 완료 · 일부 갱신 실패는 시장·실행 단위로 표시) */
const QST={close:['최근 종가','st-done'],manual:['직접 입력','st-none'],failed:['이번 갱신 실패','st-short'],limit:['공급자 한도 초과','st-short'],stale:['오래된 종가','st-short'],need:['가격 입력 필요','st-short'],fx:['환율 확인 필요','st-short'],loading:['종가 확인 중','st-prog']};
const NEEDQ=['failed','limit','stale','fx','need'];
const isDom=h=>h.market==='KRX'||h.market==='KOSDAQ';
function quoteState(h,t){t=t||Date.now();if(h.status==='loading')return'loading';if(h.price===null||h.price===undefined)return'need';if(h.cur!=='KRW'&&!fxRate(h.cur,h))return'fx';
  if(h.status==='limit')return'limit';if(h.status==='failed')return'failed';if(h.priceMode!=='auto')return'manual';
  const r=regionOf(h.market);if(!r||!h.priceDate)return'close';return tdBetween(r,h.priceDate,lastTradingDate(r,t))>LAG[r]?'stale':'close'}
const qLabel=h=>QST[quoteState(h)][0];
const mdDate=d=>d?`${+d.slice(5,7)}월 ${+d.slice(8)}일`:'—';
const fullDate=d=>d?`${d.slice(0,4)}년 ${+d.slice(5,7)}월 ${+d.slice(8)}일`:'—';
const syncFmt=t=>{if(!t)return'없음';const d=new Date(t);return`${ymd(d)} ${d.toTimeString().slice(0,5)}`};

/* ---------- 보유 종목 수 ----------
   수량 0보다 큰 종목만 · 숨긴 투자 계좌 제외 · 관심 종목(watch) 제외 · 가격 실패 종목도 수량이 있으면 포함
   고유 보유 종목 = 시장+종목코드 기준 한 번 · 계좌별 보유 항목 = 계좌마다 따로 */
const activeHoldings=()=>{const acc=new Set(S.invAccts.filter(a=>!a.off).map(a=>a.id));return S.holdings.filter(h=>h.qty>0&&!h.watch&&acc.has(h.acct))};
function holdingCounts(){const A=activeHoldings(),U=new Map();for(const h of A){const k=qkey(h),q=quoteState(h),o=U.get(k);if(!o||NEEDQ.includes(q))U.set(k,{h,q})}
  const u=[...U.values()],need=u.filter(x=>NEEDQ.includes(x.q)).length;
  return{unique:u.length,items:A.length,dom:u.filter(x=>isDom(x.h)).length,for:u.filter(x=>!isDom(x.h)).length,accts:S.invAccts.filter(a=>!a.off).length,need,ok:u.filter(x=>x.q==='close').length,manual:u.filter(x=>x.q==='manual').length,auto:u.filter(x=>x.h.priceMode==='auto').length}}
/* ---------- 투자 요약: 최근 종가 평가액 · 손익 · 전 거래일 대비(종가 효과와 환율 효과 분리) ---------- */
function invSummary(M){M=M||assetModel();const X=M.IV.filter(v=>v.a.inTotal).flatMap(v=>v.H.filter(x=>x.h.inTotal)),P=X.filter(x=>x.pl!==null);
  const sec=X.reduce((t,x)=>t+(x.krw||0),0),pl=P.reduce((t,x)=>t+x.pl,0),cost=P.reduce((t,x)=>t+x.costK,0),dayPrice=X.reduce((t,x)=>t+(x.day||0),0),fxEff=X.reduce((t,x)=>t+(x.fxEff||0),0),day=dayPrice+fxEff;
  const by=X.filter(x=>x.day).map(x=>({h:x.h,v:x.day,pct:x.dayPct})).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v));
  const dates=[...new Set(X.map(x=>x.h.priceDate).filter(Boolean))].sort();
  return{value:M.g.inv,sec,pl:P.length?pl:null,cost:P.length?cost:null,rate:cost?pl/cost*100:null,partial:P.length<X.length,dayPrice,fxEff,day,dayPct:sec-day>0&&X.some(x=>x.day!==null)?day/(sec-day)*100:null,hasDay:X.some(x=>x.day!==null),by,
    priceDate:dates.length?dates[dates.length-1]:'',oldestDate:dates[0]||'',quoteAt:Math.max(0,...X.map(x=>x.h.fetchedAt||x.h.priceAt||0)),fetchedAt:S.mkt.lastOk||Math.max(0,...X.map(x=>x.h.fetchedAt||0)),C:holdingCounts()}}

/* ---------- 예시(mock) 공급자 — 예시 데이터 화면 전용. 실제 자산 계산에는 쓰지 않는다 ---------- */
const MOCKP={'005930':71000,'000660':178000,'035420':192000,'035720':41000,'005380':230000,'373220':370000,'069500':36000,'360750':21500,'133690':125000,'449170':103500,'379800':20800,'458730':11200,AAPL:228,MSFT:425,NVDA:135,GOOGL:172,AMZN:205,META:580,TSLA:340,QQQ:500,SPY:590,VOO:540,SCHD:28,KO:63,JPM:240};
const hash=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)};
const mkMock=()=>({id:'mock',calls:0,fail:[],limitAfter:null,
  /* 한 번 호출에 한 종목 (무료 API처럼). limitAfter회 이후에는 한도 초과 오류 */
  async getDailyClose(it){if(this.limitAfter!==null&&this.calls>=this.limitAfter){const e=new Error('daily limit');e.code='LIMIT';throw e}this.calls++;
    if(this.fail.includes(it.sym))return null;const b=MOCKP[it.sym];if(!b)return null;const r=regionOf(it.market)||'US',td=r==='KR'?(()=>{let d=lastTradingDate('KR'),i=0;do{d=ymdShift(d,-1)}while(!tradingDay('KR',d)&&++i<10);return d})():lastTradingDate(r);
    const w=x=>1+((hash(it.sym+x)%200)-100)/4000,dg=b>1000?0:2,prevD=(()=>{let d=td,i=0;do{d=ymdShift(d,-1)}while(!tradingDay(r,d)&&++i<10);return d})();
    return mkClose({symbol:it.sym,providerSymbol:it.sym,market:it.market,tradingDate:td,closePrice:+(b*w(td)).toFixed(dg),previousClose:+(b*w(prevD)).toFixed(dg),currency:r==='KR'?'KRW':'USD',provider:'mock'})},
  async getFx(){return{rate:1380+(hash(lastTradingDate('US'))%9)-4,date:lastTradingDate('US'),provider:'mock'}}});
const mockAdapter=mkMock();

/* ---------- 종가 갱신 작업 (예약 작업과 같은 순서. 이 페이지에서는 예시 데이터와 테스트에서만 실행) ----------
   1 수량>0 활성 종목 → 2 시장·종목 중복 제거 → 3 자동 갱신 종목만 → 4 공급자별 분류 → 5 하루·분당 한도 확인 → 6 순차 조회
   7 최근 거래일 종가 확인 → 8 upsert → 9 보유 종목 연결 → 10 환율 → 11~13 평가액·계좌·총자산·순자산은 화면이 저장값으로 다시 계산
   14 스냅샷(하루 1개 upsert) → 15 결과 기록 */
async function runCloseJob(S_,adapters,opt){opt=opt||{};const started=Date.now(),acc=new Set(S_.invAccts.filter(a=>!a.off).map(a=>a.id));
  const A=S_.holdings.filter(h=>h.qty>0&&!h.watch&&acc.has(h.acct)&&h.priceMode==='auto');
  const items=[...new Map(A.map(h=>[qkey(h),{sym:h.sym,market:h.market,prov:opt.prov?opt.prov(h.market):provFor(h.market)}])).values()].filter(x=>x.prov!=='manual');
  const groups={};for(const it of items)(groups[it.prov]=groups[it.prov]||[]).push(it);
  const got=[],failed=[],limited=[];let calls=0;
  for(const[pid,L]of Object.entries(groups)){const ad=adapters[pid];if(!ad){failed.push(...L.map(qkey2));continue}const cap=opt.capPerRun?.[pid]??(PRV[pid]||{}).perDay??Infinity;let stop=false;
    for(const it of L){if(stop||calls>=cap){limited.push(qkey2(it));continue}
      try{calls++;const c=await ad.getDailyClose(it);if(c&&c.closePrice>0&&c.tradingDate)got.push(c);else failed.push(qkey2(it))}
      catch(e){if(e&&e.code==='LIMIT'){stop=true;calls--;limited.push(qkey2(it))}else failed.push(qkey2(it))}}}
  let r=upsertCloses(S_,got);let S2=linkCloses(r.S);
  const bad=new Set(failed),lim=new Set(limited);
  S2={...S2,holdings:S2.holdings.map(h=>bad.has(qkey(h))&&h.priceMode==='auto'?{...h,status:'failed'}:lim.has(qkey(h))&&h.priceMode==='auto'?{...h,status:'limit'}:h)};
  /* 10 환율: 실패하면 마지막 정상 환율 유지 */
  let fxFail=false;if(A.some(h=>h.cur!=='KRW')&&S_.mkt.fxAuto&&adapters.fx){try{const f=await adapters.fx.getFx();if(f&&f.rate>0){const o=S2.fx.USDKRW;S2={...S2,fx:{...S2.fx,USDKRW:{baseCurrency:'USD',quoteCurrency:'KRW',rate:f.rate,prev:o&&o.date!==f.date?o.rate:o?o.prev:null,date:f.date,at:Date.now(),provider:f.provider,status:'ok'}}}}else fxFail=true}catch(e){fxFail=true}
    if(fxFail&&S2.fx.USDKRW)S2={...S2,fx:{...S2.fx,USDKRW:{...S2.fx.USDKRW,status:'failed'}}}}
  const log={id:'q'+uid8(),provider:Object.keys(groups).map(prvName).join(', ')||'—',requestedSymbols:items.map(qkey2),successCount:got.length,failureCount:failed.length+limited.length,failed:[...failed,...limited],limitHit:limited.length>0,calls,added:r.added,updated:r.updated,startedAt:started,finishedAt:Date.now(),errorMessage:[limited.length?'오늘의 API 한도를 사용했어요':'',fxFail?'환율 조회 실패 · 마지막 환율 유지':''].filter(Boolean).join(' · '),why:opt.why||'예약 작업'};
  S2={...S2,priceLog:[...S2.priceLog,log].slice(-100),mkt:{...S2.mkt,lastOk:got.length?Date.now():S2.mkt.lastOk,lastRun:{at:Date.now(),ok:got.length,bad:failed.length,limit:limited.length,calls},failed:[...failed,...limited]}};
  return{S:S2,ok:got.length,bad:failed.length,limit:limited.length,calls,fxFail,log}}
const qkey2=it=>`${it.market}:${it.sym}`;
/* 예시 데이터 화면의 '최신 종가 확인' */
let RQ={on:false,msg:''};
async function demoCloseRun(){if(RQ.on)return;RQ={on:true,msg:'종가 확인 중'};render();const before=assetModel().g.inv;mockAdapter.calls=0;
  const r=await runCloseJob(S,{mock:mockAdapter,fx:mockAdapter},{prov:()=> 'mock',why:'예시 · 수동 확인'});S=r.S;const chg=Math.round(assetModel().g.inv-before);if(chg)S={...S,priceLog:S.priceLog.map(l=>l.id===r.log.id?{...l,chg}:l)};
  RQ={on:false,msg:r.limit?'오늘의 API 한도를 사용했어요 · 기존 가격 유지':r.bad?'일부 갱신 실패 · 실패한 종목은 마지막 정상 종가 유지':''};render();return r}

/* ---------- CSV · 시트 붙여넣기: 종목코드, 날짜, 종가[, 전일 종가] ---------- */
function parseCloseCSV(txt){const out=[],bad=[];for(const raw of String(txt||'').split(/\r?\n/)){const line=raw.trim();if(!line)continue;const c=line.split(/\t|,(?=\s*[^,]*$)|,/).map(x=>x.trim().replace(/^"|"$/g,''));
    if(/^(종목|symbol|code)/i.test(c[0]))continue;const ns=normSym(c[0]);const d=(c[1]||'').replace(/[./]/g,'-').replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/,(m,y,mo,da)=>`${y}-${mo.padStart(2,'0')}-${da.padStart(2,'0')}`),p=+String(c[2]||'').replace(/[,원$\s]/g,''),pv=c[3]?+String(c[3]).replace(/[,원$\s]/g,''):null;
    if(!ns||!/^\d{4}-\d\d-\d\d$/.test(d)||!(p>0)){bad.push(line);continue}
    const h=S.holdings.find(x=>x.sym===ns.sym);out.push(mkClose({symbol:ns.sym,market:h?h.market:ns.market,tradingDate:d,closePrice:p,previousClose:pv>0?pv:null,currency:h?h.cur:ns.cur,provider:'csv',isManual:true}))}
  return{out,bad}}
/* 가져온 종가를 직접 입력 종목에 반영 (자동 종목은 자동 종가가 우선) */
function applyCsvCloses(S_,list){let r=upsertCloses(S_,list),n=0;const H=r.S.holdings.map(h=>{if(h.priceMode==='auto')return h;const c=list.filter(x=>x.symbol===h.sym&&x.market===h.market).sort((a,b)=>b.tradingDate.localeCompare(a.tradingDate))[0];if(!c||(h.priceDate&&c.tradingDate<h.priceDate))return h;n++;
    return{...h,price:c.closePrice,prev:c.previousClose??(h.priceDate&&h.priceDate<c.tradingDate?h.price:h.prev),priceDate:c.tradingDate,closeId:c.id,src:'csv',priceAt:Date.now(),fetchedAt:Date.now(),status:'manual'}});return{S:{...r.S,holdings:H},n,added:r.added,updated:r.updated}}
/* 예약 작업이 읽을 추적 종목 목록 (Supabase tracked_symbols에 넣을 값) */
function trackedSymbolsCSV(){const L=[...new Map(activeHoldings().filter(h=>provFor(h.market)!=='manual').map(h=>[qkey(h),h])).values()];return['symbol,market,provider,currency',...L.map(h=>`${h.sym},${h.market},${provFor(h.market)},${h.cur}`)].join('\n')}

/* ---------- 종목 검색 (앱 내장 목록) ---------- */
const SYMS=[['005930','KRX','삼성전자','KRW'],['000660','KRX','SK하이닉스','KRW'],['035420','KRX','NAVER','KRW'],['035720','KRX','카카오','KRW'],['005380','KRX','현대차','KRW'],['373220','KRX','LG에너지솔루션','KRW'],
  ['069500','KRX','KODEX 200','KRW'],['360750','KRX','TIGER 미국S&P500','KRW'],['133690','KRX','TIGER 미국나스닥100','KRW'],['449170','KRX','TIGER KOFR금리액티브(합성)','KRW'],['379800','KRX','KODEX 미국S&P500','KRW'],['458730','KRX','TIGER 미국배당다우존스','KRW'],
  ['360200','KRX','ACE 미국S&P500','KRW'],['402970','KRX','ACE 미국배당다우존스','KRW'],
  ['JOBY','NYSE','Joby Aviation','USD'],['SGOV','NYSE','iShares 0-3 Month Treasury Bond ETF','USD'],['PFE','NYSE','Pfizer','USD'],['JEPQ','NASDAQ','JPMorgan Nasdaq Equity Premium Income ETF','USD'],
  ['AAPL','NASDAQ','Apple','USD'],['MSFT','NASDAQ','Microsoft','USD'],['NVDA','NASDAQ','NVIDIA','USD'],['GOOGL','NASDAQ','Alphabet A','USD'],['AMZN','NASDAQ','Amazon','USD'],['META','NASDAQ','Meta Platforms','USD'],['TSLA','NASDAQ','Tesla','USD'],['QQQ','NASDAQ','Invesco QQQ','USD'],
  ['SPY','NYSE','SPDR S&P 500 ETF','USD'],['VOO','NYSE','Vanguard S&P 500 ETF','USD'],['SCHD','NYSE','Schwab US Dividend Equity ETF','USD'],['KO','NYSE','Coca-Cola','USD'],['JPM','NYSE','JPMorgan Chase','USD']].map(([c,m,n,cur])=>({code:c,market:m,name:n,cur,sym:c}));
/* 티커 정규화: 005930 · 005930.KS → {sym:'005930', market:'KRX'}, aapl → AAPL. 앱 내부 표준 코드와 공급자 전용 코드는 따로 둔다 */
function normSym(raw,market){const s=String(raw||'').trim().toUpperCase();if(!s)return null;const kr=/^([0-9A-Z]{6})(\.(KS|KQ))?$/.exec(s);
  if(kr&&/\d/.test(kr[1])&&(market==='KRX'||market==='KOSDAQ'||kr[2]||/^\d{6}$/.test(kr[1])))return{sym:kr[1],market:kr[3]==='KQ'||market==='KOSDAQ'?'KOSDAQ':'KRX',cur:'KRW'};
  const known=SYMS.find(x=>x.sym===s);if(known)return{sym:s,market:known.market,cur:'USD'};
  if(/^[A-Z]{1,5}([.-][A-Z]{1,2})?$/.test(s))return{sym:s,market:market==='NYSE'||market==='NASDAQ'?market:'OTHER',cur:'USD'};return null}
function searchLocal(q,m){const s=String(q||'').trim().toUpperCase().replace(/\.(KS|KQ)$/,'');if(!s)return[];return SYMS.filter(x=>(!m||m==='ALL'||x.market===m)&&(x.code.includes(s)||x.name.toUpperCase().includes(s))).slice(0,8)}

/* ---------- 종가 갱신 테스트 (비동기 · 가상 데이터 · 저장 안 함) ----------
   S를 바꿔 계산하는 부분은 await 사이에 끼지 않도록 동기 블록 안에서만 바꾸고 곧바로 되돌린다. */
async function closeTests(){const R=[],T=(n,c)=>R.push({name:n,ok:!!c}),base=S;
  const calc=(S_,f)=>{const k=S;S=S_;try{return f()}finally{S=k}};
  try{const acct=(id)=>({id,name:id,broker:'',type:'general',cur:'KRW',cash:0,unk:0,init:{total:null,date:'',resolved:false},linkSav:'',inTotal:true,off:false});
    const H=(o)=>({id:'h'+uid8(),acct:'a1',market:'KRX',sym:'005930',name:'삼성전자',qty:10,avg:60000,cost:600000,cur:'KRW',price:70000,prev:69000,priceDate:'2026-12-03',priceAt:1,fetchedAt:1,src:'manual',priceMode:'auto',closeId:'',pmemo:'',pend:'',pendSkip:'',status:'close',fxBuy:null,inTotal:true,order:0,watch:false,...o});
    const S0={...base,invAccts:[acct('a1'),acct('a2')],holdings:[H({id:'k1'}),H({id:'k2',acct:'a2',qty:5}),H({id:'u1',acct:'a2',market:'NASDAQ',sym:'AAPL',name:'Apple',cur:'USD',qty:2,avg:200,cost:400,price:250,prev:240,fxBuy:1300}),H({id:'m1',sym:'035420',name:'NAVER',qty:3,priceMode:'manual',status:'manual',price:190000,priceDate:'2026-12-02'})],
      closes:[],priceLog:[],snaps:[],fx:{USDKRW:{rate:1400,date:'2026-12-03',status:'ok',provider:'manual'}},mkt:normMkt({}),acctInfo:{},extraAccts:[],debts:[],trades:[],adjLog:[]};
    const tbl={'005930':[80000,70000],AAPL:[260,250],'035420':[200000,190000]};
    const ad=(o)=>({calls:0,seen:[],...o,async getDailyClose(it){if(this.limitAfter!==undefined&&this.calls>=this.limitAfter){const e=new Error('limit');e.code='LIMIT';throw e}this.calls++;this.seen.push(it.sym);if((this.fail||[]).includes(it.sym))return null;const[c,p]=tbl[it.sym]||[];return c?mkClose({symbol:it.sym,market:it.market,tradingDate:'2026-12-04',closePrice:c,previousClose:p,provider:'test'}):null}});
    const fxA={async getFx(){return{rate:1450,date:'2026-12-04',provider:'test'}}},prov=()=> 'test';
    /* 최신 거래일 */
    {let x=upsertCloses(S0,[mkClose({symbol:'005930',market:'KRX',tradingDate:'2026-12-02',closePrice:1,provider:'t'}),mkClose({symbol:'005930',market:'KRX',tradingDate:'2026-12-04',closePrice:3,provider:'t'}),mkClose({symbol:'005930',market:'KRX',tradingDate:'2026-12-03',closePrice:2,provider:'t'})]).S;
      T('여러 날짜 중 최신 거래일 종가가 선택됨 (12/4)',latestClose(x,'KRX','005930').tradingDate==='2026-12-04'&&latestClose(x,'KRX','005930').closePrice===3)}
    /* 같은 종목 여러 계좌 → 요청 1회 */
    const a1=ad({});const r1=await runCloseJob(S0,{test:a1,fx:fxA},{prov});
    T('같은 종목을 두 계좌에서 보유해도 종가 요청은 한 번 (삼성전자 1 · AAPL 1 = 2회)',a1.calls===2&&a1.seen.filter(x=>x==='005930').length===1);
    T('두 계좌의 같은 종목이 같은 종가 하나를 참조',(()=>{const k1=r1.S.holdings.find(h=>h.id==='k1'),k2=r1.S.holdings.find(h=>h.id==='k2');return k1.closeId&&k1.closeId===k2.closeId&&k1.price===80000&&k2.price===80000})());
    /* 재계산 */
    {const v0=calc(S0,()=>assetModel()),v1=calc(r1.S,()=>assetModel());T('종가 갱신 후 투자 평가액과 총자산이 다시 계산됨 (+15주×10,000원 +2주×$10×1,450원 +환율 효과)',Math.round(v1.g.inv-v0.g.inv)===150000+(2*260*1450-2*250*1400)&&Math.round(v1.total-v0.total)===Math.round(v1.g.inv-v0.g.inv))}
    T('해외주식 평가액 = 종가 × 수량 × 최신 정상 환율 (2 × $260 × 1,450원)',calc(r1.S,()=>holdVal(r1.S.holdings.find(h=>h.id==='u1')).krw)===2*260*1450);
    /* 중복 저장 없음 */
    const r2=await runCloseJob(r1.S,{test:ad({}),fx:fxA},{prov});T('같은 종목·같은 거래일 종가는 다시 실행해도 한 번만 저장 (upsert)',r2.S.closes.filter(c=>c.symbol==='005930'&&c.tradingDate==='2026-12-04').length===1&&r2.S.closes.length===r1.S.closes.length&&r2.log.updated===2&&r2.log.added===0);
    /* 직접 입력 구분 */
    {const m=r1.S.holdings.find(h=>h.id==='m1');T('직접 입력 종목은 자동 종가로 덮어쓰지 않고 구분됨',m.price===190000&&m.priceMode==='manual'&&quoteState(m)==='manual'&&quoteState(r1.S.holdings.find(h=>h.id==='k1'),Date.parse('2026-12-04T09:00:00Z'))==='close'&&a1.seen.indexOf('035420')<0)}
    /* 실패 */
    {const r=await runCloseJob(r1.S,{test:ad({fail:['AAPL']}),fx:{async getFx(){throw new Error('x')}}},{prov});const u=r.S.holdings.find(h=>h.id==='u1'),u0=r1.S.holdings.find(h=>h.id==='u1');
      T('종가 조회 실패 시 기존 가격과 평가액이 유지되고 이번 갱신 실패로 표시',u.price===u0.price&&u.priceDate===u0.priceDate&&u.status==='failed'&&calc(r.S,()=>holdVal(u).krw)===calc(r1.S,()=>holdVal(u0).krw)&&calc(r.S,()=>holdVal(u).krw)>0);
      T('환율 조회 실패 시 마지막 정상 환율 유지',r.S.fx.USDKRW.rate===1450&&r.S.fx.USDKRW.status==='failed')}
    /* 한도 초과 */
    {const r=await runCloseJob(r1.S,{test:ad({limitAfter:1}),fx:fxA},{prov});const lim=r.S.holdings.filter(h=>h.status==='limit');
      T('무료 한도 초과 시 반복 요청을 멈추고 기존 가격·종가 기록을 지우지 않음',r.limit===1&&lim.length>=1&&lim.every(h=>h.price===r1.S.holdings.find(x=>x.id===h.id).price)&&r.S.closes.length>=r1.S.closes.length&&r.log.limitHit&&r.S.mkt.failed.length===1&&calc(r.S,()=>quoteState(lim[0]))==='limit')}
    /* 휴장일 */
    {const ny=Date.parse('2027-01-01T03:00:00Z');T('휴장일에는 이전 거래일 종가가 실패나 오래된 종가로 처리되지 않음 (12/31 휴장 · 1/1 휴장)',quoteState(H({priceDate:'2026-12-30'}),ny)==='close'&&marketStatus('KR',ny).s==='holiday'&&quoteState(H({market:'NASDAQ',sym:'AAPL',cur:'USD',priceDate:'2026-12-31'}),ny)!=='stale')}
    /* 스냅샷 */
    {let L=[{d:'2026-12-03',total:1}];L=upsertSnap(L,{d:'2026-12-04',total:2});L=upsertSnap(L,{d:'2026-12-04',total:3});T('같은 날 여러 번 저장해도 자산 스냅샷은 하루 하나 (최신 값으로 덮어씀)',L.filter(x=>x.d==='2026-12-04').length===1&&L.find(x=>x.d==='2026-12-04').total===3&&L.length===2)}
    /* 자동 종가 도착 → 선택 */
    T('직접 입력 종목에 자동 종가가 오면 선택지(자동 전환·유지·이번만)를 남김',(()=>{const c=mkClose({symbol:'035420',market:'KRX',tradingDate:'2026-12-04',closePrice:200000,provider:'test'});const x=linkCloses(upsertCloses(r1.S,[c]).S);const m=x.holdings.find(h=>h.id==='m1');return m.pend===c.id&&m.price===190000})());
    T('CSV로 가져온 종가가 직접 입력 종목에 반영되고 중복 저장되지 않음',(()=>{const k=S;S=S0;try{const p=parseCloseCSV('종목코드,날짜,종가\n035420,2026.12.4,195000\nabc,,');const x=applyCsvCloses(S0,p.out),y=applyCsvCloses(x.S,p.out);return p.out.length===1&&p.bad.length===1&&x.n===1&&x.S.holdings.find(h=>h.id==='m1').price===195000&&y.S.closes.length===x.S.closes.length}finally{S=k}})());
  }catch(err){T('테스트 실행 오류: '+err,false)}finally{S=base}return R}

/* ---------- 외부 연결 후: Supabase에 저장된 최신 종가 읽기 (시세 공급자 API가 아니라 내 DB를 읽는다) ----------
   페이지를 열 때 6시간에 한 번만 읽고, '최신 종가 확인'을 누르면 바로 읽는다. 아티팩트 안에서는 어댑터가 없어 실행되지 않는다. */
async function syncFromBackend(force){if(!backendLinked()||demo||RQ.on)return null;if(!force&&Date.now()-(S.mkt.lastRead||0)<6*36e5)return null;
  RQ={on:true,msg:'저장된 종가 읽는 중'};render();
  try{const items=[...new Map(activeHoldings().map(h=>[qkey(h),{symbol:h.sym,market:h.market}])).values()],r=await window.SS_CLOSE_ADAPTER.fetchLatest(items),before=assetModel().g.inv;
    let S2=linkCloses(upsertCloses(S,(r.closes||[]).filter(c=>c.closePrice>0)).S);
    if(r.fx&&r.fx.rate>0){const o=S2.fx.USDKRW;if(!o||!o.date||r.fx.date>=o.date)S2={...S2,fx:{...S2.fx,USDKRW:{baseCurrency:'USD',quoteCurrency:'KRW',rate:r.fx.rate,prev:o&&o.date!==r.fx.date?o.rate:o?o.prev:null,date:r.fx.date,at:r.fx.at||Date.now(),provider:r.fx.provider,status:'ok'}}}}
    const runs=r.runs||[],last=runs[0],failed=new Map();for(const x of runs)for(const k of x.failed_symbols||[])if(!failed.has(k))failed.set(k,{limit:!!x.limit_hit,at:Date.parse(x.finished_at)||0});
    S2={...S2,holdings:S2.holdings.map(h=>{const f=failed.get(qkey(h));return h.priceMode==='auto'&&f&&(h.fetchedAt||0)<f.at?{...h,status:f.limit?'limit':'failed'}:h})};
    const okAt=Math.max(S.mkt.lastOk||0,...(r.closes||[]).map(c=>c.fetchedAt||0));
    S2={...S2,mkt:{...S2.mkt,lastOk:okAt,lastRead:Date.now(),lastRun:last?{at:Date.parse(last.finished_at)||0,ok:runs.reduce((t,x)=>t+(x.success_count||0),0),bad:runs.reduce((t,x)=>t+(x.limit_hit?0:x.failure_count||0),0),limit:runs.filter(x=>x.limit_hit).reduce((t,x)=>t+(x.failure_count||0),0),calls:runs.reduce((t,x)=>t+(x.api_calls||0),0)}:S2.mkt.lastRun,failed:[...failed.keys()]}};
    S=S2;const chg=Math.round(assetModel().g.inv-before);if(chg)S={...S,priceLog:[...S.priceLog,{id:'q'+uid8(),provider:'Supabase 저장 종가',requestedSymbols:items.map(x=>`${x.market}:${x.symbol}`),successCount:(r.closes||[]).length,failureCount:failed.size,startedAt:Date.now(),finishedAt:Date.now(),errorMessage:'',chg,why:'저장된 종가 반영'}].slice(-100)};
    RQ={on:false,msg:''};await saveS();render();return{ok:(r.closes||[]).length}}
  catch(e){RQ={on:false,msg:'저장된 종가를 읽지 못했어요 · 지금 가격 유지'};render();return{error:String(e&&e.message||e)}}}
