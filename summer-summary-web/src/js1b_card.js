
/* ================= 신용카드 할부 · 카드대금 (소비 기준 ↔ 출금 기준 분리) =================
   원칙: '소비 발생'과 '카드대금 출금'은 다른 사건이다.
   - CreditCardPurchase  = 소비 기록(type var/fix) + inst 필드. 금액(amount)은 구매일에 한 번만 소비로 집계된다.
       inst: {m 개월(1=일시불), first 첫 결제 예정일, bill 카드 결제일, acct 결제 계좌, fee 할부 수수료 합계(0=무이자),
              cxl {amt,date} 부분 취소, early {date} 조기 상환, cdate 전체 취소일(entry.void=true와 함께)}
   - InstallmentSchedule = schedOf(purchase)가 매번 계산한다(저장하지 않음 → 원본과 어긋날 수 없음).
       {purchaseId, n, due, amt 원금, fee 수수료, status scheduled|paid|overdue|cancelled, paidAt, paidBy}
   - credit-card-payment = type 'ccp' 기록 {card, bill 'YYYY-MM', amount 실제 출금액, pay 결제 계좌, st paid|failed, exp 예상액}.
       all()에서 빠지므로 소비 합계·카테고리·고정/변동 통계에 절대 들어가지 않고, 출금 기준 계산에만 쓰인다.
   결제일이 지난 회차는 카드대금 기록이 없어도 예상액으로 '출금 완료(자동)' 처리한다. 실제 금액을 기록하면 그 금액으로 바뀌고, 결제 실패로 표시하면 연체가 된다. */
const ISTAT={scheduled:'결제 예정',paid:'결제 완료',overdue:'연체',cancelled:'취소',early:'조기 상환',done:'전체 할부 완료',active:'상환 중'};
function normInst(i){const d=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?s:'';return{m:Math.min(60,Math.max(1,Math.round(+i.m)||1)),first:d(i.first),bill:+i.bill>=1&&+i.bill<=31?Math.round(+i.bill):null,acct:String(i.acct||''),fee:Math.max(0,Math.round(+i.fee)||0),
  cxl:i.cxl&&+i.cxl.amt>0&&d(i.cxl.date)?{amt:Math.round(+i.cxl.amt),date:i.cxl.date}:null,early:i.early&&d(i.early.date)?{date:i.early.date}:null,cdate:d(i.cdate)}}
const isCredit=p=>!!p&&p.kind==='card'&&p.ctype==='credit';
const dueIn=(k,day)=>`${k}-${pad(Math.min(day,daysOf(k)))}`;
/* n회로 나누고 나누어떨어지지 않는 차액은 마지막 회차에서 조정 → 합계가 원금과 정확히 같다 */
function splitAmt(total,n){total=Math.round(total);if(n<=0)return[];const b=Math.floor(total/n),a=Array(n).fill(b);a[n-1]=total-b*(n-1);return a}
const defFirst=(date,day)=>dueIn(shiftK(date.slice(0,7),1),day);
/* 카드 결제 대상 구매인지: 신용카드 + (할부 정보가 있거나 카드 결제일이 설정됨). 아니면 구매일에 바로 빠져나간 돈으로 본다. */
function billedBy(e){if(!isExp(e))return null;const p=payOf(e.pay);if(!isCredit(p))return null;if(!e.inst&&!p.billDay)return null;return p}
function schedOf(e){const p=billedBy(e);if(!p)return null;const I=e.inst||normInst({m:1}),bill=I.bill||p.billDay||+((I.first||'').slice(8))||14,first=I.first||defFirst(e.date,bill),m=I.m;
  const orig=e.amount+(I.cxl?I.cxl.amt:0),A=splitAmt(orig,m),F=splitAmt(I.fee,m),fk=first.slice(0,7);
  let it=A.map((a,i)=>({purchaseId:e.id,n:i+1,m,due:i?dueIn(shiftK(fk,i),bill):first,amt:a,fee:I.fee?F[i]:0,card:p.id,acct:I.acct||p.acct||'',status:'scheduled'}));
  if(I.cxl){const keep=it.filter(x=>x.due<I.cxl.date),paidP=keep.reduce((t,x)=>t+x.amt,0),rest=it.slice(keep.length),R=Math.max(0,e.amount-paidP);
    if(rest.length){const na=splitAmt(R,rest.length),oldRest=rest.reduce((t,x)=>t+x.amt,0)||1;rest.forEach((x,i)=>{x.fee=Math.round(x.fee*R/oldRest);x.amt=na[i];if(!x.amt&&!x.fee)x.status='cancelled'})}it=[...keep,...rest]}
  if(I.early){const before=it.filter(x=>x.due<I.early.date),after=it.filter(x=>x.due>=I.early.date&&x.status!=='cancelled'),R=after.reduce((t,x)=>t+x.amt,0);
    it=[...before,...(R?[{purchaseId:e.id,n:before.length+1,m,due:I.early.date,amt:R,fee:0,card:p.id,acct:I.acct||p.acct||'',status:'scheduled',early:true}]:[])]}
  if(e.void){const cd=I.cdate||e.date;for(const x of it)if(x.due>=cd)x.status='cancelled'}
  for(const x of it)if(x.status!=='cancelled'){const r=ccpFor(x.card,x.due.slice(0,7));if(r){x.status=r.st==='failed'?'overdue':'paid';x.paidBy=r.id;x.paidAt=r.date;x.auto=false}else if(x.due<=TODAY){x.status='paid';x.paidAt=x.due;x.auto=true}}
  return{e,card:p,m,first,bill,fee:I.fee,items:it,orig,status:purchaseStatus(e,it)}}
function purchaseStatus(e,it){if(e.void)return'cancelled';const live=it.filter(x=>x.status!=='cancelled');if(live.some(x=>x.status==='overdue'))return'overdue';if(live.every(x=>x.status==='paid'))return e.inst&&e.inst.early?'early':'done';return e.inst&&e.inst.early?'early':live.some(x=>x.status==='paid')?'active':'scheduled'}
const ccpE=()=>rawAll().filter(e=>e.type==='ccp');
const ccpFor=(card,k)=>ccpE().find(r=>r.card===card&&r.bill===k)||null;
/* 모든 카드 결제 회차 (취소된 구매 포함 — 이미 결제된 회차가 있을 수 있음) */
function allSched(){const out=[];for(const e of rawAll())if(e.type==='var'||e.type==='fix'){const s=schedOf(e);if(s)out.push(s)}return out}
const schedItems=()=>allSched().flatMap(s=>s.items.map(x=>({...x,e:s.e})));
/* 카드별 월 청구서: 회차 합계(예상) vs 기록된 실제 출금 */
function cardBills(k){const by={};for(const x of schedItems())if(x.status!=='cancelled'&&x.due.slice(0,7)===k){const b=by[x.card]||(by[x.card]={card:payOf(x.card),k,items:[],exp:0,fee:0,due:x.due});b.items.push(x);b.exp+=x.amt+x.fee;b.fee+=x.fee;if(x.due>b.due)b.due=x.due}
  for(const r of ccpE())if(r.bill===k&&!by[r.card])by[r.card]={card:payOf(r.card),k,items:[],exp:0,fee:0,due:r.date};
  return Object.values(by).map(b=>{const r=ccpFor(b.card.id,k),st=r?(r.st==='failed'?'overdue':'paid'):b.due<=TODAY?'paid':'scheduled';return{...b,rec:r,status:st,auto:!r&&st==='paid',out:r?(r.st==='failed'?0:r.amount):st==='paid'?b.exp:0,diff:r&&r.st!=='failed'?r.amount-b.exp:0}}).sort((a,b)=>a.due.localeCompare(b.due))}
/* 출금 기준(현금흐름) 한 달 요약 */
function cashFlow(k){const ms=all().filter(e=>e.date.slice(0,7)===k),s=st(ms),bills=cardBills(k);
  const cashExp=sum(ms.filter(e=>isExp(e)&&!billedBy(e))),cardOut=bills.reduce((t,b)=>t+b.out,0),pending=bills.filter(b=>b.status!=='paid').reduce((t,b)=>t+b.exp,0),fee=bills.reduce((t,b)=>t+b.fee,0);
  const out=cashExp+cardOut;return{k,spend:s.exp,in:s.in,sav:s.sav,cashExp,cardOut,out,pending,fee,bills,cardDue:bills.reduce((t,b)=>t+b.exp,0),left:s.in-out-s.sav,avail:s.in-out-s.sav-pending,goOut:out+pending,newCredit:sum(ms.filter(e=>isExp(e)&&billedBy(e)))}}
/* 남은 할부·부채 (원금 기준, 아직 결제되지 않은 회차) */
function debtInfo(){const it=schedItems().filter(x=>x.status!=='cancelled'&&x.status!=='paid'),byCard={};for(const x of it){byCard[x.card]=(byCard[x.card]||0)+x.amt+x.fee}
  const next3=[0,1,2].map(i=>{const k=shiftK(CURK,i);return{k,v:it.filter(x=>x.due.slice(0,7)===k).reduce((t,x)=>t+x.amt+x.fee,0)}});
  const principal=it.reduce((t,x)=>t+x.amt,0),fees=it.reduce((t,x)=>t+x.fee,0);
  const all_=schedItems().filter(x=>x.status!=='cancelled'),bal=k=>{const end=`${k}-31`;return all_.filter(x=>x.e.date<=end&&x.due>end).reduce((t,x)=>t+x.amt,0)};
  const ks=[-3,-2,-1,0,1,2,3,4,5].map(i=>shiftK(CURK,i));
  const ends={};for(const s of allSched())if(s.items.some(x=>x.status!=='cancelled'&&x.status!=='paid')){const l=s.items.filter(x=>x.status!=='cancelled').slice(-1)[0];ends[s.e.id]=l?l.due:''}
  return{principal,fees,total:principal+fees,byCard,next3,trend:ks.map(k=>({k,v:bal(k)})),ends}}
/* 검증: 원본 구매 금액 = 할부 원금 합계, 소비 합계에 카드대금 미포함, 출금 합계 = 현금 지출 + 카드대금 */
function verifyCC(){const out=[];let ok=true;for(const s of allSched()){if(s.e.void)continue;const live=s.items.filter(x=>x.status!=='cancelled'),p=live.reduce((t,x)=>t+x.amt,0);if(p!==s.e.amount){ok=false;out.push(`${s.e.place||'구매'} ${won(s.e.amount)} ≠ 회차 원금 합계 ${won(p)}`)}}
  const k=CURK,cf=cashFlow(k),raw=rawAll().filter(e=>e.date.slice(0,7)===k&&isExp(e)&&!e.void),spend=raw.reduce((t,e)=>t+e.amount,0);
  if(spend!==cf.spend){ok=false;out.push(`소비 합계 불일치 ${won(spend)} / ${won(cf.spend)}`)}
  if(cf.out!==cf.cashExp+cf.cardOut){ok=false;out.push('출금 합계 불일치')}
  return{ok,msgs:out,n:allSched().length}}
/* 단위 테스트 — 저장된 데이터와 무관한 가상 데이터로 실행 */
function ccTests(){const R=[],T=(name,cond)=>R.push({name,ok:!!cond});
  const a=splitAmt(300000,3);T('300,000원 3개월 → 100,000원씩',a.join()==='100000,100000,100000');
  const b=splitAmt(100000,3);T('100,000원 3개월 → 마지막 회차 차액 조정, 합계 일치',b.join()==='33333,33333,33334'&&b.reduce((x,y)=>x+y)===100000);
  const c=splitAmt(1234567,7);T('1,234,567원 7개월 → 합계 일치',c.reduce((x,y)=>x+y)===1234567);
  T('수수료 분할 합계 일치',splitAmt(12345,6).reduce((x,y)=>x+y)===12345);
  T('31일 결제일 → 2월은 말일로',dueIn('2027-02',31)==='2027-02-28');
  const card={id:'__t',name:'테스트',kind:'card',ctype:'credit',billDay:13,acct:'',benefits:[],excl:[]},keepS=S,keepE=E,keepD=D,keepDemo=demo;
  try{S={...S,pays:[...S.pays,card]};demo=false;
    E=[{id:'t1',date:'2026-12-03',type:'var',cat:'v7',pay:'__t',place:'테스트 구매',amount:300000,ex:false,feel:'',tags:[],at:1,inst:normInst({m:3,first:'2027-01-13',bill:13})},
       {id:'t2',date:'2027-01-13',type:'ccp',pay:'',card:'__t',bill:'2027-01',amount:100000,st:'paid',place:'',cat:'',ex:false,feel:'',tags:[],at:2}];
    const s=schedOf(E[0]);T('300,000원 3개월 할부 → 회차 3건 생성',s.items.length===3);T('회차 일정 2027.01.13 / 02.13 / 03.13',s.items.map(x=>x.due).join()==='2027-01-13,2027-02-13,2027-03-13');
    T('원금 합계 = 원본 구매 금액',s.items.reduce((t,x)=>t+x.amt,0)===300000);
    T('12월 소비 합계는 300,000원 (600,000원 아님)',st(all().filter(e=>e.date.startsWith('2026-12'))).exp===300000);
    T('카드대금 기록은 소비 통계에서 제외',st(all().filter(e=>e.date.startsWith('2027-01'))).exp===0);
    T('1회차는 카드대금 기록과 연결되어 결제 완료',s.items[0].status==='paid'&&s.items[0].paidBy==='t2');
    const cf=cashFlow('2027-01');T('1월 출금 = 카드대금 100,000원',cf.out===100000&&cf.spend===0);
    E[0]={...E[0],inst:normInst({m:3,first:'2027-01-13',bill:13,cxl:{amt:60000,date:'2027-02-01'}}),amount:240000};const s2=schedOf(E[0]);
    T('부분 취소 60,000원 → 남은 회차 70,000원씩, 원금 합계 240,000원',s2.items.map(x=>x.amt).join()==='100000,70000,70000'&&s2.items.reduce((t,x)=>t+x.amt,0)===240000);
    E[0]={...E[0],amount:300000,inst:normInst({m:3,first:'2027-01-13',bill:13,early:{date:'2027-02-05'}})};const s3=schedOf(E[0]);
    T('조기 상환 → 남은 원금 200,000원 한 번에, 합계 일치',s3.items.length===2&&s3.items[1].amt===200000&&s3.items.reduce((t,x)=>t+x.amt,0)===300000);
    E[0]={...E[0],inst:normInst({m:3,first:'2027-01-13',bill:13,fee:9000})};const s4=schedOf(E[0]);
    T('유이자 할부 → 수수료는 원금과 분리, 소비 합계는 원금만',s4.items.reduce((t,x)=>t+x.fee,0)===9000&&st(all().filter(e=>e.date.startsWith('2026-12'))).exp===300000);
    E[0]={...E[0],void:true,inst:normInst({m:3,first:'2027-01-13',bill:13,cdate:'2026-12-10'})};
    T('전체 취소 → 소비 합계 0원, 남은 회차 모두 취소',st(all()).exp===0&&schedOf(E[0]).items.every(x=>x.status==='cancelled'));
  }catch(err){T('테스트 실행 오류: '+err,false)}finally{S=keepS;E=keepE;D=keepD;demo=keepDemo}
  return R}
