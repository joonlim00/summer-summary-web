
/* ================= render & router ================= */
const PAGES={home:pHome,income:pIncome,expense:pExpense,savings:pSavings,welfare:pWelfare,cards:pCards,assistant:pAssist,assets:pAssets,guide:pGuide,setup:pSetup};
let navT=0;
/* page change: fade the old page out (120ms), then fade + slide the new one in (320ms) */
function route(){let h=location.hash.slice(1);if(h==='review'){h='assistant';history.replaceState(null,'','#assistant')}page=PAGES[h]?h:'home';if(page!=='setup'&&ui.sDirty)ui.sDirty.clear();setMore(false);navAnim=true;
  const v=$('#view');if(RM()||!loaded){render(true);window.scrollTo(0,0);return}
  v.classList.add('out');clearTimeout(navT);navT=setTimeout(()=>{render(true);window.scrollTo(0,0)},120)}
let startDone=false;
function render(force){banner();document.body.dataset.page=page;applyUI();if(!startDone&&loaded&&sReady){startDone=true;if(startHook())return;if(S.ui.start==='last'&&mkey()===CURK){const p=shiftK(CURK,-1);Y=kY(p);M=kM(p);sel=null}}$('#mlabel').textContent=`${Y}. ${pad(M+1)}`;
  $$('.nav a,.bnav a,.more a').forEach(a=>{const on=a.dataset.p===page;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const s=st(monthE());$('#mstat').innerHTML=loaded?`${kShort(mkey())} 지출 <b class="num">${won(s.exp)}</b><br>수입 <b class="num">${won(s.in)}</b>`:'';
  if(!force){const a=document.activeElement;if(a&&a.closest&&a.closest('#view input,#view select,#view textarea')&&page!=='home')return;if(page==='setup'&&(dirtySet||ui.sDirty&&ui.sDirty.size))return}
  const anim=loaded&&!RM()&&(navAnim||!didFirst);if(anim){navAnim=false;didFirst=true}
  charts=[];const y=window.scrollY;setView(PAGES[page]());amtPost();if(!force)window.scrollTo(0,y);afterRender(anim);requestAnimationFrame(drawCharts);dueAuto();xnavInit()}
let roW=0;const ro=new ResizeObserver(()=>{const w=$('#view').clientWidth;if(w!==roW){roW=w;drawCharts()}});ro.observe($('#view'));
addEventListener('hashchange',route);
function setMonth(k){Y=kY(k);M=kM(k);sel=k===CURK?TODAY:null;navAnim=true;render(true)}
