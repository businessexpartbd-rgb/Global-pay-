// GB-50 Wallet: user-facing রিজেক্ট নোটিশ বোর্ড + reason badges on rejected history items.
const en=()=>document.documentElement.lang==='en';
const t=(bn,eng)=>en()?eng:bn;
const KIND={deposit:['অ্যাড মানি','Add Money'],external:['সেন্ড মানি / ক্যাশ আউট','Send Money / Cash Out'],recharge:['মোবাইল রিচার্জ','Mobile Recharge'],bank:['ব্যাংক ট্রান্সফার','Bank transfer'],bill:['বিল পে','Bill Pay'],mobile_pack:['ইন্টারনেট প্যাক','Internet Pack'],auto_recharge:['অটো রিচার্জ','Auto Recharge'],manual_credit:['ওয়ালেট ক্রেডিট','Wallet credit'],other:['অন্যান্য','Other']};
let notices=[],byTarget=new Map(),loadedAt=0,inflight=null;

async function fetchNotices(){
 if(inflight)return inflight;
 inflight=(async()=>{
  const r=await fetch('/app/control',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({action:'wallet-reject-notices'})});
  if(!r.ok)return notices;
  const d=await r.json();
  notices=Array.isArray(d.notices)?d.notices:[];
  byTarget=new Map(notices.map(n=>[String(n.target_id),n]));
  loadedAt=Date.now();
  return notices;
 })().catch(()=>notices).finally(()=>{inflight=null;});
 return inflight;
}

function ensureBoard(){
 let board=document.getElementById('reject-notice-board');
 if(board)return board;
 const hist=document.getElementById('wallet-history');
 if(!hist)return null;
 board=document.createElement('section');board.id='reject-notice-board';board.className='gp-reject-board';board.hidden=true;
 board.innerHTML='<div class="gp-reject-board-head"><strong></strong><span class="gp-reject-board-count"></span></div><div class="gp-reject-board-list"></div>';
 board.querySelector('strong').textContent=t('রিজেক্ট নোটিশ বোর্ড','Rejection Notice Board');
 hist.parentNode.insertBefore(board,hist);
 return board;
}

function renderBoard(){
 const board=ensureBoard();if(!board)return;
 board.hidden=!notices.length;
 board.querySelector('.gp-reject-board-count').textContent=String(notices.length);
 const list=board.querySelector('.gp-reject-board-list');list.replaceChildren();
 for(const n of notices){
  const k=KIND[n.kind]||KIND.other;
  const card=document.createElement('article');card.className='gp-reject-board-card';
  const h=document.createElement('b');h.textContent=t(k[0],k[1])+' · ৳'+(Number(n.amount||0)/100).toFixed(2)+' · '+t('বাতিল','Rejected');
  const r=document.createElement('p');r.textContent=t('কারণ: ','Reason: ')+n.reason;
  const tm=document.createElement('small');tm.textContent=new Date(n.updated||n.created).toLocaleString(en()?'en-GB':'bn-BD');
  card.append(h,r,tm);list.append(card);
 }
}

function badgeHistory(){
 const list=document.getElementById('wallet-history');if(!list||!notices.length)return;
 for(const card of list.querySelectorAll('.hist-item')){
  if(card.querySelector('.gp-reject-reason-badge'))continue;
  const rejected=card.querySelector('.hist-status.is-rejected,.hist-status.is-refunded');
  if(!rejected)continue;
  const n=byTarget.get(String(card.dataset.histId||''));
  if(!n)continue;
  const b=document.createElement('p');b.className='gp-reject-reason-badge';b.textContent=t('রিজেক্টের কারণ: ','Rejection reason: ')+n.reason;
  (card.querySelector('.hist-item-main')||card).append(b);
 }
}


// GB-51: Congratulatory confirmation notice board (অভিনন্দন বার্তা) in Wallet
let congratsList=[],congratsLoadedAt=0;
async function fetchCongrats(){
 try{
  const r=await fetch('/app/control',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({action:'wallet-manual-history'})});
  if(!r.ok)return congratsList;
  const d=await r.json();
  const msgs=Array.isArray(d.messages)?d.messages:[];
  congratsList=msgs.filter(m=>typeof m.message==='string'&&m.message.includes('অভিনন্দন')).slice(0,5);
  congratsLoadedAt=Date.now();
 }catch{}
 return congratsList;
}
function renderCongratsBoard(){
 const hist=document.getElementById('wallet-history');if(!hist)return;
 let board=document.getElementById('congrats-notice-board');
 if(!board){
  board=document.createElement('section');board.id='congrats-notice-board';board.className='gp-congrats-board';board.hidden=true;
  board.innerHTML='<div class="gp-congrats-head"><strong></strong><span class="gp-congrats-count"></span></div><div class="gp-congrats-list"></div>';
  board.querySelector('strong').textContent=t('অভিনন্দন বার্তা','Confirmation Notices');
  const rej=document.getElementById('reject-notice-board');
  hist.parentNode.insertBefore(board,rej||hist);
 }
 board.hidden=!congratsList.length;
 board.querySelector('.gp-congrats-count').textContent=String(congratsList.length);
 const list=board.querySelector('.gp-congrats-list');list.replaceChildren();
 for(const m of congratsList){
  const card=document.createElement('article');card.className='gp-congrats-card';
  const p=document.createElement('p');p.textContent=m.message;
  const tm=document.createElement('small');tm.textContent=new Date(m.created).toLocaleString(en()?'en-GB':'bn-BD');
  card.append(p,tm);list.append(card);
 }
}

export function wireWalletRejectNotices(){
 const refresh=async()=>{
  if(document.body.dataset.walletSignedIn!=='1'&&!document.body.classList.contains('wallet-signed-in'))return;
  if(Date.now()-loadedAt>4000)await fetchNotices();
  if(Date.now()-congratsLoadedAt>6000)await fetchCongrats();
  renderCongratsBoard();renderBoard();badgeHistory();
 };
 document.addEventListener('click',e=>{if(e.target?.closest?.('[data-view],[data-hist-filter]'))setTimeout(()=>void refresh(),0);},{passive:true});
 const hist=document.getElementById('wallet-history');
 if(hist)new MutationObserver(()=>badgeHistory()).observe(hist,{childList:true});
 setTimeout(()=>void refresh(),1200);
 window.gpRefreshRejectNotices=()=>{loadedAt=0;return refresh();};
}
