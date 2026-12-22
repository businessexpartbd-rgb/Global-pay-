// Account-scoped notice UI. Only authenticated records are rendered; no invented rewards.
const iconPaths={
 gift:'M4 10h16v11H4z M3 6h18v4H3z M12 6v15 M12 6c-7 0-7-6-3-5 2 1 3 5 3 5s1-4 3-5c4-1 4 5-3 5',
 check:'M20 11a8 8 0 1 1-4-7 M9 11l3 3 8-8',
 pending:'M12 7v5l4 2 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
 notice:'M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4'
};
function icon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',iconPaths[kind]);svg.append(p);return svg;
}
export function walletNotices({dialog,list,closeButton,api,allowed,t,lang,onUnavailable}){
 let generation=0,badgeGeneration=0,checking=false;
 const badge=unread=>document.querySelectorAll('[data-wallet-notice-badge]').forEach(x=>x.hidden=!unread);
 const empty=text=>{list.replaceChildren();const p=document.createElement('p');p.className='gp-notice-empty';p.textContent=text;list.append(p)};
 function dismiss(clearBadge=false){++generation;++badgeGeneration;if(dialog.open)dialog.close();list.replaceChildren();if(clearBadge)badge(false)}
 dialog.addEventListener('close',()=>{if(!dialog.open){++generation;list.replaceChildren()}});
 closeButton.addEventListener('click',()=>dismiss());
 async function refreshBadge(){
  if(!allowed()||document.hidden||checking)return;
  const v=++badgeGeneration;checking=true;
  try{const data=await api('wallet-notice-status');if(v===badgeGeneration&&allowed()&&!document.hidden)badge(data.unread===true)}
  catch(e){if(v===badgeGeneration){badge(false);if(e?.status===401||e?.status===423||e===401||e===423){if(dialog.open){dismiss(true);onUnavailable?.(e)}}}}
  finally{checking=false}
 }
 async function open(){
  if(!allowed()){onUnavailable?.(401);return}
  if(!dialog.open)dialog.showModal();
  const v=++generation;
  empty(t('বার্তা দেখা হচ্ছে…','Loading notifications…'));
  try{
   const data=await api('wallet-manual-history');
   if(v!==generation||!dialog.open||!allowed()||document.hidden)return;
   list.replaceChildren();
   const messages=Array.isArray(data.messages)?data.messages:[],ids=[];
   // Render each actual message exactly once. Pending records are not gifts received.
   for(const m of messages){
    if(typeof m.message!=='string')continue;
    const pending=/যাচাইাধীন|under review/i.test(m.message),gift=/উপহার|স্বাগত|gift|welcome/i.test(m.message);
    const kind=pending?'pending':gift?'gift':/যোগ হয়েছে|credited|approved/i.test(m.message)?'check':'notice';
    const card=document.createElement('article');card.className='gp-notice-card';
    const symbol=document.createElement('span');symbol.className='gp-notice-symbol';symbol.append(icon(kind));
    const detail=document.createElement('div');const title=document.createElement('strong');title.textContent=kind==='pending'?t('যাচাই চলছে','Under review'):kind==='gift'?t('উপহার ও স্বাগত বার্তা','Gift and welcome notice'):kind==='check'?t('ক্রেডিট আপডেট','Credit update'):t('ওয়ালেট বার্তা','Wallet notice');
    const p=document.createElement('p');p.textContent=m.message;
    detail.append(title,p);
    if(Number.isFinite(m.created)){const time=document.createElement('small');time.textContent=new Date(m.created).toLocaleString(lang);detail.append(time)}
    card.append(symbol,detail);list.append(card);if(typeof m.id==='string'&&/^[0-9a-f-]{36}$/i.test(m.id))ids.push(m.id);
   }
   if(!list.childElementCount)empty(t('এখনো কোনো নোটিফিকেশন নেই।','No notifications yet.'));
   if(ids.length){const rev=++badgeGeneration;try{const read=await api('wallet-notice-read',{ids});if(rev===badgeGeneration&&allowed()&&!document.hidden)badge(read.unread===true)}catch{}}
  }catch(e){
   if(v!==generation||!dialog.open)return;
   if(e?.status===401||e?.status===423||e===401||e===423){dismiss(true);onUnavailable?.(e)}
   else empty(t('বার্তা পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।','Notifications unavailable. Try again.'));
  }
 }
 return {open,refreshBadge,dismiss};
}
