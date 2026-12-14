
/* ================= financial assistant engine (rule-based; also the offline/"mock" answer) ================= */
const MODE={base:'추천안',save:'더 절약하기',relax:'여유 있게'};
const nkey=x=>String(x||'').replace(/\s+/g,'').toLowerCase();
const r1k=v=>Math.max(0,Math.round(v/1000)*1000);
function windowKeys(k){const end=k<CURK?k:shiftK(CURK,-1),ks=[0,1,2].map(i=>shiftK(end,-i)).filter(x=>inMonth(x).length);return ks.length?ks:(inMonth(k).length?[k]:[])}
function oneOffs(ks){const es=ks.flatMap(inMonth).filter(e=>e.type==='var'&&!catOf('var',e.cat).save),byC={};for(const e of es)(byC[e.cat]=byC[e.cat]||[]).push(e.amount);
  return es.filter(e=>{const a=byC[e.cat].slice().sort((x,y)=>x-y),med=a[Math.floor(a.length/2)];return e.amount>=150000&&(a.length<3||e.amount>=med*3)})}
function evalSummary(k){const es=inMonth(k).filter(isExp),g=es.filter(e=>e.feel==='good'),b=es.filter(e=>e.feel==='bad'),un=es.filter(e=>!e.feel&&e.type==='var');
  const bc={};for(const e of b){const n=catOf(e.type,e.cat).name;bc[n]=(bc[n]||0)+e.amount}const topBad=Object.entries(bc).sort((x,y)=>y[1]-x[1])[0];
  const tc=(arr)=>{const o={};for(const e of arr)for(const t of e.tags)o[t]=(o[t]||0)+1;return Object.entries(o).sort((x,y)=>y[1]-x[1])};
  const lines=[];if(g.length)lines.push(`만족한 소비 ${g.length}건, 총 ${won(sum(g))}`);if(b.length)lines.push(`아쉬운 소비 ${b.length}건, 총 ${won(sum(b))}`);
  if(topBad)lines.push(`아쉬운 소비 중 ${topBad[0]} 비중이 가장 높았어요 (${Math.round(topBad[1]/sum(b)*100)}%).`);
  const disc=g.filter(e=>e.tags.includes('할인·혜택 사용')).length;if(disc)lines.push(`할인·혜택을 사용한 결제 ${disc}건이 만족 소비로 표시됐어요.`);
  const tb=tc(b)[0];if(tb)lines.push(`아쉬운 이유로 '${tb[0]}'이(가) ${tb[1]}번 가장 많았어요.`);
  return{g,b,un,gSum:sum(g),bSum:sum(b),topBad,tagsGood:tc(g),tagsBad:tc(b),lines,brief:{satisfiedCount:g.length,satisfiedSum:sum(g),regretCount:b.length,regretSum:sum(b),topRegretCategory:topBad?topBad[0]:null,regretTags:tc(b).slice(0,3)}}}
function buildPlan(k){const st_=mo(k).ai,mode=st_.mode,ks=windowKeys(k),n=ks.length||1,nk=shiftK(k,1),oo=oneOffs(ks),ooIds=new Set(oo.map(e=>e.id)),ext=st_.ext;
  const cats=S.cats.var.map(c=>{const tot=ks.flatMap(x=>inMonth(x).filter(e=>e.type==='var'&&e.cat===c.id)),clean=tot.filter(e=>!ooIds.has(e.id)),base=r1k(sum(clean)/n),bad=sum(tot.filter(e=>e.feel==='bad')),good=sum(tot.filter(e=>e.feel==='good')),T=sum(tot)||1,cur=sum(inMonth(k).filter(e=>e.type==='var'&&e.cat===c.id));
    let cut=0;const why=[];if(c.save)why.push('저축·투자 항목이라 유지');else{const br=bad/T,gr=good/T;if(br>0){cut=Math.min(.25,br);why.push(`아쉬운 소비 ${Math.round(br*100)}%`)}
      if(gr>=.5){cut=Math.min(cut,.05);why.push('만족 소비가 많아 유지')}if(mode==='save'&&gr<.5){cut+=.1;why.push('절약 모드 −10%')}if(mode==='relax'){cut=Math.max(-.1,cut*.5-.05);why.push('여유 모드')}}
    const ooAmt=sum(tot.filter(e=>ooIds.has(e.id)));if(ooAmt)why.push(`일회성 ${won(ooAmt)} 제외`);if(!why.length)why.push(n>1?`최근 ${n}개월 평균 유지`:'이번 달 기준 유지');
    const rule=r1k(base*(1-cut));let rec=rule,reason=why.join(' · '),src='rule';const ai=ext&&ext.cats&&ext.cats[c.id];if(ai&&mode==='base'){rec=ai.amt;reason=ai.reason||reason;src='ai'}
    if(st_.draft[c.id]!==undefined){rec=st_.draft[c.id];src='edit'}
    return{id:c.id,name:c.name,save:c.save,base:Math.round(base),cur,rule,rec,reason,src,bad,good}}).filter(x=>x.base||x.cur||x.rec);
  const fixK=ks[0]||k,fixed=sum(inMonth(fixK).filter(e=>e.type==='fix')),recSum=cats.reduce((a,x)=>a+x.rec,0),baseSum=cats.reduce((a,x)=>a+x.base,0);
  const total=fixed+recSum,savings=Math.max(0,baseSum-recSum),income=ks.length?ks.reduce((a,x)=>a+st(inMonth(x)).in,0)/ks.length:0;
  const recOf=r=>{const[t,id]=r.split(':');if(t==='var')return(cats.find(x=>x.id===id)||{rec:0}).rec;return sum(inMonth(fixK).filter(e=>e.type==='fix'&&e.cat===id))};
  const wfCover=S.welfare.filter(w=>w.kind==='claim'&&w.limit&&w.cats.length).map(w=>{const spend=w.cats.reduce((a,r)=>a+recOf(r),0),cap=w.period==='month'?w.limit:Math.max(0,wfInfo(w,CURK).left||0);return{w,spend,amt:Math.min(spend,cap)}}).filter(x=>x.amt>0);
  const grants=S.welfare.filter(w=>w.kind==='grant'&&w.limit&&w.payDate&&w.payDate.slice(0,2)===nk.slice(5)).map(w=>({w,amt:w.limit}));
  const wfNext=wfCover.reduce((a,x)=>a+x.amt,0)+grants.reduce((a,x)=>a+x.amt,0);
  const cardNext=cards().map(c=>{const x=cardInfo(c,k),proj=k===CURK?x.u/now.getDate()*daysOf(k):x.u,avg=ks.length?ks.reduce((a,q)=>a+recog(c,inMonth(q)),0)/ks.length:x.u;let lo=0,hi=0,unk=false;const notes=[];
    for(const b of c.benefits){const ok=b.minSpend===null||proj>=b.minSpend;if(!ok){notes.push(`${b.name}: 이번 달 실적 미달 예상`);continue}
      if(b.kind==='fixed'&&b.amount){const used=ks.some(q=>usesOf(c,b,q)>0);if(used){lo+=b.amount;hi+=b.amount}else notes.push(`${b.name}: 이용 시 ${won(b.amount)}`)}
      else if(b.kind==='rate'&&b.rate){lo=lo||0;const v=Math.round(avg*b.rate/100);if(b.cap!==null){lo+=0}unk=unk||b.cap===null;notes.push(`${b.name} ${b.rate}%`)}else if(b.kind==='percent')notes.push(`${b.name}: 금액 확인 필요`)}
    const rr=c.benefits.filter(b=>b.kind==='rate'&&b.rate&&(b.minSpend===null||proj>=b.minSpend)).map(b=>b.rate);if(rr.length){lo+=Math.round(avg*Math.min(...rr)/100);hi+=Math.round(avg*Math.max(...rr)/100)}
    return{c,lo,hi,unk,notes,avg:Math.round(avg)}});
  const cardLo=cardNext.reduce((a,x)=>a+x.lo,0),cardHi=cardNext.reduce((a,x)=>a+x.hi,0);
  const savAvg=ks.length?ks.reduce((a,q)=>a+st(inMonth(q)).sav,0)/ks.length:0,room=income-total-savAvg,extra=room>0&&mode!=='relax'?Math.floor(room*(mode==='save'?.7:.5)/10000)*10000:0,savRec=r1k(savAvg)+extra;
  return{savAvg:Math.round(savAvg),savRec,extra,room:Math.round(room),k,nk,ks,n,mode,cats,fixed,total,recSum,baseSum,savings,income,wfCover,grants,wfNext,cardNext,cardLo,cardHi,oo,ext,edited:Object.keys(st_.draft).length>0}}
function cardStrategy(k){const out=[],infos=cards().map(c=>cardInfo(c,k));
  for(const x of infos)for(const B of x.B){const b=B.b;if(B.ms===null){if(B.s==='check')out.push({title:`${x.c.name} ${b.name} 실적 조건 확인 필요`,reason:'전월 실적 조건이 확인되지 않았어요.',amount:null,check:true,link:'cards'});continue}
    const val=b.kind==='fixed'&&b.amount?b.amount*(b.count&&b.count.per!=='year'?b.count.n*(b.count.per==='day'?30:1):1):b.kind==='rate'&&b.rate?Math.round(B.u*b.rate/100):null;
    if(B.s==='done')out.push({title:`${x.c.name} ${b.name} 실적 달성`,reason:`이번 달 ${won(B.u)} / 기준 ${won(B.ms)} → 다음 달 혜택 적용 예정`,amount:val,amtLabel:val!==null?'다음 달 예상 혜택':'',check:b.check.length>0||val===null,tone:'ok',link:'cards'});
    else{const proj=k===CURK?B.u/now.getDate()*daysOf(k):B.u;
      if(k===CURK&&proj>=B.ms)out.push({title:`${x.c.name} ${b.name}: 지금 속도면 자연스럽게 달성`,reason:`남은 실적 ${won(B.rem)} · 월말 예상 ${won(proj)}`,amount:val,amtLabel:'다음 달 예상 혜택',check:val===null,tone:'ok',link:'cards'});
      else if(val!==null&&val<B.rem)out.push({title:`${x.c.name} ${b.name}을(를) 위해 ${won(B.rem)}을 더 쓸 필요는 없어요`,reason:`예상 혜택 ${won(val)}보다 추가 소비가 커요. 필요하지 않은 소비로 실적을 채우는 건 추천하지 않아요.`,amount:B.rem,amtLabel:'남은 실적',tone:'warn',warnCard:x.c.name,check:b.check.length>0,link:'cards'});
      else out.push({title:`${x.c.name} ${b.name} 실적까지 ${won(B.rem)}`,reason:val===null?'혜택 금액이 확인되지 않아 이득 여부를 계산할 수 없어요. 꼭 필요한 결제만 이 카드로 하세요.':`필요한 결제가 있다면 이 카드로 하면 ${won(val)} 혜택`,amount:B.rem,amtLabel:'남은 실적',check:val===null||b.check.length>0,link:'cards'})}
    if(b.count&&b.count.per==='year')out.push({title:`${b.name} 올해 ${B.yu}/${b.count.n}회 사용`,reason:`연 ${b.count.n}회 제한 · 실적 기준 ${won(B.ms)} · ${B.active?'이번 달 적용 가능':'이번 달 미적용(지난달 실적 미달)'}`,amount:null,check:b.check.length>0,link:'cards'});
    if(b.match)out.push({title:`${b.match} 이용 예정이면 ${x.c.name} 확인`,reason:`지난달 인정 실적 ${won(B.pu)} / 기준 ${won(B.ms)} → 이번 달 ${B.active?'할인 적용 가능':'할인 미적용'} · 이번 달 ${B.mu}/${b.count?b.count.n:'—'}회 사용`,amount:B.active&&B.left>0?b.amount:null,amtLabel:'받을 수 있는 할인',link:'cards'})}
  const best=ch=>{let r=null;for(const x of infos)for(const B of x.B)if(B.b.kind==='rate'&&B.b.channel===ch&&B.active&&(!r||B.b.rate>r.rate))r={card:x.c.name,rate:B.b.rate,cap:B.b.cap};return r};
  const on=best('online'),off=best('offline');if(on||off)out.unshift({title:`결제별 추천 카드: ${[on&&`온라인 ${on.card} ${on.rate}%`,off&&`오프라인 ${off.card} ${off.rate}%`].filter(Boolean).join(' · ')}`,reason:'지난달 실적을 채워 이번 달 캐시백이 적용되는 카드 중 비율이 가장 높아요.',amount:null,check:[on,off].some(z=>z&&z.cap===null),tone:'ok',link:'cards',pick:[on&&{...on,ch:'online'},off&&{...off,ch:'offline'}].filter(Boolean)});
  if(infos.some(x=>x.B.some(B=>B.b.match))&&S.welfare.some(w=>/공연|문화|영화/.test(w.name)))out.push({title:'카드 할인과 공연 관람 지원비 중복 적용 확인',reason:'영화·공연 결제에 카드 할인과 회사 공연 지원비를 함께 받을 수 있는지는 회사 규정 확인이 필요해요.',amount:null,check:true,link:'welfare'});
  return out}
function welfareStrategy(k){const T=wfTotals(CURK),out=[];
  for(const x of T.L){const w=x.w;if(x.kind==='nonmoney'){if(!x.done)out.push({title:`${w.name} 사용 가능`,reason:w.desc,amount:null,link:'welfare',kind:'info'});continue}
    if(x.unapplied>0&&postOf(w)&&w.period==='month')out.push({title:`${w.name} 이번 달 ${won(x.unapplied)} 청구 가능`,reason:`후청구 항목이에요. 청구를 마쳤다면 '신청 완료'를 눌러 주세요 (마감 매월 ${deadlineOf(w,CURK)}일 · ${dDayTxt(dDayOf(w))})`,amount:x.unapplied,amtLabel:'청구 가능',act:'post',wid:w.id,link:'welfare'});
    else if(x.unapplied>0)out.push({title:`${w.name} ${won(x.unapplied)}을 아직 신청하지 않았어요`,reason:x.ms&&x.ms.autoUsed?`연결된 지출(${w.cats.map(r=>catRef(r).name).join(', ')}) 기준 자동 계산`:'사용 금액 대비 신청 금액이 부족해요',amount:x.unapplied,amtLabel:'신청 가능',act:'apply',wid:w.id,link:'welfare'});
    else if(w.kind==='claim'&&w.period==='month'&&x.left>0&&x.ms.used===0&&!postOf(w))out.push({title:`${w.name} 이번 달 ${won(x.left)} 남음`,reason:`월 한도라 이번 달이 지나면 소멸돼요 (${daysLeft()}일 남음). 신청 기한은 회사 규정 확인 필요.`,amount:x.left,amtLabel:'이번 달 한도',check:true,link:'welfare'});
    else if(w.kind==='claim'&&w.period==='year'&&x.left>0)out.push({title:`${w.name} 올해 ${won(x.left)} 남음`,reason:w.cats.length?`관련 지출(${w.cats.map(r=>catRef(r).name).join(', ')})이 있으면 개인 예산보다 먼저 활용하세요.`:'관련 지출이 있으면 먼저 활용하세요.',amount:x.left,amtLabel:'남은 연 한도',link:'welfare'});
    if(w.kind==='grant'&&!w.payDate)out.push({title:`${w.name} 지급 예정일 확인 필요`,reason:`${won(w.limit||0)} 지급 예정 · 날짜를 입력하면 알려드려요`,amount:x.paidY?null:w.limit,amtLabel:'지급 예정',check:true,link:'welfare'})}
  return out}
function savingsStrategy(k){const out=[],s=st(inMonth(k)),pv=st(inMonth(shiftK(k,-1))),r=rateOf(s.sav,s.in),rp=rateOf(pv.sav,pv.in),P=buildPlan(k),acc=savAccts().filter(a=>!a.hidden).map(a=>accStat(a,k));
  if(r!==null)out.push({title:`이번 달 저축률 ${r}%${rp!==null?`, 지난달(${rp}%)보다 ${r>=rp?'상승':'하락'}`:''}`,reason:`수입 ${won(s.in)} 중 저축 ${won(s.sav)}`,amount:s.sav,amtLabel:'이번 달 저축',tone:r>=(rp??0)?'ok':'warn',link:'savings'});
  for(const x of acc.filter(x=>x.a.cycle==='fixed'&&x.avg>0))out.push({title:`${x.a.name} 자동 이체는 그대로 유지하세요`,reason:`월 평균 ${won(x.avg)} 고정 납입 · 고정비처럼 지키는 저축`,amount:x.avg,amtLabel:'월 납입',tone:'ok',link:'savings'});
  const irr=acc.find(x=>x.a.kind==='irregular')||acc.find(x=>x.a.cycle==='irregular'&&!x.invest&&!x.a.emergency);
  if(P.extra>0)out.push({title:`다음 달 ${irr?irr.a.name:'비정기 저축'}에 ${won(P.extra)} 추가 저축 가능`,reason:`예상 수입 ${won(P.income)} − 권장 지출 ${won(P.total)} − 평소 저축 ${won(P.savAvg)} = 여유 ${won(P.room)}의 ${P.mode==='save'?'70':'50'}%`,amount:P.extra,amtLabel:'추가 저축 제안',tone:'ok',link:'savings'});
  else if(P.income&&P.room<0)out.push({title:'지금 계획으로는 저축할 여유가 부족해요',reason:`예상 수입보다 지출·저축 합계가 ${won(-P.room)} 많아요. 지출 줄이기 전략을 먼저 적용해 보세요.`,amount:-P.room,amtLabel:'부족 금액',tone:'warn',link:'assistant'});
  const g=S.goal.emergency;if(g){const b=emergencyBal(k),avg=acc.filter(x=>x.a.emergency).reduce((a,x)=>a+x.avg,0);out.push(b>=g?{title:'비상금 목표를 달성했어요',reason:`${won(b)} / 목표 ${won(g)} — 남는 여유는 적금·투자로 돌려도 좋아요`,amount:b,amtLabel:'현재 비상금',tone:'ok',link:'savings'}:{title:`비상금 목표까지 ${won(g-b)} 남았어요`,reason:avg?`지금 속도(월 ${won(avg)})면 약 ${Math.ceil((g-b)/avg)}개월 뒤 달성`:'비상금 계좌에 정기적으로 넣으면 진행률이 올라가요',amount:g-b,amtLabel:'남은 금액',link:'savings'})}
  else out.push({title:'비상금 목표를 정해 보세요',reason:'저축 탭의 돼지 저금통에서 목표 금액을 입력하면 진행률을 보여드려요.',amount:null,link:'savings'});
  const inv=acc.filter(x=>x.invest).reduce((a,x)=>a+x.year,0),tot=acc.reduce((a,x)=>a+x.year,0);if(tot)out.push({title:`올해 저축 중 투자 비중 ${Math.round(inv/tot*100)}%`,reason:`적금·예금·비상금 ${won(tot-inv)} · 투자(ISA·증권) ${won(inv)}`,amount:null,link:'savings'});
  return out}
function actionItems(k){const P=buildPlan(k),W=welfareStrategy(k),C=cardStrategy(k),E_=evalSummary(k),a=[];
  for(const w of W.filter(x=>x.act==='apply'||x.act==='post'))a.push({...w,score:w.amount*3});
  for(const w of W.filter(x=>!x.act&&x.amount&&/소멸/.test(x.reason)))a.push({...w,score:w.amount});
  for(const c of C.filter(x=>x.tone==='warn'))a.push({...c,score:20000});
  for(const c of C.filter(x=>x.title.includes('실적까지')))a.push({...c,score:10000});
  const cut=P.cats.filter(x=>!x.save&&x.base>0&&x.rec<x.base).sort((x,y)=>(y.base-y.rec)-(x.base-x.rec))[0];
  if(cut)a.push({title:`다음 달 ${cut.name} 예산을 ${Math.round((1-cut.rec/cut.base)*100)}% 줄이는 것을 추천해요`,reason:cut.reason,amount:cut.base-cut.rec,amtLabel:'예상 절약',link:'assistant',score:(cut.base-cut.rec)*2});
  const SV=savingsStrategy(k).find(x=>/추가 저축|비상금 목표까지/.test(x.title));if(SV)a.push({...SV,score:(SV.amount||0)});
  {const DI=debtInfo(),A3=avg3(k),nk=shiftK(CURK,1),nd=DI.next3[1].v;if(DI.principal>0&&(DI.principal>=Math.max(A3.var,1)*.5||nd>=Math.max(A3.var,1)*.25))a.push({title:`남은 할부 ${won(DI.principal)} — ${kShort(nk)} 추가 소비를 줄여 주세요`,reason:`${kShort(nk)}에 카드 할부·대금 ${won(nd)}이 이미 예정돼 있어요. 새 할부 구매는 미루는 게 좋아요.`,amount:nd,amtLabel:`${kShort(nk)} 결제 예정`,link:'expense',score:Math.max(15000,nd)})}
  if(E_.un.length>=3)a.push({title:`평가하지 않은 소비 ${E_.un.length}건이 있어요`,reason:'👍/👎 한 번이면 다음 달 예산 추천이 더 정확해져요.',amount:null,link:'expense',score:5000});
  return a.sort((x,y)=>y.score-x.score).slice(0,5)}

/* ================= AI adapter =================
   provider 'claude' : this page's built-in Claude (sample capability) — no API key in the page.
   provider 'rules'  : local rule engine above (used when AI is off/unavailable — the mock).
   To move to an OpenAI backend later, replace aiAsk() with a fetch to your server route; prompts and validation stay. */
let SAMPLE;const aiState={busy:false,err:'',qa:[],ctl:null};
async function getSample(){if(SAMPLE!==undefined)return SAMPLE;try{SAMPLE=window.claude&&claude.use?await claude.use('sample'):null}catch(e){SAMPLE=null}return SAMPLE}
function aiContext(k){const P=buildPlan(k),T=wfTotals(CURK);
  return{analysisMonth:kLabel(k),planMonth:kLabel(P.nk),recentMonths:P.ks.map(x=>{const s=st(inMonth(x));return{month:x,income:s.in,fixed:s.fix,variable:s.var}}),
    fixedNextMonth:P.fixed,averageIncome:Math.round(P.income),
    topMerchantsVariableOnly:topPlaces(inMonth(k),5).map(q=>({place:q.p,amount:q.v,count:q.n})),
    categories:P.cats.map(x=>({id:x.id,name:x.name,avg3m:x.base,thisMonth:x.cur,regretAmount:x.bad,satisfiedAmount:x.good,ruleRecommendation:x.rule,isSavings:x.save})),
    oneOffExpenses:P.oo.map(e=>({category:catOf('var',e.cat).name,amount:e.amount})),
    cards:cards().map(c=>{const x=cardInfo(c,k);return{name:c.name,type:ctypeTxt(c),usedThisMonth:x.u,benefits:x.B.map(B=>({name:B.b.name,kind:B.b.kind,fixedAmount:B.b.amount,ratePercent:B.b.rate,monthlyCap:B.b.cap,minSpendPrevMonth:B.ms,prevMonthSpend:B.pu,appliesThisMonth:B.active,status:BST[B.s],usesThisMonth:B.mu,usesThisYear:B.yu,usageLimit:B.b.count,condition:B.b.cond,unknown:B.b.check}))}}),
    welfare:T.L.map(x=>({name:x.w.name,type:WK[x.w.kind],period:x.w.period,limit:x.w.limit,usedThisYear:x.usedY,appliedThisYear:x.appliedY,paidThisYear:x.paidY,remaining:x.left,notYetApplied:x.unapplied,status:WST[x.s],unknown:x.w.check})),
    satisfaction:evalSummary(k).brief,currentMonthBudget:gTotK(k),
    assets:(()=>{try{const M=assetModel();return{note:'지금 보유한 Stock. 투자자산은 최근 거래일 종가 기준(실시간 아님). 종목 매수·매도 추천, 매수 적기, 목표 주가 예측, 수익 보장 표현, 가격 생성 금지',priceDate:invSummary(M).priceDate||null,prevTradingDayInvestmentChange:(()=>{const I=invSummary(M);return I.hasDay?Math.round(I.day):null})(),availableCash:M.g.cash,totalAssets:M.total,netWorth:M.net,liabilities:M.liab,savings:M.g.sav,investments:M.g.inv,investmentShare:M.total?Math.round(M.g.inv/M.total*100):null,emergencyFund:emergencyBal(CURK),staleAccounts:M.stale.map(b=>b.name),unlinkedTransactions:M.unl.length}}catch(e){return null}})(),
    cashflow:(()=>{const cf=cashFlow(CURK),DI=debtInfo(),nk=shiftK(CURK,1);return{note:'소비 기준(구매일·전체 금액)과 출금 기준(카드대금 결제일)을 구분. 카드대금은 이미 소비로 집계된 금액의 상환이므로 소비에 다시 더하지 말 것',thisMonthNewSpend:cf.spend,thisMonthActualOutflow:cf.out,thisMonthPendingCardBills:cf.pending,thisMonthAvailable:cf.avail,nextMonthCardBills:cardBills(nk).reduce((t,b)=>t+b.exp,0),installmentRemainingPrincipal:DI.principal,installmentFees:DI.fees,next3MonthsDue:DI.next3.map(x=>({month:x.k,amount:x.v}))}})(),
    savings:{note:'저축은 지출이 아니며 지출 합계에 포함되지 않음',recentMonths:P.ks.map(x=>{const s=st(inMonth(x));return{month:x,saving:s.sav,savingRatePercent:rateOf(s.sav,s.in)}}),avgMonthly:P.savAvg,ruleSuggestedExtra:P.extra,emergencyGoal:S.goal.emergency,emergencyBalance:emergencyBal(k),accounts:savAccts().filter(a=>!a.hidden).map(a=>{const x=accStat(a,k);return{name:a.name,type:SAVK[a.kind],cycle:a.cycle==='fixed'?'고정':'비정기',thisMonth:x.month,thisYear:x.year,monthlyAvg:x.avg,goal:a.goal}})}}}
const AI_RULES=`규칙:
- 카드 할부·카드대금은 이미 구매일에 소비로 잡혀 있어요. 카테고리 분석은 소비 기준, 월 현금흐름은 cashflow(출금 기준)로 따로 설명하고 둘을 합치지 마세요.
- 가맹점 순위(topMerchantsVariableOnly)는 변동지출만 모은 거예요. 월세·보험·통신비 같은 고정지출과 카드대금·이체는 들어 있지 않아요.
- 최근 3개월 평균(avg3m)을 기본값으로, 일회성 고액 지출은 평균에서 이미 분리돼 있어요.
- 고정비는 유지. 아쉬운 소비(regretAmount)가 많은 카테고리는 감축 후보, 만족 소비가 많은 카테고리는 무조건 줄이지 마세요. 저축·투자(isSavings) 항목은 줄이지 마세요.
- 카드 실적을 채우려고 불필요한 소비를 권하지 마세요. 추가 소비가 예상 혜택보다 크면 실적 달성을 권하지 마세요.
- 사용할 수 있는 회사 복지가 있으면 개인 지출보다 먼저 쓰도록 권하세요. 월 한도와 연 한도, 월간·연간 횟수를 구분하세요.
- unknown/null 로 표시된 한도나 조건은 절대 추정하지 말고 '확인 필요'라고 쓰고 needsCheck를 true로 하세요.
- 저축(savings)은 지출이 아니에요. '지출 줄이기'와 '저축·투자 늘리기'를 구분해서 제안하세요. 무리한 저축은 권하지 마세요.
- 금액은 원 단위 정수. 문장은 한국어로 짧게(40자 안팎). 입력에 없는 사실을 만들지 마세요.`;
async function aiAsk(prompt,opts){const s=await getSample();if(!s)throw{code:'unavailable'};return s.json(prompt,opts)}
const clip=(v,n=90)=>String(v??'').slice(0,n);
const vItems=a=>(Array.isArray(a)?a:[]).slice(0,5).map(x=>({title:clip(x.title,80),reason:clip(x.reason,140),amount:Number.isFinite(+x.amount)&&+x.amount>0?Math.round(+x.amount):null,check:!!x.needsCheck,link:['welfare','cards','expense','assistant','savings'].includes(x.page)?x.page:'assistant'})).filter(x=>x.title);
async function runAiPlan(){const k=mkey(),ctx=aiContext(k);if(aiState.busy)return;aiState.busy=true;aiState.err='';render(true);
  const prompt=`너는 개인 금융 플래너야. 아래 데이터만 근거로 ${ctx.planMonth} 소비 계획을 세워줘.\n${AI_RULES}\n\n반드시 이 형식의 JSON 하나만 답해:\n{"summary":"한 줄 요약","categoryBudgets":[{"id":"입력 categories의 id","category":"이름","recommendedAmount":0,"reason":"짧은 근거"}],"cardRecommendations":[{"title":"","reason":"","amount":0,"needsCheck":false}],"welfareRecommendations":[{"title":"","reason":"","amount":0,"needsCheck":false}],"savingsRecommendations":[{"title":"","reason":"","amount":0,"needsCheck":false}],"actionItems":[{"title":"","reason":"","amount":0,"needsCheck":false,"page":"welfare|cards|expense|assistant"}]}\n\n데이터:\n${JSON.stringify(ctx)}`;
  try{const r=await aiAsk(prompt,{modelTier:'default',cache:false});if(!r||typeof r!=='object')throw{code:'invalid_json'};
    const ids=new Set(S.cats.var.map(c=>c.id)),P=buildPlan(k),cats={};for(const x of(Array.isArray(r.categoryBudgets)?r.categoryBudgets:[])){const id=String(x.id);if(!ids.has(id)||!Number.isFinite(+x.recommendedAmount))continue;const b=(P.cats.find(c=>c.id===id)||{base:0}).base;cats[id]={amt:Math.min(r1k(+x.recommendedAmount),r1k(b*2+100000)),reason:clip(x.reason,80)}}
    const m=mo(k);m.ai.ext={at:Date.now(),summary:clip(r.summary,120),cats,cards:vItems(r.cardRecommendations),welfare:vItems(r.welfareRecommendations),savings:vItems(r.savingsRecommendations),actions:vItems(r.actionItems)};m.ai.mode='base';m.ai.draft={};saveMonth(k,true);toast('AI 분석을 반영했어요. 합계는 앱에서 다시 계산했어요.')}
  catch(e){aiState.err=aiErr(e)}finally{aiState.busy=false;render(true)}}
function aiErr(e){const c=e&&e.code;return c==='not_granted'||c==='sampling_disabled'||c==='unavailable'||c==='capability_disabled'?'AI를 사용할 수 없어 기본 분석을 보여드려요.':c==='rate_limited'?'AI 사용량이 많아요. 잠시 후 다시 시도해 주세요. 지금은 기본 분석을 보여드려요.':c==='invalid_json'?'AI 응답 형식이 맞지 않아 기본 분석을 유지했어요. 다시 시도해 주세요.':c==='cancelled'?'':'AI 응답이 지연되거나 오류가 났어요. 기본 분석을 보여드려요.'}
const QUICK=[['cut','다음 달 어디서 줄이면 좋을까?'],['sav','저축을 더 늘릴 수 있을까?'],['card','어떤 카드를 우선 사용해야 할까?'],['wf','아직 못 받은 회사 복지가 있어?'],['worth','카드 실적을 채우는 것이 이득일까?'],['regret','이번 달 가장 아쉬운 소비는 뭐야?'],['safe','다음 달 예산을 보수적으로 다시 짜줘.']];
function localAnswer(id,k){const P=buildPlan(k);
  if(id==='cut'){const c=P.cats.filter(x=>!x.save).map(x=>({...x,d:x.base-x.rule})).filter(x=>x.d>0).sort((a,b)=>b.d-a.d).slice(0,3);return c.length?c.map(x=>`${x.name}: 평균 ${won(x.base)} → ${won(x.rule)} (${x.reason})`):['아쉬운 소비로 표시된 항목이 적어서 크게 줄일 카테고리가 없어요. 👎 표시를 하면 더 정확해져요.']}
  if(id==='card'||id==='worth'){const C=cardStrategy(k).filter(x=>id==='card'?x.tone==='ok'||x.title.startsWith('결제별'):x.tone==='warn'||x.title.includes('실적까지'));return C.length?C.slice(0,4).map(x=>`${x.title} — ${x.reason}`):['등록된 카드 혜택 정보가 없어요. 카드 혜택 페이지에서 카드를 등록해 주세요.']}
  if(id==='wf'){const W=welfareStrategy(k).filter(x=>x.amount);return W.length?W.slice(0,4).map(x=>`${x.title} — ${x.reason}`):['지금 바로 신청할 복지는 없어요.']}
  if(id==='sav'){const V=savingsStrategy(k);return V.slice(0,4).map(x=>`${x.title} — ${x.reason}`)}
  if(id==='regret'){const b=evalSummary(k).b.sort((x,y)=>y.amount-x.amount).slice(0,3);return b.length?b.map(e=>`${e.place||catOf(e.type,e.cat).name} ${won(e.amount)}${e.tags.length?` (${e.tags.join(', ')})`:''}`):['이번 달 아쉬운 소비로 표시된 거래가 없어요.']}
  if(id==='safe'){return[`'더 절약하기' 기준으로 바꿨어요. 권장 총지출 ${won(P.total)}, 예상 절약 ${won(P.savings)}.`,'만족 소비가 많은 카테고리는 그대로 두었어요.']}
  return[]}
async function askQuick(id,text){const k=mkey(),q=text||(QUICK.find(x=>x[0]===id)||[])[1];if(!q)return;if(id==='safe'){const m=mo(k);m.ai.mode='save';m.ai.draft={};saveMonth(k)}
  const entry={q,answer:localAnswer(id,k),src:'rules',busy:S.aiOn};aiState.qa.unshift(entry);aiState.qa=aiState.qa.slice(0,6);render(true);if(!S.aiOn)return;
  try{const r=await aiAsk(`너는 개인 금융 비서야. 아래 데이터만 근거로 질문에 답해.\n${AI_RULES}\n\n질문: ${q}\n\n반드시 {"answer":["짧은 문장 2~4개"],"actions":[{"title":"","reason":"","amount":0,"needsCheck":false,"page":"welfare|cards|expense|assistant"}]} 형식의 JSON만 답해.\n\n데이터:\n${JSON.stringify(aiContext(k))}`,text?{modelTier:'quick',cache:false}:{modelTier:'quick'});
    const ans=(Array.isArray(r&&r.answer)?r.answer:[]).slice(0,4).map(x=>clip(x,160)).filter(Boolean);if(ans.length){entry.answer=ans;entry.actions=vItems(r.actions);entry.src='ai'}}
  catch(e){entry.note=aiErr(e)}finally{entry.busy=false;render(true)}}

/* ================= 주간 계획 (월간 계획을 주 단위로 나눔, 변동지출 기준) ================= */
function weekBounds(d){const ws=S.weekStart??1,x=new Date(d.getFullYear(),d.getMonth(),d.getDate()),diff=(x.getDay()-ws+7)%7,a=new Date(x);a.setDate(x.getDate()-diff);const b=new Date(a);b.setDate(a.getDate()+6);return[a,b]}
function monthBaseVar(k){return varBaseK(k)}
function weekPlan(k){k=k||CURK;const N=daysOf(k),ms=new Date(kY(k),kM(k),1),me=new Date(kY(k),kM(k),N),B=monthBaseVar(k),daily=B.v/N,es=inMonth(k).filter(e=>e.type==='var'),W=[];
  for(let s=weekBounds(ms)[0];s<=me;s=new Date(s.getFullYear(),s.getMonth(),s.getDate()+7)){const e=new Date(s.getFullYear(),s.getMonth(),s.getDate()+6),a=s<ms?ms:s,b=e>me?me:e,days=b.getDate()-a.getDate()+1,spent=sum(es.filter(x=>x.date>=ymd(a)&&x.date<=ymd(b)));
    W.push({a,b,days,budget:weeklyOf(k)>0?weeklyOf(k)*days/7:daily*days,spent,cur:k===CURK&&TODAY>=ymd(a)&&TODAY<=ymd(b),past:ymd(b)<TODAY})}
  const cw=W.find(w=>w.cur)||null;let msg='',tone='ok';
  if(cw){const left=Math.max(1,Math.round((cw.b-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5)+1),rem=cw.budget-cw.spent;cw.rem=rem;cw.left=left;cw.perDay=rem/left;
    if(rem<0){tone='warn';msg=`이번 주 예상보다 ${won(-rem)}을 더 썼어요. 다음 주 예산 조정이 필요할 수 있어요.`}
    else if(cw.perDay<daily*.7){tone='tight';msg=`오늘은 조금 아껴 쓰는 게 좋겠어요. 남은 ${left}일 동안 하루 ${won(cw.perDay)}이에요.`}
    else msg=`이번 주는 여유 있어요. 하루 ${won(cw.perDay)}까지 써도 괜찮아요.`}
  const spentM=sum(es),restDays=k===CURK?N-now.getDate()+1:0,nextW=restDays>0?Math.max(0,(B.v-spentM)/restDays*7):0;
  const cats=S.cats.var.filter(c=>!c.off).map(c=>{const l=limOf('var',c.id,k);if(!l||!cw)return null;const wb=l*cw.days/N,sp=sum(es.filter(x=>x.cat===c.id&&x.date>=ymd(cw.a)&&x.date<=ymd(cw.b)));return{c,wb,sp}}).filter(Boolean).sort((a,b)=>b.sp-a.sp).slice(0,6);
  return{k,base:B.v,src:B.src,daily,W,cw,msg,tone,spentM,nextW,cats}}
