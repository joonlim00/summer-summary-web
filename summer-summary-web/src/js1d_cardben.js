
/* ================= 카드 · 카드 혜택: 목적별 검증 스키마와 저장 =================
   원인이었던 구조: 카드 정보와 혜택 입력칸이 한 폼(#cardF)에 있었고, 혜택의 '혜택명' 입력칸도 name="name"이었다.
   혜택이 하나라도 있으면 form.elements.name 이 여러 칸 묶음(RadioNodeList)이 되어 .value 가 '' → '카드명을 입력해 주세요.'가 떴다.
   지금 구조: 카드 정보 폼과 혜택 폼을 분리하고, 혜택은 부모 카드의 cardId 로만 연결한다. 카드명은 혜택 저장에 필요하지 않다.
   (이 앱은 별도 서버가 없고 계정별 저장소에 바로 쓴다. 아래 함수들이 서버 API 역할 — 요청 검증 후 저장 — 을 한다.) */
const CE={noId:'혜택을 추가할 카드를 찾을 수 없습니다.',missing:'선택한 카드가 존재하지 않습니다. 카드 목록을 새로고침해 주세요.',noName:'혜택명을 입력해 주세요.',noValue:'할인 금액 또는 할인율을 입력해 주세요.',save:'혜택을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.',added:'카드 혜택이 추가되었습니다.',updated:'카드 혜택을 수정했어요.',cardName:'카드명을 입력해 주세요.',noBen:'수정할 혜택을 찾을 수 없습니다. 카드 상세를 다시 열어 주세요.'};
const BKIND={fixed:'정액 할인',percent:'할인율',rate:'캐시백',point:'포인트 적립',member:'멤버십',free:'무료 서비스',other:'기타'};
/* 혜택 유형별로 필요한 값: 'amount' 금액 / 'rate' 비율 / 'either' 둘 중 하나 / null 없어도 저장 */
const BNEED={fixed:'amount',percent:'rate',rate:'either',point:'either',member:null,free:null,other:null};
const findCard=(S_,id)=>S_.pays.find(p=>p.id===id&&p.kind==='card')||null;
function createCardSchema(d){if(!String(d.name||'').trim())return CE.cardName;return null}
function updateCardSchema(S_,d){if(!d.id||!findCard(S_,d.id))return CE.missing;return createCardSchema(d)}
function createCardBenefitSchema(S_,p){if(!p||!p.cardId)return CE.noId;if(!findCard(S_,p.cardId))return CE.missing;if(!String(p.benefitName||'').trim())return CE.noName;
  const need=BNEED[p.benefitType]??null,a=p.discountAmount,r=p.discountRate;if(need==='amount'&&!(a>0))return CE.noValue;if(need==='rate'&&!(r>0))return CE.noValue;if(need==='either'&&!(a>0)&&!(r>0))return CE.noValue;return null}
function updateCardBenefitSchema(S_,p){const e=createCardBenefitSchema(S_,p);if(e)return e;if(!p.benefitId||!findCard(S_,p.cardId).benefits.some(b=>b.id===p.benefitId))return CE.noBen;return null}
const sameBen=(a,b)=>String(a||'').replace(/\s+/g,'').toLowerCase()===String(b||'').replace(/\s+/g,'').toLowerCase();
/* payload → 저장된 혜택(normBen). 카드명·카드사·카드 종류는 받지 않는다(부모 카드에서 읽는다). */
function benFromPayload(p){const lim=p.limitType;return normBen({id:p.benefitId,name:String(p.benefitName).trim(),kind:p.benefitType,amount:p.discountAmount??null,rate:p.discountRate??null,minSpend:p.performanceRequirement??null,
  cap:lim==='monthly'?p.monthlyLimit??null:lim==='yearly'?p.yearlyLimit??null:lim==='daily'?p.dailyLimit??null:lim==='peruse'?p.perUseLimit??null:null,capPer:{yearly:'year',daily:'day',peruse:'once'}[lim]||'month',count:p.count&&p.count.n>0?p.count:null,cond:p.conditions||'',match:p.match||'',channel:p.channel||'',
  check:[...new Set([...(p.checks||[]),...(lim==='unknown'?['한도']:[])])]})}
/* 혜택 저장(추가·수정 공용). 같은 benefitId로 다시 들어오면 같은 레코드를 덮어써서 중복이 생기지 않는다(idempotency). */
function upsertBenefit(S_,p,mode){const err=mode==='update'?updateCardBenefitSchema(S_,p):createCardBenefitSchema(S_,p);if(err)return{err};
  const card=findCard(S_,p.cardId),b=benFromPayload({...p,benefitId:p.benefitId||'b'+uid8()}),exists=card.benefits.some(x=>x.id===b.id);
  if(mode!=='update'&&!exists&&!p.allowDup){const dup=card.benefits.find(x=>sameBen(x.name,b.name));if(dup)return{dup,card}}
  const nc={...card,benefits:exists?card.benefits.map(x=>x.id===b.id?b:x):[...card.benefits,b]};
  return{S:{...S_,pays:S_.pays.map(x=>x.id===card.id?nc:x)},card:nc,benefit:b,created:!exists}}
function removeBenefit(S_,cardId,benefitId){const card=findCard(S_,cardId);if(!card)return{err:CE.missing};if(!card.benefits.some(b=>b.id===benefitId))return{err:CE.noBen};
  const nc={...card,benefits:card.benefits.filter(b=>b.id!==benefitId)};return{S:{...S_,pays:S_.pays.map(x=>x.id===cardId?nc:x)},card:nc}}
/* 카드 데이터 점검: 이름 없는 카드, 이름이 같은 카드, 같은 혜택 중복, 오타로 보이는 카드명 */
function cardDataCheck(S_){const C=S_.pays.filter(p=>p.kind==='card'),out=[],nm=s=>String(s||'').replace(/\s+/g,'').toLowerCase();
  for(const c of C)if(!String(c.name).trim())out.push({t:'noName',id:c.id,msg:'이름이 없는 카드가 있어요'});
  for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++)if(nm(C[i].name)===nm(C[j].name))out.push({t:'dupCard',id:C[j].id,to:C[i].id,msg:`같은 이름의 카드가 두 개 있어요: ${C[i].name}`});
  for(const c of C){const seen={};for(const b of c.benefits){const k=nm(b.name);if(seen[k])out.push({t:'dupBen',id:c.id,msg:`${c.name}에 같은 이름의 혜택이 두 개 있어요: ${b.name}`});seen[k]=1}}
    return out}

/* ================= 테스트 (가상 데이터) ================= */
function cardBenTests(){const R=[],T=(n,c)=>R.push({name:n,ok:!!c});
  const base={...S,pays:[normPay({id:'cS',name:'테스트 카드 S',kind:'card',ctype:'credit',benefits:[]}),normPay({id:'cH',name:'테스트 카드 H',kind:'card',ctype:'check',benefits:[{id:'mv',name:'영화 할인',kind:'fixed',amount:5000,minSpend:100000}]}),normPay({id:'cK',name:'테스트 카드 K',kind:'card',benefits:[]})]};
  try{const p={cardId:'cS',benefitName:'커피 할인',benefitType:'fixed',discountAmount:2000,performanceRequirement:300000,limitType:'monthly',monthlyLimit:10000,conditions:'커피 전문점'};
    let r=upsertBenefit(base,p,'create');T('테스트 카드 S에 혜택 추가 — 카드명 오류 없이 저장',!r.err&&r.card.benefits.length===1);
    T('카드명 없이 cardId만으로 올바른 카드에 연결',r.S.pays.find(x=>x.id==='cS').benefits[0].name==='커피 할인'&&!('cardName' in p));
    const r3=upsertBenefit(r.S,{cardId:'cH',benefitName:'영화 예매',benefitType:'percent',discountRate:10,limitType:'unknown'},'create');T('카드 H 혜택이 카드 S에 섞이지 않음',r3.S.pays.find(x=>x.id==='cS').benefits.length===1&&r3.S.pays.find(x=>x.id==='cH').benefits.length===2);
    const r4=upsertBenefit(r3.S,{cardId:'cK',benefitName:'편의점 캐시백',benefitType:'rate',discountRate:1},'create');T('카드 K에 추가해도 카드가 새로 생기지 않음',r4.S.pays.filter(x=>x.kind==='card').length===3);
    T('cardId 없으면 "혜택을 추가할 카드를 찾을 수 없습니다."',upsertBenefit(base,{benefitName:'x',benefitType:'other'},'create').err===CE.noId);
    T('없는 카드면 "선택한 카드가 존재하지 않습니다…"',upsertBenefit(base,{cardId:'nope',benefitName:'x',benefitType:'other'},'create').err===CE.missing);
    T('혜택명이 비면 "혜택명을 입력해 주세요."',upsertBenefit(base,{cardId:'cS',benefitName:' ',benefitType:'other'},'create').err===CE.noName);
    T('정액 할인에 금액이 없으면 "할인 금액 또는 할인율을 입력해 주세요."',upsertBenefit(base,{cardId:'cS',benefitName:'a',benefitType:'fixed'},'create').err===CE.noValue);
    T('멤버십·무료 서비스는 금액 없이도 저장',!upsertBenefit(base,{cardId:'cS',benefitName:'라운지',benefitType:'free',count:{n:2,per:'year'}},'create').err);
    const once={...p,benefitId:'bFixed'},a1=upsertBenefit(base,once,'create'),a2=upsertBenefit(a1.S,once,'create');T('같은 요청을 두 번 보내도 혜택은 한 건 (같은 benefitId)',a2.S.pays.find(x=>x.id==='cS').benefits.length===1);
    T('같은 이름 혜택은 바로 추가하지 않고 선택을 물어봄',!!upsertBenefit(r.S,{cardId:'cS',benefitName:'커피 할인',benefitType:'fixed',discountAmount:1000},'create').dup);
    const bid=r.benefit.id,u=upsertBenefit(r.S,{...p,benefitId:bid,discountAmount:3000},'update');T('혜택 수정은 카드명 없이 같은 카드·같은 혜택에 반영',!u.err&&u.S.pays.find(x=>x.id==='cS').benefits[0].amount===3000&&u.S.pays.find(x=>x.id==='cH').benefits.length===1);
    const d=removeBenefit(r3.S,'cH','mv');T('혜택 삭제는 그 혜택만 지우고 카드와 다른 혜택은 유지',d.S.pays.some(x=>x.id==='cH')&&d.card.benefits.length===1&&d.card.benefits[0].name==='영화 예매');
    const ren={...r.S,pays:r.S.pays.map(x=>x.id==='cS'?{...x,name:'테스트 카드 S2'}:x)};T('카드 이름을 바꿔도 혜택 연결 유지 (cardId 기준)',findCard(ren,'cS').benefits[0].id===bid);
    const keep=S;S=r4.S;try{const info=cardInfo(findCard(S,'cS'),CURK);T('추가한 혜택이 카드 실적 계산에 반영',info.B.some(B=>B.b.name==='커피 할인'))}finally{S=keep}
  }catch(e){T('테스트 실행 오류: '+e,false)}return R}
