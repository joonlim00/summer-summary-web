/* ================= entry sheet ================= */
const dlg=$('#sheet');let sh={type:'var',cat:'',pay:'',pm:'',id:null,allC:false,feel:''};
const lastOf=t=>[...all()].filter(e=>e.type===t).sort((a,b)=>b.at-a.at)[0];
const freq=(f,t)=>{const c={},cut=ymd(new Date(now-1000*60*60*24*120));for(const e of all())if(e.type===t&&e.date>=cut)c[e[f]]=(c[e[f]]||0)+1;return c};
const payList=t=>payChoices(t,true);
const catList=t=>t==='sav'?S.cats.sav.filter(a=>!a.hidden&&!a.off):S.cats[t].filter(c=>!c.off);
/* calculator: keyboard only. Allowed: digits . + - * / ( ). Parsed by a small recursive-descent parser (no eval). */
const CERR='계산할 수 없는 수식입니다';
function calc(expr){const x=String(expr).replace(/[,\s]/g,'');if(!x)return null;if(!/^[\d.+\-*/()]+$/.test(x))throw CERR;let i=0;const pk=()=>x[i];
  const numb=()=>{const m=/^\d+(\.\d+)?/.exec(x.slice(i));if(!m)throw CERR;i+=m[0].length;return+m[0]};
  const fac=()=>{if(pk()==='('){i++;const v=ex();if(pk()!==')')throw CERR;i++;return v}if(pk()==='-'){i++;return-fac()}return numb()};
  const term=()=>{let v=fac();while(pk()==='*'||pk()==='/'){const o=x[i++],b=fac();if(o==='/'&&b===0)throw CERR;v=o==='*'?v*b:v/b}return v};
  const ex=()=>{let v=term();while(pk()==='+'||pk()==='-'){const o=x[i++],b=term();v=o==='+'?v+b:v-b}return v};
  const v=ex();if(i!==x.length)throw CERR;const r=Math.round(v);if(!Number.isFinite(r)||r<0)throw CERR;return r}
const hasOp=v=>/[+\-*/()]/.test(String(v));
function calcPreview(bad){const v=$('#sAmt').value,o=$('#sCalc');if(bad){o.textContent='숫자와 + - * / ( ) 만 입력할 수 있어요';o.classList.add('neg');return}try{const r=calc(v);o.textContent=r===null?'':hasOp(v)?`Enter를 누르면 = ${won(r)}`:won(r);o.classList.remove('neg')}catch(e){o.textContent=hasOp(v)&&/[+\-*/(]$/.test(v.trim())?'수식을 이어서 입력하세요':String(e);o.classList.toggle('neg',!/[+\-*/(]$/.test(v.trim()))}}
function calcCommit(){try{const r=calc($('#sAmt').value);if(r!==null)$('#sAmt').value=fmtN(r);calcPreview();return true}catch(e){const o=$('#sCalc');o.textContent=CERR;o.classList.add('neg');return false}}
function openSheet(o={}){const e=o.entry;sh.id=e?e.id:null;sh.inst=e&&e.inst?{...e.inst,mode:e.inst.m>1?'n':'1',touched:true,firstEdited:true,feeT:e.inst.fee?'1':'0'}:null;sh.allC=true;sh.feel=e?e.feel:'';sh.preCat=o.cat||'';
  $('#sDate').value=e?e.date:(o.date||TODAY);$('#sAmt').value=e?fmtN(e.amount):'';$('#sPlace').value=e?e.place:'';$('#sEx').checked=!!(e&&e.ex);
  $('#sTitle').textContent=e?'내역 수정':'기록하기';$('#sDel').hidden=!e;$('#sMore').hidden=!!e;
  setType(e?e.type:(o.type||lsGet('gagyebu-type')||'var'),e);calcPreview();
  $('#placeDL').innerHTML=[...new Set(all().map(x=>x.place).filter(Boolean))].slice(-200).map(p=>`<option value="${esc(p)}">`).join('');
  if($('#drawer').open)$('#drawer').close();if(dlg.open)mgLeave('sheet');if(!dlg.open)dlg.showModal();mgOpen('sheet');if(!e)setTimeout(()=>$('#sAmt').focus(),60)}
function setType(t,e){if(!TY[t])t='var';sh.type=t;sh.allP=false;const l=lastOf(t),cl=catList(t);sh.cat=e?e.cat:sh.preCat&&cl.some(c=>c.id===sh.preCat)?sh.preCat:(l&&cl.some(c=>c.id===l.cat)?l.cat:'');sh.preCat='';const pl=payChoices(t,false),df=S.payDef&&S.payDef[t];sh.pay=e?e.pay:(df&&pl.some(p=>p.id===df)?df:l&&pl.some(p=>p.id===l.pay)?l.pay:(pl[0]||{}).id||'');sh.pm=e&&isExp(e)?pmOf(e):pmByPay(S.pays.find(p=>p.id===sh.pay),l&&l.type===t?pmOf(l):'');drawSheet()}
function drawSheet(){const t=sh.type;$$('#sType button').forEach(b=>{const on=b.dataset.ty===t;b.setAttribute('aria-pressed',on);b.style.background=on?TY[t].c:''});
  const fc=freq('cat',t),cs=[...catList(t)].sort((a,b)=>(fc[b.id]||0)-(fc[a.id]||0));let vc=cs;if(sh.cat&&!vc.some(c=>c.id===sh.cat)){const c=cs.find(c=>c.id===sh.cat);if(c)vc=[...vc,c]}
  $('#sCats').innerHTML=vc.map(c=>`<button type="button" data-sc="${esc(c.id)}" aria-pressed="${c.id===sh.cat}">${esc(c.name)}</button>`).join('')+(cs.length>vc.length?`<button type="button" data-allc>더보기 +${cs.length-vc.length}</button>`:'');
  const ex_=t==='var'||t==='fix',[main,more]=pmSplit(t),cur=S.pays.find(p=>p.id===sh.pay),vis=sh.allP?[...main,...more]:[...main,...(cur&&!main.includes(cur)?[cur]:[])];$('#sPays').innerHTML=vis.map(p=>`<button type="button" data-sp="${esc(p.id)}" aria-pressed="${p.id===sh.pay}">${p.color?`<i class="pdot" style="background:${p.color}"></i>`:''}${esc(p.name)}${ex_?pkMark(p):''}</button>`).join('')+(!sh.allP&&more.filter(p=>p!==cur).length?`<button type="button" data-allp>더보기 +${more.filter(p=>p!==cur).length}</button>`:'')+(sh.id&&cur&&needsPay({type:t,pay:sh.pay})?`<p class="note" style="flex-basis:100%;margin:4px 0 0">결제수단을 확인해 주세요${(all().find(x=>x.id===sh.id)||{}).payWas?` · 정리 전 값: ${esc((all().find(x=>x.id===sh.id)||{}).payWas)}`:''}</p>`:'');
  $('#sPayL').textContent=t==='in'?'수령수단':t==='sav'?'출금 계좌':'결제수단';$('#sPlaceL').textContent=t==='in'||t==='sav'?'메모':'사용처';$('#sCatL').textContent=t==='sav'?'입금 대상 (저축 상품)':'카테고리';$('#sExRow').hidden=payOf(sh.pay).kind!=='card'||sh.pm!=='card'||!(t==='var'||t==='fix');drawPm();$('#sFeelW').hidden=!(t==='var'||t==='fix');
  $$('#sFeel button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.fe===sh.feel));
  const seen=new Set(),rec=[];for(const e of [...all()].filter(e=>e.type===t&&e.place).sort((a,b)=>b.at-a.at)){if(seen.has(e.place))continue;seen.add(e.place);rec.push(e);if(rec.length>=6)break}
  $('#sRecent').innerHTML=rec.length&&!sh.id?rec.map(e=>`<button type="button" class="rp" data-rp="${esc(e.id)}">${esc(e.place)}<small>${esc(catOf(t,e.cat).name)}</small></button>`).join(''):'';dateChips();drawInst()}
/* 결제 방식 구분: 카드 결제면 카드·간편결제를 앞에, 계좌 자동이체·계좌이체면 계좌·현금을 앞에 보인다(나머지는 '더보기') */
function pmSplit(t){const main0=payChoices(t,false),all_=payChoices(t,true);if(!(t==='var'||t==='fix'))return[main0,all_.filter(p=>!main0.includes(p))];
  const fit=pmFit(sh.pm),main=[...main0.filter(fit),...(sh.pm==='card'?[]:all_.filter(p=>!main0.includes(p)&&fit(p)))];return[main,all_.filter(p=>!main.includes(p))]}
/* 같은 은행 이름의 계좌·카드가 함께 있으면 칩에 종류를 작게 붙인다 (계좌·현금은 항상) */
function pkMark(p){if(p.kind==='bank')return'<small class="pk">계좌</small>';if(p.kind==='other')return'<small class="pk">현금</small>';const k=typeof cardKey==='function'?cardKey(p.name):'';return k&&S.pays.some(q=>q!==p&&!q.off&&!isCardLike(q)&&cardKey(q.name)===k)?'<small class="pk">카드</small>':''}
/* 카드 결제: 카드·간편결제 / 계좌 자동이체: 계좌 / 계좌이체·현금: 계좌·현금 */
const pmFit=v=>v==='card'?isCardLike:v==='auto'?p=>!!p&&p.kind==='bank':p=>!!p&&!isCardLike(p);
function pmPick(v){if(!PMN[v])return;sh.pm=v;const t=sh.type,cur=S.pays.find(p=>p.id===sh.pay),fit=pmFit(v);
  if(!cur||!fit(cur)){const [main]=pmSplit(t),df=S.pays.find(p=>p.id===(S.payDef||{})[t]),acct=cur&&cur.acct&&S.pays.find(p=>p.id===cur.acct&&!p.off);
    const nx=(v!=='card'&&acct)||(df&&fit(df)&&!df.off?df:null)||main.find(fit)||payChoices(t,true).find(fit);if(nx)sh.pay=nx.id}
  sh.allP=false;drawSheet()}
function drawPm(){const t=sh.type,on=t==='var'||t==='fix',w=$('#sPm'),h=$('#sPmHint');if(!w)return;w.hidden=!on;if(h)h.hidden=!on;if(!on)return;
  $$('#sPm button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pm===sh.pm));const p=S.pays.find(x=>x.id===sh.pay);if(!h)return;
  if(!p){h.textContent=sh.pm==='card'?'카드를 골라 주세요. 없으면 [수단 관리]에서 추가할 수 있어요.':'출금할 계좌를 골라 주세요. 없으면 [수단 관리]에서 추가할 수 있어요.';return}
  if(sh.pm==='card'){const a=p.acct&&S.pays.find(x=>x.id===p.acct);h.textContent=isCardLike(p)?`카드 실적·혜택에 반영돼요${p.kind==='card'&&a?` · 결제 계좌 ${a.name}`:''}`:'';return}
  const a=p.kind==='bank'?p:p.link&&S.pays.find(x=>x.id===p.link);h.textContent=p.kind==='other'&&!a?'현금 지출로 기록돼요 · 카드 실적에는 들어가지 않아요':`${a?a.name+'에서':'계좌에서'} ${sh.pm==='auto'?'자동이체로 ':''}바로 출금돼요 · 카드 실적에는 들어가지 않아요`}
function dateChips(){const v=$('#sDate').value,y=ymd(new Date(now-864e5));$$('[data-qd]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.qd==='0'?TODAY:y)===v))}
async function saveSheet(more){let amount=0;try{amount=calc($('#sAmt').value)||0}catch(er){toast(CERR);const o=$('#sCalc');o.textContent=CERR;o.classList.add('neg');$('#sAmt').focus();return}const date=$('#sDate').value;
  if(!amount){toast('금액을 입력해 주세요.');$('#sAmt').focus();return}if(!sh.cat){toast('카테고리를 골라 주세요.');return}if(!date){toast('날짜를 골라 주세요.');return}
  const old=sh.id&&all().find(x=>x.id===sh.id),keep=old&&!demo,e={id:keep?sh.id:'e'+uid8(),date,type:sh.type,cat:sh.cat,pay:sh.pay,place:$('#sPlace').value.trim(),amount,ex:$('#sEx').checked&&payOf(sh.pay).kind==='card'&&sh.pm==='card'&&(sh.type==='var'||sh.type==='fix'),...(sh.type==='var'||sh.type==='fix')&&sh.pm?{pm:sh.pm}:{},feel:sh.type==='var'||sh.type==='fix'?sh.feel:'',tags:old&&old.feel===sh.feel?old.tags:[],at:keep?old.at:Date.now()};{const r=instFromSheet(amount,date,old);if(r&&r.err){toast(r.err);return}if(r)e.inst=r}
  if(old&&demo)D=D.filter(x=>x!==old);lsSet('gagyebu-type',sh.type);if(date.slice(0,7)!==mkey()){Y=+date.slice(0,4);M=+date.slice(5,7)-1}sel=date;
  mgSaved('sheet');
  if(more){$('#sAmt').value='';calcPreview();$('#sPlace').value='';$('#sEx').checked=false;sh.feel='';$('#sAmt').focus()}else dlg.close();
  try{await putEntry(e);drawSheet();render(true);toast(old?'수정했어요.':`${TY[e.type].n} ${won(amount)} 저장했어요.`)}catch(err){fail(err)}}
$('#sForm').addEventListener('submit',ev=>{ev.preventDefault();saveSheet(false)});
$('#sMore').onclick=()=>saveSheet(true);$('#sClose').onclick=()=>guardClose(dlg);
dlg.addEventListener('click',ev=>{if(ev.target===dlg){if(MG.sheet.down===dlg)guardClose(dlg,'backdrop');return}const b=ev.target.closest('button');if(!b)return;
  if(b.dataset.ty)setType(b.dataset.ty);else if(b.dataset.sc){sh.cat=b.dataset.sc;drawSheet()}else if(b.dataset.sp){sh.pay=b.dataset.sp;sh.pm=pmByPay(S.pays.find(p=>p.id===sh.pay),sh.pm);drawSheet()}else if(b.dataset.pm){pmPick(b.dataset.pm)}else if(b.hasAttribute('data-allc')){sh.allC=true;drawSheet()}else if(b.hasAttribute('data-allp')){sh.allP=true;drawSheet()}
  else if(b.dataset.im){instState().mode=b.dataset.im;instState().touched=true;drawInst()}
  else if(b.dataset.fe!==undefined){sh.feel=sh.feel===b.dataset.fe?'':b.dataset.fe;drawSheet()}
  else if(b.dataset.k!==undefined){const i=$('#sAmt'),k=b.dataset.k;if(k==='C')i.value='';else if(k==='B')i.value=i.value.slice(0,-1);else if(k==='=')calcCommit();else i.value=(hasOp(i.value)||!/\d/.test(i.value)?i.value:i.value.replace(/,/g,''))+k;calcPreview()}
  else if(b.dataset.qd!==undefined){$('#sDate').value=b.dataset.qd==='0'?TODAY:ymd(new Date(now-864e5));dateChips()}
  else if(b.dataset.rp){const e=all().find(x=>x.id===b.dataset.rp);if(e){$('#sPlace').value=e.place;if(catList(sh.type).some(c=>c.id===e.cat))sh.cat=e.cat;if(payList(sh.type).some(p=>p.id===e.pay)){sh.pay=e.pay;if(isExp(e))sh.pm=pmOf(e)}drawSheet();$('#sAmt').focus()}}});
$('#sAmt').addEventListener('input',e=>{const v=e.target.value,c=v.replace(/[^\d+\-*/().,\s]/g,'');if(c!==v){e.target.value=c;calcPreview(true);return}calcPreview()});
$('#sAmt').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&hasOp(e.target.value)){e.preventDefault();calcCommit()}});$('#sDate').addEventListener('change',dateChips);
$('#sDel').onclick=async()=>{const e=all().find(x=>x.id===sh.id);dlg.close();if(!e)return;if(demo){D=D.filter(x=>x!==e);render(true);return}lastDel=e;try{await delEntry(e.id);toast(`${won(e.amount)} 내역을 지웠어요.`,'되돌리기',()=>putEntry(lastDel).catch(fail))}catch(err){fail(err)}};

/* ================= drawer ================= */
const drw=$('#drawer');
function openDrawer(title,body,foot){if(drw.open)mgLeave('drawer');$('#dTitle').textContent=title;$('#dBody').innerHTML=body;const f=$('#dFoot');f.hidden=!foot;f.innerHTML=foot||'';if(!drw.open)drw.showModal();mgOpen('drawer');charts.filter(c=>c.id.startsWith('d_')).forEach(c=>{const el=document.getElementById(c.id);if(el)c.fn(el)})}
$('#dClose').onclick=()=>guardClose(drw);drw.addEventListener('click',ev=>{if(ev.target===drw&&MG.drawer.down===drw)guardClose(drw,'backdrop')});
function openCat(t,id){const k=mkey(),c=catOf(t,id),es=monthE().filter(e=>e.type===t&&e.cat===id).sort((a,b)=>b.date.localeCompare(a.date)),v=sum(es),l=limOf(t,id,k),A=avg3(k),p=sum(prevSame(k).filter(e=>e.type===t&&e.cat===id));
  const six=sixK(k),V6=six.map(x=>sum(inMonth(x).filter(e=>e.type===t&&e.cat===id))),mx=Math.max(1,...V6);
  openDrawer(`${c.name} · ${kLabel(k)}`,`<div class="fg" style="margin-bottom:16px">${kpi('이번 달',won(v),`${es.length}건`)}${kpi(t==='in'?'—':'한도',l?won(l):'없음',l?remTxt(v,l):'')}${kpi('지난달 대비',dtxt(v-p),`${k===CURK?'같은 기간 ':''}${won(p)}`)}${kpi('3개월 평균',won(A.cat[t+':'+id]||0),'')}</div>
    <h3 style="font-size:14px;margin:0 0 6px">최근 6개월</h3>${six.map((x,i)=>`<div class="row" style="grid-template-columns:48px minmax(0,1fr) 100px;padding:5px 0"><div class="nm">${kShort(x)}</div>${bar(V6[i],l,Math.max(mx,l||0),TY[t].c)}<div class="f2"><b style="font-size:13px">${esc(won(V6[i]))}</b></div></div>`).join('')}
    <h3 style="font-size:14px;margin:18px 0 4px">거래 내역</h3>${es.length?es.map(itemBtn).join(''):emptyBox('이번 달 내역이 없어요.')}`)}
function markSet(){dirtySet=true;for(const t of['var','fix']){const el=document.querySelector(`[data-bs="${t}"]`);if(el)el.textContent=won([...document.querySelectorAll(`[data-sx="${t}"] tbody tr`)].reduce((a,r)=>a+int(r.querySelector('td.r input').value),0))}markCard()}
async function saveSettings(){if(guardDemo())return;const cats={};
  for(const t of TO)cats[t]=[...document.querySelectorAll(`[data-sx="${t}"] tbody tr`)].map(r=>{const i=r.querySelectorAll('input:not([data-on])'),old=S.cats[t].find(c=>c.id===r.dataset.id)||{};return{id:r.dataset.id,icon:i[0].value.trim(),name:i[1].value.trim(),budget:old.budget||0,save:false,off:!r.querySelector('[data-on]').checked}}).filter(c=>c.name);
  if(TO.some(t=>!cats[t].filter(c=>!c.off).length)){toast('유형마다 사용하는 카테고리를 하나 이상 남겨 주세요.');return}
  const pays=S.pays;
  const sav=[...$('#ssav').rows].map(r=>{const old=S.cats.sav.find(a=>a.id===r.dataset.id)||{};const sl=r.querySelectorAll('select');return normAcc({...old,id:r.dataset.id,name:r.querySelector('input:not([data-on])').value.trim(),kind:sl[0].value,link:sl[1].value,off:!r.querySelector('[data-on]').checked})}).filter(a=>a.name);
  const removedSav=S.cats.sav.filter(a=>a.kind!=='legacy'&&!sav.some(x=>x.id===a.id)).map(a=>savE(a.id).length?{...a,hidden:true}:null).filter(Boolean);
  cats.sav=[...sav,...removedSav,...S.cats.sav.filter(a=>a.kind==='legacy')];
  S={...S,cats,pays};dirtySet=false;try{await saveS();toast('설정을 저장했어요. 기록하기와 모든 탭에 반영돼요.')}catch(e){fail(e)}}
$('#prev').onclick=()=>{M--;if(M<0){M=11;Y--}sel=null;navAnim=true;render(true)};$('#next').onclick=()=>{M++;if(M>11){M=0;Y++}sel=null;navAnim=true;render(true)};$('#thism').onclick=()=>setMonth(CURK);

/* ================= import / export ================= */
const tyWord=s=>/저축|투자|적금/.test(s)?'sav':/수입/.test(s)?'in':/고정/.test(s)?'fix':/(변동|지출)/.test(s)?'var':null;
const nkI=x=>String(x||'').replace(/\s+/g,'');
function parse(txt,tm){const rows=[],bad=[];txt.split(/\r?\n/).forEach((ln,i)=>{if(!ln.trim())return;const c=(ln.includes('\t')?ln.split('\t'):ln.split(/,(?=\S)(?![\d]{3}(?:\D|$))/)).map(s=>s.trim().replace(/^"|"$/g,''));
  const m=(c[0]||'').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/),rest=c.slice(1),ai=rest.findIndex(x=>/^[₩\s]*-?[\d,]+(\.\d+)?\s*원?$/.test(x)&&int(x)>0);
  if(!m||ai<0){bad.push(i+1);return}const o=rest.filter((_,j)=>j!==ai);let type=tm;if(tm==='auto')type=tyWord(o.shift()||'');if(!type){bad.push(i+1);return}
  rows.push({date:`${m[1]}-${pad(m[2])}-${pad(m[3])}`,type,catName:o[0]||'기타',amount:int(rest[ai]),payName:o[1]||'',place:o.slice(2).filter(Boolean).join(' · ')})});if(bad[0]===1&&rows.length)bad.shift();return{rows,bad}}
async function doImport(){const{rows,bad}=parse($('#imp').value,$('#impT').value),note=$('#impNote');if(!rows.length){note.textContent='읽을 수 있는 줄이 없어요. 첫 열이 날짜(2026-11-01)이고 금액 열이 숫자인지 확인해 주세요.';return}
  if(demo)stopDemo();const b=$('#impBtn');b.disabled=true;let changed=false;const cats={var:[...S.cats.var],fix:[...S.cats.fix],in:[...S.cats.in],sav:[...S.cats.sav]},pays=[...S.pays];
  const cid=(t,n)=>{let c=cats[t].find(x=>nkI(x.name)===nkI(n));if(!c){c=t==='sav'?normAcc({id:'s'+uid8(),name:n}):{id:t[0]+'c'+uid8(),name:n,budget:0,save:false};cats[t].push(c);changed=true}return c.id};
  const pid=n=>{if(!n)return'';let p=pays.find(x=>nkI(x.name)===nkI(n));if(!p){p=normPay({id:'p'+uid8(),name:n,kind:/카드/.test(n)?'card':/(은행|뱅크)/.test(n)?'bank':'other'});pays.push(p);changed=true}return p.id};
  const es=rows.map((r,k)=>({id:'i'+uid8()+k.toString(36),date:r.date,type:r.type,cat:cid(r.type,r.catName),pay:pid(r.payName),place:r.place,amount:r.amount,ex:false,feel:'',tags:[],at:Date.now()+k}));
  try{if(changed){S={...S,cats,pays};await saveS()}let k=0;for(const e of es){if(mode==='db')await retry(()=>col.doc(e.id).set(e));else E.push(e);if(++k%10===0)note.textContent=`${k}/${es.length}건 가져오는 중…`}
    if(mode!=='db')saveLocal();const l=rows[rows.length-1].date;Y=+l.slice(0,4);M=+l.slice(5,7)-1;sel=null;render(true);
    $('#impNote').textContent=`${es.length}건을 가져왔어요.`+(bad.length?` 읽지 못한 ${bad.length}줄(${bad.slice(0,8).join(', ')}번째${bad.length>8?' 등':''})은 건너뛰었어요.`:'')+(changed?' 새로 생긴 카테고리·결제 수단은 위에서 확인해 주세요.':'')}catch(e){fail(e);note.textContent='가져오는 중 문제가 생겼어요. 일부만 저장됐을 수 있어요.'}
  const bb=$('#impBtn');if(bb)bb.disabled=false}
async function copyOut(es,label){const tsv=['날짜\t유형\t카테고리\t금액\t결제수단\t사용처\t카드실적제외\t만족도\t이유 태그',...es.sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[e.date,TY[e.type].n,catOf(e.type,e.cat).name,e.amount,payOf(e.pay).name,e.place.replace(/\s+/g,' '),e.ex?'Y':'',e.feel==='good'?'만족':e.feel==='bad'?'아쉬움':'',e.tags.join(', ')].join('\t'))].join('\n');
  try{await navigator.clipboard.writeText(tsv);$('#expNote').textContent=`${label} ${es.length}건을 복사했어요. 구글 시트에 붙여넣으세요.`}catch(e){const ta=$('#imp');ta.hidden=false;ta.value=tsv;ta.select();$('#expNote').textContent='자동 복사가 막혀서 왼쪽 칸에 넣어 두었어요. Ctrl/Cmd+C로 복사하세요 (가져오기는 누르지 마세요).'}}


/* ---- 신용카드 결제: 일시불 / 할부 입력 ---- */
function instState(){const p=payOf(sh.pay);if(!sh.inst||sh.inst.card!==sh.pay&&!sh.inst.touched){sh.inst={mode:'1',m:3,bill:p.billDay,acct:p.acct||'',first:'',feeT:'0',fee:0,card:sh.pay,touched:false}}return sh.inst}
const instOn=()=>(sh.type==='var'||sh.type==='fix')&&isCredit(payOf(sh.pay));
function drawInst(){const w=$('#sInst');w.hidden=!instOn();if(w.hidden)return;const I=instState(),p=payOf(sh.pay);if(I.card!==sh.pay){I.card=sh.pay;if(!I.touched){I.bill=p.billDay;I.acct=p.acct||''}}
  $$('#sInstM button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.im===I.mode));
  const mon=$('#sMon');if(!mon.options.length)mon.innerHTML=[2,3,4,5,6,7,8,9,10,11,12,18,24,36].map(n=>`<option value="${n}">${n}개월</option>`).join('');mon.value=String(I.m>1?I.m:3);
  $('#sMonW').hidden=$('#sFeeTW').hidden=I.mode!=='n';$('#sFeeW').hidden=I.mode!=='n'||I.feeT!=='1';
  if(document.activeElement!==$('#sBill'))$('#sBill').value=I.bill||'';
  $('#sAcct').innerHTML=`<option value="">선택 안 함</option>`+S.pays.filter(q=>q.kind==='bank'&&!q.off).map(q=>`<option value="${esc(q.id)}" ${q.id===I.acct?'selected':''}>${esc(q.name)}</option>`).join('');
  $('#sFeeT').value=I.feeT;if(document.activeElement!==$('#sFee'))$('#sFee').value=fmtN(I.fee);
  const date=$('#sDate').value||TODAY;if(!I.firstEdited)I.first=I.bill?defFirst(date,I.bill):'';if(document.activeElement!==$('#sFirst'))$('#sFirst').value=I.first||'';
  instPreview()}
function instPreview(){const I=instState(),o=$('#sPrev');let amt=0;try{amt=calc($('#sAmt').value)||0}catch(e){}
  if(!I.bill||!I.first){o.innerHTML=`<p class="note" style="margin:0">${I.mode==='n'?'카드 결제일과 첫 결제 예정일을 넣으면 할부 일정이 보여요.':'카드 결제일을 넣으면 이 결제가 언제 계좌에서 빠져나가는지 계산해요. 비워 두면 구매일에 바로 나간 돈으로 계산해요.'}</p>`;return}
  if(!amt){o.innerHTML='<p class="note" style="margin:0">금액을 입력하면 결제 일정이 보여요.</p>';return}
  const m=I.mode==='n'?I.m:1,fee=I.mode==='n'&&I.feeT==='1'?I.fee:0,A=splitAmt(amt,m),F=splitAmt(fee,m),fk=I.first.slice(0,7),d=i=>i?dueIn(shiftK(fk,i),I.bill):I.first,f=x=>x.replace(/-/g,'.');
  o.innerHTML=`<div class="mini"><span>총 구매 금액</span><span>${esc(won(amt))}</span></div>${m>1?`<div class="mini"><span>예상 월 납부액</span><span>${esc(won(A[0]+F[0]))}${fee?` <small class="sub">(수수료 ${esc(won(F[0]))} 포함)</small>`:''}</span></div>`:''}<ol class="isch">${A.map((a,i)=>`<li><span>${m>1?`${i+1}회차`:'결제'}</span><span>${f(d(i))}</span><b>${esc(won(a+F[i]))}</b></li>`).join('')}</ol>${fee?`<p class="note" style="margin:4px 0 0">수수료 ${won(fee)}은 소비가 아닌 금융 비용으로 따로 집계돼요.</p>`:''}<p class="note" style="margin:4px 0 0">소비는 ${f($('#sDate').value||TODAY)}에 ${won(amt)} 한 번만 집계되고, 회차별 출금은 현금흐름에만 반영돼요.</p>`}
function instFromSheet(amount,date,old){if(!instOn())return null;const I=instState();const keepX=old&&old.inst?{cxl:old.inst.cxl,early:old.inst.early,cdate:old.inst.cdate}:{};
  if(I.mode==='n'){if(!I.bill)return{err:'카드 결제일을 입력해 주세요.'};if(!I.first)return{err:'첫 결제 예정일을 입력해 주세요.'};return normInst({m:I.m,first:I.first,bill:I.bill,acct:I.acct,fee:I.feeT==='1'?I.fee:0,...keepX})}
  if(!I.bill||!I.first)return null;return normInst({m:1,first:I.first,bill:I.bill,acct:I.acct,fee:0,...keepX})}
$('#sInst').addEventListener('input',ev=>{const I=instState(),t=ev.target;I.touched=true;
  if(t.id==='sBill'){const v=int(t.value);I.bill=v>=1&&v<=31?v:null;I.firstEdited=false;drawInst();return}
  if(t.id==='sFee'){I.fee=int(t.value);t.value=fmtN(I.fee);instPreview();return}
  if(t.id==='sFirst'){I.first=t.value;I.firstEdited=!!t.value;instPreview();return}});
$('#sInst').addEventListener('change',ev=>{const I=instState(),t=ev.target;I.touched=true;if(t.id==='sMon')I.m=+t.value;else if(t.id==='sAcct')I.acct=t.value;else if(t.id==='sFeeT')I.feeT=t.value;drawInst()});
$('#sAmt').addEventListener('input',()=>{if(instOn())instPreview()});$('#sDate').addEventListener('change',()=>{if(instOn())drawInst()});
