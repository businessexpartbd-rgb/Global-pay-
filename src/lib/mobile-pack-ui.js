import {mobilePacks} from './mobile-pack-catalog.js';

export function wireMobilePackUI({api,t,money,normalizeNumber}){
 const $=id=>document.getElementById(id);
 const dialog=$('recharge-offers'), status=$('recharge-pack-status'), checkout=$('recharge-pack-checkout');
 const buttons=[...dialog.querySelectorAll('[data-recharge-pack]')];
 const packName=id=>{
  const p=mobilePacks.find(item=>item.id===id);
  return p?(p.gb?p.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+p.days+t(' দিন',' days'):id;
 };
 let order=null,busy=false,timer;
 const labels={pending:t('পেন্ডিং','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('কনফার্মড','Confirmed'),rejected:t('বাতিল','Rejected')};
 const providers={bkash:'bKash',nagad:'Nagad',rocket:'Rocket',upay:'Upay'};
 function showPayment(row){
  order=row;
  const method=row.account_type==='agent'?t('ক্যাশ আউট','Cash Out'):t('সেন্ড মানি','Send Money');
  $('recharge-pack-payment').textContent=packName(row.pack)+' · '+row.phone+' · '+money(row.amount)+' · '+providers[row.provider]+' · '+method+' · '+row.destination;
  $('recharge-pack-trx').value='';
  checkout.hidden=false;
 }
 async function refresh(){
  const data=await api('wallet-mobile-packs');
  if(!dialog.open)return;
  for(const button of buttons)button.hidden=!data.available.includes(button.dataset.rechargePack);
  const history=$('recharge-pack-history');
  history.replaceChildren();
  for(const row of data.orders){
   const line=document.createElement(row.status==='checkout'?'button':'p');
   line.textContent=packName(row.pack)+' · '+row.phone+' · '+(labels[row.status]||t('পেমেন্ট দেখুন','View payment'));
   if(row.status==='checkout'){line.type='button';line.onclick=()=>showPayment(row);}
   history.append(line);
  }
  if(order){
   const latest=data.orders.find(row=>row.id===order.id);
   if(latest&&latest.status!=='checkout'){
    order=latest;
    checkout.hidden=true;
    status.textContent=labels[latest.status];
    return;
   }
  }
  if(!data.available.length&&checkout.hidden)status.textContent=t('কেনার জন্য প্যাক এখনো চালু হয়নি।','Packs are currently unavailable for purchase.');
 }
 function startCountdown(){
  clearInterval(timer);
  const until=Date.now()+30000;
  function update(){
   if(!dialog.open||!['pending','processing'].includes(order?.status)){clearInterval(timer);return;}
   const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
   status.textContent=labels[order.status]+(remaining?' · '+t('স্ট্যাটাস যাচাই ','Checking status in ')+remaining+t(' সেকেন্ড',' seconds'):'');
   if(!remaining){clearInterval(timer);void refresh().then(()=>{if(dialog.open&&['pending','processing'].includes(order?.status))startCountdown();}).catch(()=>{});}
  }
  update();timer=setInterval(update,1000);
 }
 $('recharge-offers-open').onclick=()=>{
  order=null;checkout.hidden=true;status.textContent='';
  for(const button of buttons)button.hidden=true;
  $('recharge-pack-history').replaceChildren();
  $('recharge-pack-phone').value=normalizeNumber($('recharge-query').value);
  dialog.showModal();
  void refresh().catch(()=>{status.textContent=t('অফার লোড হয়নি।','Could not load offers.');});
 };
 $('recharge-offers-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>clearInterval(timer));
 for(const button of buttons)button.onclick=async()=>{
  if(busy)return;
  const network=$('recharge-pack-network').value,phone=normalizeNumber($('recharge-pack-phone').value);
  if(!network||!/^01[3-9][0-9]{8}$/.test(phone)){status.textContent=t('অপারেটর ও সঠিক মোবাইল নম্বর দিন।','Select an operator and enter a valid mobile number.');return;}
  busy=true;status.textContent='';
  try{const data=await api('wallet-mobile-pack-checkout',{pack:button.dataset.rechargePack,network,phone});if(dialog.open)showPayment(data.order);}
  catch{status.textContent=t('পেমেন্টের তথ্য পাওয়া যায়নি।','Payment details are unavailable.');}
  finally{busy=false;}
 };
 $('recharge-pack-submit').onclick=async event=>{
  if(busy||!order)return;
  const trx=$('recharge-pack-trx').value.trim();
  if(!/^[a-z0-9]{5,40}$/i.test(trx)){status.textContent=t('সঠিক ট্রানজ্যাকশন আইডি দিন।','Enter a valid transaction ID.');return;}
  const button=event.currentTarget,id=order.id;
  busy=true;button.disabled=true;
  try{
   const data=await api('wallet-mobile-pack-submit',{id,trx});
   if(dialog.open&&order?.id===id){order=data.order;checkout.hidden=true;status.textContent=labels[order.status];startCountdown();}
  }catch(error){status.textContent=error.code==='payment_used'?t('এই ট্রানজ্যাকশন আইডি আগে জমা হয়েছে।','This transaction ID has already been submitted.'):t('পেমেন্ট জমা হয়নি। আবার চেষ্টা করুন।','Payment could not be submitted. Try again.');}
  finally{busy=false;button.disabled=false;}
 };
}
