import {mobilePacks,rechargeNetworks} from './mobile-pack-catalog.js';
import {icons} from './brands.js';

export function wireMobilePackUI({api,t,money,normalizeNumber}){
 const $=id=>document.getElementById(id);
 const dialog=$('recharge-offers'), status=$('recharge-pack-status');
 const pay=$('recharge-pack-pay'), payStatus=$('recharge-pack-pay-status'), checkout=$('recharge-pack-checkout');
 const history=$('recharge-pack-history'), ordersBox=$('recharge-pack-orders'), list=$('recharge-packs');
 const networkSelect=$('recharge-pack-network'), phoneInput=$('recharge-pack-phone');
 const chips=[...document.querySelectorAll('#recharge-operator-chips [data-operator]')];
 const operatorNames={gp:t('গ্রামীণফোন','Grameenphone'),robi:t('রবি','Robi'),airtel:t('এয়ারটেল','Airtel'),banglalink:t('বাংলালিংক','Banglalink'),teletalk:t('টেলিটক','Teletalk')};
 const operatorLogo=n=>rechargeNetworks.includes(n)?'/images/operators/'+n+'.png':'/images/global-pay-nav.svg';
 const prefixes={gp:['017','013'],robi:['018'],airtel:['016'],banglalink:['019','014'],teletalk:['015']};
 const labels={checkout:t('পেমেন্ট বাকি','Payment pending'),pending:t('পেন্ডিং','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('কনফার্মড','Confirmed'),rejected:t('বাতিল','Rejected')};
 const providers={bkash:'bKash',nagad:t('নগদ','Nagad'),rocket:t('রকেট','Rocket'),upay:t('উপায়','Upay')};
 let packs=[],orders=[],order=null,busy=false,timer,mismatchOk='';

 const packOf=id=>packs.find(p=>p.id===id)||mobilePacks.find(p=>p.id===id);
 const packName=(id,row)=>{
  const p=packOf(id);
  if(p?.title)return p.title;
  if(p)return (p.gb?p.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+p.days+t(' দিন',' days');
  if(row?.title)return row.title;
  return id;
 };
 const packLogo=p=>p?.logo&&p.logo.startsWith('/images/')?p.logo:operatorLogo(p?.network||networkSelect.value);
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const img=(src,cls)=>{const n=document.createElement('img');n.src=src;n.alt='';n.loading='lazy';n.decoding='async';if(cls)n.className=cls;return n;};

 function paintChips(){
  for(const chip of chips)chip.setAttribute('aria-checked',String(chip.dataset.operator===networkSelect.value));
 }
 for(const chip of chips)chip.onclick=()=>{networkSelect.value=chip.dataset.operator;mismatchOk='';status.textContent='';paintChips();renderPacks();};
 networkSelect.addEventListener('change',()=>{paintChips();renderPacks();});

 function renderPacks(){
  const network=networkSelect.value;
  const visible=packs.filter(p=>!p.network||!network||p.network===network);
  list.replaceChildren(...visible.map(p=>{
   const card=make('article');card.dataset.packCard=p.id;
   const icon=make('span',undefined,'recharge-pack-icon');icon.setAttribute('aria-hidden','true');icon.append(img(packLogo(p)));
   const info=make('div');
   info.append(make('strong',p.title||(p.gb?p.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))));
   const small=make('small',p.days+t(' দিন',' days')+(p.network?' · '+(operatorNames[p.network]||p.network):''));
   info.append(small);
   const price=make('strong',money(p.price*100));
   const buy=make('button',t('কিনুন','Buy'));buy.type='button';buy.dataset.rechargePack=p.id;
   buy.onclick=()=>void startCheckout(p);
   card.append(icon,info,price,buy);
   return card;
  }));
  if(!visible.length)status.textContent=t('কেনার জন্য প্যাক এখনো চালু হয়নি।','Packs are currently unavailable for purchase.');
 }

 function renderOrders(){
  history.replaceChildren();
  ordersBox.hidden=!orders.length;
  $('recharge-pack-orders-title').textContent=t('আমার অর্ডার','My orders')+' ('+orders.length+')';
  for(const row of orders){
   const line=make(row.status==='checkout'?'button':'div',undefined,'recharge-pack-order');
   const left=make('span');
   left.append(make('span',packName(row.pack,row)+' · '+row.phone));
   if(Number.isFinite(row.created)){left.append(document.createElement('br'),make('small',new Date(row.created).toLocaleString(document.documentElement.lang==='en'?'en-BD':'bn-BD')));}
   line.append(left,make('b',row.status==='checkout'?t('পেমেন্ট দিন','Pay now'):labels[row.status]||row.status));
   if(row.status==='checkout'){line.type='button';line.onclick=()=>openPayment(row);}
   history.append(line);
  }
 }

 async function refresh(){
  const data=await api('wallet-mobile-packs');
  packs=Array.isArray(data.packs)?data.packs:(data.available||[]).map(id=>mobilePacks.find(p=>p.id===id)).filter(Boolean);
  orders=Array.isArray(data.orders)?data.orders:[];
  if(dialog.open){renderPacks();renderOrders();}
  if(order&&pay?.open){
   const latest=orders.find(row=>row.id===order.id);
   if(latest&&latest.status!==order.status&&latest.status!=='checkout'){order={...order,...latest};showDone(order);}
  }
  return data;
 }

 function validateRecipient(){
  const network=networkSelect.value,phone=normalizeNumber(phoneInput.value);
  if(!network){status.textContent=t('প্রথমে অপারেটর নির্বাচন করুন।','Select an operator first.');chips[0]?.focus();return null;}
  if(!/^01[3-9][0-9]{8}$/.test(phone)){status.textContent=t('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।','Enter a valid 11-digit mobile number.');phoneInput.focus();return null;}
  const expected=prefixes[network]||[];
  if(expected.length&&!expected.includes(phone.slice(0,3))&&mismatchOk!==network+'|'+phone){
   mismatchOk=network+'|'+phone;
   status.textContent=t('এই নম্বরটি '+operatorNames[network]+' এর নম্বর মনে হচ্ছে না। নম্বরটি পোর্ট করা (MNP) হলে আবার "কিনুন" চাপুন।','This number does not look like a '+operatorNames[network]+' number. If it is ported (MNP), tap "Buy" again.');
   return null;
  }
  status.textContent='';
  return {network,phone};
 }

 function fillSummary(row,editable){
  const box=$('recharge-pack-pay-summary');box.replaceChildren();
  const p=packOf(row.pack);
  box.append(img(p?packLogo({...p,network:p.network||row.network}):operatorLogo(row.network)));
  const info=make('div');
  info.append(make('strong',packName(row.pack,row)),make('small',(operatorNames[row.network]||row.network)+' · '+row.phone),make('small',t('মূল্য: ','Price: ')+money(row.amount)));
  box.append(info);
  if(editable){
   const edit=make('button',t('পরিবর্তন','Edit'));edit.type='button';
   edit.onclick=()=>{closePay();phoneInput.focus();};
   box.append(edit);
  }else box.append(make('span'));
 }

 function fillGateway(row){
  const box=$('recharge-pack-gateway');box.replaceChildren();
  const method=row.account_type==='agent'?t('ক্যাশ আউট','Cash Out'):t('সেন্ড মানি','Send Money');
  const line=make('div',undefined,'recharge-pack-gateway-row');
  const logo=icons[row.provider];
  line.append(logo?img(logo):make('span'));
  const info=make('div');
  info.append(make('small',(providers[row.provider]||row.provider)+' · '+method),make('div',row.destination,'recharge-pack-gateway-number'));
  const copy=make('button',t('কপি','Copy'));copy.type='button';
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(row.destination);copy.textContent=t('কপি হয়েছে','Copied');setTimeout(()=>{copy.textContent=t('কপি','Copy');},1500);}catch{copy.textContent=t('কপি করা যায়নি','Copy failed');}};
  line.append(info,copy);
  box.append(line,make('p',t('উপরের অ্যাডমিন নম্বরে ','Send exactly ')+money(row.amount)+t(' পাঠান (','  to the admin number above (')+method+t(')। তারপর নিচে ট্রানজ্যাকশন আইডি দিন।','), then enter the transaction ID below.')));
  $('recharge-pack-payment').textContent=packName(row.pack)+' · '+row.phone+' · '+money(row.amount)+' · '+(providers[row.provider]||row.provider)+' · '+method+' · '+row.destination;
 }

 function showPayment(row){
  order=row;
  fillSummary(row,true);
  fillGateway(row);
  checkout.hidden=false;
  $('recharge-pack-pay-done').hidden=true;
  $('recharge-pack-trx').value='';
  payStatus.textContent='';
 }
 function openPayment(row){showPayment(row);if(!pay.open)pay.showModal();}

 function showDone(row){
  order=row;
  checkout.hidden=true;
  const done=$('recharge-pack-pay-done');done.hidden=false;done.replaceChildren();
  done.append(make('strong',labels[row.status]||row.status));
  done.append(make('span',packName(row.pack)+' · '+row.phone));
  if(row.trx)done.append(make('span','TrxID: '+row.trx));
  done.append(make('small',t('অর্ডার আইডি: ','Order ID: ')+String(row.id).slice(0,8).toUpperCase()));
  if(['pending','processing'].includes(row.status))done.append(make('span',t('অ্যাডমিন পেমেন্ট যাচাই করে প্যাক চালু করবেন।','The admin will verify the payment and activate the pack.')));
 }

 function closePay(){clearInterval(timer);if(pay?.open)pay.close();}

 async function startCheckout(p){
  if(busy)return;
  const v=validateRecipient();
  if(!v)return;
  if(p.network&&p.network!==v.network){status.textContent=t('এই প্যাকটি শুধু '+(operatorNames[p.network]||p.network)+' এর জন্য।','This pack is only for '+(operatorNames[p.network]||p.network)+'.');return;}
  busy=true;
  try{
   const data=await api('wallet-mobile-pack-checkout',{pack:p.id,network:v.network,phone:v.phone});
   if(dialog.open){openPayment(data.order);void refresh().catch(()=>{});}
  }catch(e){
   status.textContent=e?.code==='pack_unavailable'?t('এই প্যাকটি এখন কেনা যাচ্ছে না।','This pack is not available right now.'):t('পেমেন্টের তথ্য পাওয়া যায়নি।','Payment details are unavailable.');
  }finally{busy=false;}
 }

 $('recharge-offers-open').onclick=()=>{
  order=null;status.textContent='';mismatchOk='';ordersBox.open=false;
  networkSelect.value='';paintChips();
  list.replaceChildren();history.replaceChildren();ordersBox.hidden=true;
  phoneInput.value=normalizeNumber($('recharge-query').value);
  dialog.showModal();
  void refresh().catch(()=>{status.textContent=t('অফার লোড হয়নি।','Could not load offers.');});
 };
 $('recharge-offers-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(!pay?.open)clearInterval(timer);});
 $('recharge-pack-pay-close').onclick=closePay;
 pay?.addEventListener('close',()=>{clearInterval(timer);if(dialog.open)void refresh().catch(()=>{});});

 $('recharge-pack-submit').onclick=async event=>{
  if(busy||!order)return;
  const trx=$('recharge-pack-trx').value.trim();
  if(!/^[a-z0-9]{5,40}$/i.test(trx)){payStatus.textContent=t('সঠিক ট্রানজ্যাকশন আইডি দিন।','Enter a valid transaction ID.');return;}
  const button=event.currentTarget,id=order.id;
  busy=true;button.disabled=true;payStatus.textContent='';
  try{
   const data=await api('wallet-mobile-pack-submit',{id,trx});
   if(order?.id===id){order={...order,...data.order,trx:trx.toUpperCase()};showDone(order);void refresh().catch(()=>{});}
  }catch(error){payStatus.textContent=error.code==='payment_used'?t('এই ট্রানজ্যাকশন আইডি আগে জমা হয়েছে।','This transaction ID has already been submitted.'):t('পেমেন্ট জমা হয়নি। আবার চেষ্টা করুন।','Payment could not be submitted. Try again.');}
  finally{busy=false;button.disabled=false;}
 };
}
