import {wireTrxInput,checkTrxInput,showTrxInvalid,clearTrxSignal,duplicateTrxMessage} from './trx-signal.js';
import {mobilePacks,rechargeNetworks} from './mobile-pack-catalog.js';
import {icons} from './brands.js';
import {validateTrx} from './trx-validate.js';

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
 let packs=[],orders=[],gateways=[],selectedChannel='',selectedProvider='',order=null,busy=false,timer,mismatchOk='';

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

 // Waiting countdown: 5 minutes from the server submit timestamp (epoch ms, UTC-safe).
 const WAIT_MS=5*60*1000;
 let countdownTimer=null;
 const isEnglish=()=>document.documentElement.lang==='en';
 function toEpochMs(v){
  if(v===null||v===undefined||v==='')return NaN;
  if(typeof v==='number'||/^\d+$/.test(String(v))){const n=Number(v);return n<1e11?n*1000:n;}
  let str=String(v).trim().replace(' ','T');
  if(!/(Z|[+-]\d{2}:?\d{2})$/i.test(str))str+='Z';
  return Date.parse(str);
 }
 function orderStartMs(row){const sub=toEpochMs(row?.submitted);return Number.isFinite(sub)?sub:toEpochMs(row?.created);}
 function waitRemaining(row,now=Date.now()){const end=toEpochMs(row?.countdown_ends_at);if(Number.isFinite(end))return end-now;const start=orderStartMs(row);return Number.isFinite(start)?WAIT_MS-(now-start):-1;}
 function clockText(ms){
  const total=Math.max(0,Math.ceil(ms/1000)),mm=String(Math.floor(total/60)).padStart(2,'0'),ss=String(total%60).padStart(2,'0');
  const txt=mm+':'+ss;
  return isEnglish()?txt:txt.replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[d]);
 }
 function statusText(row,now=Date.now()){
  if(row.status==='pending'&&waitRemaining(row,now)>0)return t('অপেক্ষমাণ','Waiting')+' · '+clockText(waitRemaining(row,now));
  return labels[row.status]||row.status;
 }
 function countdownActive(){
  const now=Date.now();
  const live=row=>row&&row.status==='pending'&&waitRemaining(row,now)>0;
  return (dialog.open&&orders.some(live))||(pay?.open&&live(order));
 }
 function stopCountdown(){if(countdownTimer){clearInterval(countdownTimer);countdownTimer=null;}}
 function tickCountdown(){
  if(!countdownActive()){stopCountdown();}
  const now=Date.now();
  document.querySelectorAll('[data-order-status]').forEach(el=>{
   const row=orders.find(o=>o.id===el.dataset.orderStatus)||(order&&order.id===el.dataset.orderStatus?order:null);
   if(row)el.textContent=statusText(row,now);
  });
  document.querySelectorAll('[data-order-wait-note]').forEach(el=>{
   const row=order&&order.id===el.dataset.orderWaitNote?order:orders.find(o=>o.id===el.dataset.orderWaitNote);
   if(!row)return;
   const rem=waitRemaining(row,now);
   el.textContent=row.status==='pending'&&rem>0?t('৫ মিনিটের মধ্যে প্রসেস হচ্ছে · ','Processing · ')+clockText(rem)+t(' বাকি',' left'):'';
   el.hidden=!el.textContent;
  });
 }
 function syncCountdown(){
  if(countdownActive()){if(!countdownTimer)countdownTimer=setInterval(tickCountdown,1000);}
  else stopCountdown();
  tickCountdown();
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
   const badge=make('b',row.status==='checkout'?t('পেমেন্ট দিন','Pay now'):statusText(row));if(row.status!=='checkout')badge.dataset.orderStatus=row.id;
   line.append(left,badge);
   if(row.status==='checkout'){line.type='button';line.onclick=()=>openPayment(row);}
   history.append(line);
  }
  syncCountdown();
 }

 async function refresh(){
  const data=await api('wallet-mobile-packs');
  packs=Array.isArray(data.packs)?data.packs:(data.available||[]).map(id=>mobilePacks.find(p=>p.id===id)).filter(Boolean);
  orders=Array.isArray(data.orders)?data.orders:[];
  if(Array.isArray(data.channels))gateways=data.channels;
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

 function gatewayChoices(row){
  const list=gateways.filter(g=>g&&g.id&&g.destination);
  if(list.length)return list;
  return [{id:'',provider:row.provider,destination:row.destination,account_type:row.account_type}];
 }
 function fillGateway(row){
  const box=$('recharge-pack-gateway');box.replaceChildren();
  const choices=gatewayChoices(row);
  let chosen=choices.find(g=>g.id&&g.id===selectedChannel)||choices.find(g=>g.provider===row.provider&&g.destination===row.destination)||choices[0];
  selectedChannel=chosen.id||'';selectedProvider=chosen.provider||row.provider||'';
  const methodOf=g=>g.account_type==='agent'?t('এজেন্ট · ক্যাশ আউট','Agent · Cash Out'):g.account_type==='merchant'?t('মার্চেন্ট · পেমেন্ট','Merchant · Payment'):t('পার্সোনাল · সেন্ড মানি','Personal · Send Money');
  box.append(make('p',choices.length>1?t('যেকোনো একটি পেমেন্ট মাধ্যম বেছে নিন','Choose any payment method'):t('পেমেন্ট মাধ্যম','Payment method'),'recharge-pack-gateway-title'));
  const grid=make('div',undefined,'recharge-pack-gateway-choices');
  grid.setAttribute('role','radiogroup');
  const detail=make('div',undefined,'recharge-pack-gateway-detail');
  const paint=()=>{
   [...grid.children].forEach(ch=>ch.setAttribute('aria-checked',String(ch.dataset.channel===(chosen.id||chosen.destination))));
   detail.replaceChildren();
   const line=make('div',undefined,'recharge-pack-gateway-row');
   const logo=icons[chosen.provider];
   line.append(logo?img(logo):make('span'));
   const info=make('div');
   info.append(make('small',(providers[chosen.provider]||chosen.provider)+' · '+methodOf(chosen)),make('div',chosen.destination,'recharge-pack-gateway-number'));
   const copy=make('button',t('কপি','Copy'));copy.type='button';
   const number=chosen.destination;
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(number);copy.textContent=t('কপি হয়েছে','Copied');setTimeout(()=>{copy.textContent=t('কপি','Copy');},1500);}catch{copy.textContent=t('কপি করা যায়নি','Copy failed');}};
   line.append(info,copy);
   detail.append(line,make('p',t('উপরের অ্যাডমিন নম্বরে ','Send exactly ')+money(row.amount)+t(' পাঠান (','  to the admin number above (')+methodOf(chosen)+t(')। তারপর নিচে ট্রানজ্যাকশন আইডি দিন।','), then enter the transaction ID below.')));
   $('recharge-pack-payment').textContent=packName(row.pack)+' · '+row.phone+' · '+money(row.amount)+' · '+(providers[chosen.provider]||chosen.provider)+' · '+methodOf(chosen)+' · '+chosen.destination;
  };
  for(const g of choices){
   const chip=make('button',undefined,'recharge-pack-gateway-choice');chip.type='button';chip.setAttribute('role','radio');
   chip.dataset.channel=g.id||g.destination;
   if(icons[g.provider])chip.append(img(icons[g.provider]));
   const txt=make('span');txt.append(make('strong',providers[g.provider]||g.provider),make('small',methodOf(g)));
   chip.append(txt);
   chip.onclick=()=>{chosen=g;selectedChannel=g.id||'';selectedProvider=g.provider||row.provider||'';clearTrxError();paint();};
   grid.append(chip);
  }
  box.append(grid,detail);
  paint();
 }

 const trxInput=$('recharge-pack-trx');
 function clearTrxError(){
  trxInput?.classList.remove('is-invalid');
  payStatus.classList.remove('is-error');
  payStatus.textContent='';
 }
 function showTrxError(msg){
  payStatus.textContent=msg;
  payStatus.classList.add('is-error');
  if(trxInput){
   trxInput.classList.remove('is-invalid');
   void trxInput.offsetWidth;
   trxInput.classList.add('is-invalid');
   trxInput.focus();
  }
 }
 trxInput?.addEventListener('input',clearTrxError);
 if(trxInput)wireTrxInput(trxInput,()=>selectedProvider||order?.provider||'',{expectedLength:p=>p==='bkash'?10:8});

 function showPayment(row){
  order=row;selectedChannel='';selectedProvider=row.provider||'';
  fillSummary(row,true);
  fillGateway(row);
  checkout.hidden=false;
  $('recharge-pack-pay-done').hidden=true;
  if(trxInput)trxInput.value='';
  clearTrxError();
 }
 function openPayment(row){showPayment(row);if(!pay.open)pay.showModal();}

 function showDone(row){
  order=row;
  checkout.hidden=true;
  const done=$('recharge-pack-pay-done');done.hidden=false;done.replaceChildren();
  if(Number(row.sms_verified)===1){done.append(make('span',t('✓ SMS ভেরিফায়েড','✓ SMS Verified'),'recharge-pack-sms-badge'));}
  const st=make('strong',statusText(row));st.dataset.orderStatus=row.id;done.append(st);
  const note=make('span','','recharge-pack-wait-note');note.dataset.orderWaitNote=row.id;done.append(note);
  done.append(make('span',packName(row.pack)+' · '+row.phone));
  if(row.trx)done.append(make('span','TrxID: '+row.trx));
  done.append(make('small',t('অর্ডার আইডি: ','Order ID: ')+String(row.id).slice(0,8).toUpperCase()));
  syncCountdown();
  if(['pending','processing'].includes(row.status))done.append(make('span',t('পেমেন্ট যাচাইয়ের পর প্যাক চালু হবে।','The pack will be activated after payment verification.')));
 }

 function closePay(){clearInterval(timer);if(pay?.open)pay.close();}

 let checkoutPromise=null,checkoutSeq=0;
 function previewOrder(p,v){
  const g=gateways.find(x=>x&&x.id&&x.destination)||orders.find(o=>o.destination)||{};
  return {id:'',pack:p.id,network:v.network,phone:v.phone,amount:Math.round(Number(p.price||0)*100),provider:g.provider||'',destination:g.destination||'',account_type:g.account_type||'',status:'checkout',pendingCheckout:true};
 }
 // GB-50: open the payment section synchronously on tap using cached pack + gateway data;
 // the server checkout row is created in the background and attached when it arrives.
 function startCheckout(p){
  const v=validateRecipient();
  if(!v)return;
  if(p.network&&p.network!==v.network){status.textContent=t('এই প্যাকটি শুধু '+(operatorNames[p.network]||p.network)+' এর জন্য।','This pack is only for '+(operatorNames[p.network]||p.network)+'.');return;}
  const seq=++checkoutSeq;
  openPayment(previewOrder(p,v));
  if(!gateways.length){const box=$('recharge-pack-gateway');if(box&&!box.textContent.trim())box.append(make('p',t('পেমেন্ট মাধ্যম লোড হচ্ছে…','Loading payment methods…'),'recharge-pack-gateway-title'));}
  checkoutPromise=api('wallet-mobile-pack-checkout',{pack:p.id,network:v.network,phone:v.phone}).then(data=>{
   if(seq!==checkoutSeq)return data;
   if(Array.isArray(data.channels))gateways=data.channels;
   if(order&&order.pendingCheckout&&pay?.open){
    const typed=trxInput?trxInput.value:'',keepChannel=selectedChannel;
    order={...data.order,pendingCheckout:false};
    fillSummary(order,true);
    if(keepChannel)selectedChannel=keepChannel;
    fillGateway(order);
    if(trxInput)trxInput.value=typed;
   }
   return data;
  },e=>{
   if(seq===checkoutSeq){
    const msg=e?.code==='pack_unavailable'?t('এই প্যাকটি এখন কেনা যাচ্ছে না।','This pack is not available right now.'):t('পেমেন্টের তথ্য পাওয়া যায়নি।','Payment details are unavailable.');
    if(pay?.open)showTrxError(msg);else status.textContent=msg;
   }
   throw e;
  });
  checkoutPromise.catch(()=>{});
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
 dialog.addEventListener('close',()=>{if(!pay?.open)clearInterval(timer);syncCountdown();});
 window.addEventListener('pagehide',stopCountdown);
 $('recharge-pack-pay-close').onclick=closePay;
 pay?.addEventListener('close',()=>{clearInterval(timer);syncCountdown();if(dialog.open)void refresh().catch(()=>{});});

 $('recharge-pack-submit').onclick=async event=>{
  if(busy||!order)return;
  const rawTrx=trxInput?trxInput.value:'';
  if(!checkTrxInput(trxInput,selectedProvider||order.provider||'',{showEmpty:true})){trxInput?.focus();return;}
  const trx=String(rawTrx).trim().toUpperCase();
  const button=event.currentTarget;
  busy=true;button.disabled=true;clearTrxError();
  if(order.pendingCheckout||!order.id){
   try{await checkoutPromise;}catch{}
   if(!order||order.pendingCheckout||!order.id){busy=false;button.disabled=false;if(!payStatus.textContent)showTrxError(t('পেমেন্টের তথ্য পাওয়া যায়নি।','Payment details are unavailable.'));return;}
  }
  const id=order.id;
  try{
   const data=await api('wallet-mobile-pack-submit',selectedChannel?{id,trx,channel:selectedChannel}:{id,trx});
   if(order?.id===id){
    order={...order,...data.order,trx,sms_verified:data.sms_verified?1:Number(data.order?.sms_verified||0)};
    showDone(order);
    void refresh().catch(()=>{});
   }
  }catch(error){
   const code=error?.code||'';
   let msg=t('পেমেন্ট জমা হয়নি। আবার চেষ্টা করুন।','Payment could not be submitted. Try again.');
   if(code==='payment_used')msg=t('এই ট্রানজ্যাকশন আইডি আগেই ব্যবহার করা হয়েছে।','This Transaction ID has already been used.');
   else if(code==='sms_not_found')msg=t('এই পেমেন্টের কোনো SMS পাওয়া যায়নি। পেমেন্ট করে কয়েক সেকেন্ড পর আবার সঠিক TrxID দিন।','No matching payment SMS was found yet. Complete payment and try again after a few seconds.');
   else if(code==='amount_mismatch')msg=t('পেমেন্টের টাকার পরিমাণ প্যাকের দামের সাথে মেলেনি। সঠিক পরিমাণ পাঠিয়ে আবার চেষ্টা করুন।','Payment amount does not match the pack price.');
   else if(code==='invalid_trx'||code==='trx_required')msg=(isEnglish()?error?.message_en:error?.message_bn)||t('সঠিক পেমেন্টের আসল ট্রানজ্যাকশন আইডি (TrxID) দিন।','Enter a valid payment Transaction ID (TrxID).');
   else if(code==='channel_unavailable')msg=t('এই পেমেন্ট মাধ্যমটি এখন বন্ধ আছে। অন্য একটি মাধ্যম বেছে নিন।','This payment method is currently unavailable. Choose another one.');
   showTrxError(code==='payment_used'?duplicateTrxMessage():msg);
   if(['payment_used','invalid_trx','trx_required','sms_not_found'].includes(code))showTrxInvalid(trxInput,code==='payment_used'?duplicateTrxMessage():msg);
  }
  finally{busy=false;button.disabled=false;}
 };

 // ===== Mobile Recharge animated offer slider (admin-controlled pack catalogue) =====
 const slider=$('recharge-offer-slider'), viewport=$('recharge-offer-viewport'), track=$('recharge-offer-track'), dots=$('recharge-offer-dots');
 const rechargeView=$('recharge-view');
 const SLIDE_MS=3000;
 const bnDigits=v=>document.documentElement.lang==='en'?String(v):String(v).replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[d]);
 const motifs=[
  // rocket + speed lines
  '<path d="M262 34c14 4 26 16 30 30l-30 30-18-6-6-18z" fill="#fff" opacity=".22"/><circle cx="272" cy="58" r="6" fill="#fde047" opacity=".8"/><path d="M236 92l-18 18M228 78l-26 8M250 100l-8 26" stroke="#fde047" stroke-width="3" stroke-linecap="round" opacity=".7"/>',
  // gift + confetti
  '<rect x="236" y="56" width="62" height="46" rx="6" fill="#fff" opacity=".2"/><rect x="230" y="44" width="74" height="14" rx="4" fill="#fde047" opacity=".55"/><path d="M267 44v58" stroke="#fff" stroke-width="5" opacity=".45"/><circle cx="222" cy="34" r="3" fill="#fde047"/><circle cx="300" cy="30" r="3.5" fill="#fff" opacity=".8"/><circle cx="214" cy="100" r="3" fill="#fff" opacity=".7"/>',
  // signal waves / globe
  '<circle cx="286" cy="104" r="8" fill="#fde047" opacity=".85"/><path d="M262 104a24 24 0 0 1 24-24M244 104a42 42 0 0 1 42-42M226 104a60 60 0 0 1 60-60" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".35"/>',
  // diamond
  '<path d="M246 44h44l16 18-38 44-38-44z" fill="#fff" opacity=".2"/><path d="M246 44l22 62 22-62M230 62h76" fill="none" stroke="#fde047" stroke-width="2.5" opacity=".7"/>',
  // lightning
  '<path d="M276 22l-34 52h24l-12 40 40-58h-26z" fill="#fde047" opacity=".55"/><path d="M214 40l-10 16M310 96l10-14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>',
  // flame burst
  '<path d="M270 24c6 18 26 24 22 48-2 18-16 30-30 30s-26-12-24-28c1-10 8-14 10-24 6 6 8 10 8 10s4-20 14-36z" fill="#fde047" opacity=".38"/><circle cx="222" cy="40" r="3" fill="#fff" opacity=".7"/><circle cx="306" cy="100" r="3" fill="#fff" opacity=".7"/>',
  // star + shield
  '<path d="M268 26l26 10v26c0 20-12 34-26 42-14-8-26-22-26-42V36z" fill="#fff" opacity=".18"/><path d="M268 44l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#fde047" opacity=".75"/>',
  // orbit rings
  '<circle cx="270" cy="66" r="18" fill="#fde047" opacity=".45"/><ellipse cx="270" cy="66" rx="44" ry="16" fill="none" stroke="#fff" stroke-width="3" opacity=".4" transform="rotate(-24 270 66)"/><ellipse cx="270" cy="66" rx="44" ry="16" fill="none" stroke="#fff" stroke-width="2" opacity=".25" transform="rotate(30 270 66)"/>',
  // sparkles + ribbon
  '<path d="M222 100c30-40 60 10 92-34" fill="none" stroke="#fde047" stroke-width="5" stroke-linecap="round" opacity=".45"/><path d="M250 30l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fff" opacity=".75"/><path d="M296 84l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff" opacity=".6"/>',
  // crown
  '<path d="M234 92l-8-44 22 18 18-30 18 30 22-18-8 44z" fill="#fde047" opacity=".45"/><rect x="234" y="94" width="64" height="8" rx="3" fill="#fff" opacity=".4"/>',
 ];
 const badges=[
  ['🔥','হট ডিল','Hot deal'],['🎁','বোনাস অফার','Bonus offer'],['⚡','সুপার স্পিড','Super speed'],['🚀','আনলিমিটেড বুস্ট','Unlimited boost'],['💎','মেগা প্যাক','Mega pack'],
  ['📶','ডাটা ধামাকা','Data blast'],['🌟','বেস্ট ভ্যালু','Best value'],['🎯','স্পেশাল প্যাক','Special pack'],['👑','প্রিমিয়াম প্যাক','Premium pack'],['✨','এক্সক্লুসিভ','Exclusive'],
 ];
 let slideCount=0,slideTimer=null,slidePaused=false,slideStartX=null,slideMoved=false,slideLoading=false;

 function slideArt(i){
  const flip=i%3===1;
  const wave=flip
   ? '<path d="M0 0h120c-30 40-10 80-60 132H0z" fill="#fff" opacity=".08"/><circle cx="40" cy="118" r="46" fill="#fde047" opacity=".10"/>'
   : '<path d="M0 104c70-26 150 22 330-18v46H0z" fill="#fff" opacity=".10"/><circle cx="300" cy="10" r="54" fill="#fff" opacity=".07"/>';
  return '<svg class="recharge-offer-art" viewBox="0 0 330 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'+wave+(flip?'<g transform="translate(-200 0)">':'')+motifs[i%motifs.length]+(flip?'</g>':'')+'</svg>';
 }
 function packTitle(p){
  if(p.title)return p.title;
  return (p.gb?bnDigits(p.gb)+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+bnDigits(p.days)+t(' দিন',' days');
 }
 // Seamless one-direction loop: track = [cloneLast, ...real slides, cloneFirst] when n>1.
 let trackPos=0,wrapTimer=null,looping=false;
 function buildSlide(p,i,clone){
  const slide=make('button');slide.type='button';
  slide.className='recharge-offer-slide tone-'+(i%10)+(i%3===1?' layout-flip':'');
  slide.dataset.pack=p.id;
  slide.setAttribute('aria-roledescription','slide');
  slide.setAttribute('aria-label',packTitle(p)+' · '+money(p.price*100));
  if(clone){slide.setAttribute('aria-hidden','true');slide.tabIndex=-1;slide.dataset.clone='1';}
  slide.insertAdjacentHTML('afterbegin',slideArt(i));
  const copy=make('span',undefined,'recharge-offer-copy');
  const [emoji,bn,en2]=badges[i%badges.length];
  copy.append(make('span',emoji+' '+t(bn,en2),'recharge-offer-pill'));
  copy.append(make('strong',packTitle(p),'recharge-offer-title'));
  copy.append(make('span',p.network?(operatorNames[p.network]||p.network):t('সব অপারেটরে','All operators'),'recharge-offer-sub'));
  const side=make('span',undefined,'recharge-offer-side');
  const logos=make('span',undefined,'recharge-offer-logos');
  if(p.logo&&p.logo.startsWith('/images/'))logos.append(img(p.logo));
  else if(p.network)logos.append(img(operatorLogo(p.network)));
  else for(const n of rechargeNetworks)logos.append(img(operatorLogo(n)));
  side.append(logos,make('strong',money(p.price*100),'recharge-offer-price'),make('span',t('কিনুন →','Buy →'),'recharge-offer-cta'));
  slide.append(copy,side);
  slide.onclick=()=>{if(slideMoved){slideMoved=false;return;}void openPackFromSlider(p.id);};
  return slide;
 }
 function renderSlides(items){
  if(!slider)return;
  clearWrap();
  track.replaceChildren();dots.replaceChildren();
  slideCount=items.length;
  looping=slideCount>1;
  slider.hidden=!slideCount;
  slider.classList.toggle('many-dots',slideCount>10);
  if(looping)track.append(buildSlide(items[slideCount-1],slideCount-1,true));
  items.forEach((p,i)=>{
   track.append(buildSlide(p,i,false));
   const dot=make('button');dot.type='button';dot.setAttribute('aria-label',t('অফার ','Offer ')+(i+1));
   dot.onclick=()=>{goToReal(i);restartSlider();};
   dots.append(dot);
  });
  if(looping)track.append(buildSlide(items[0],0,true));
  trackPos=looping?1:0;
  paintSlide(false);
  restartSlider();
 }
 function logicalIndex(){
  if(!slideCount)return 0;
  if(!looping)return 0;
  if(trackPos<=0)return slideCount-1;
  if(trackPos>=slideCount+1)return 0;
  return trackPos-1;
 }
 function paintSlide(animate=true){
  if(!slideCount)return;
  track.style.transition=animate?'':'none';
  track.style.transform='translateX(-'+(trackPos*100)+'%)';
  if(!animate){void track.offsetWidth;track.style.transition='';}
  const active=logicalIndex();
  [...dots.children].forEach((d,i)=>{if(i===active)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current');});
  if(slideCount>10){
   slider.dataset.counter=(active+1)+' / '+slideCount;
   const d=dots.children[active];
   if(d&&dots.scrollWidth>dots.clientWidth)dots.scrollTo({left:d.offsetLeft-dots.clientWidth/2+d.offsetWidth/2,behavior:'smooth'});
  }else delete slider.dataset.counter;
 }
 function clearWrap(){if(wrapTimer){clearTimeout(wrapTimer);wrapTimer=null;}}
 // Silent jump from a cloned edge back to the matching real slide (no visible rewind).
 function normalizeLoop(){
  clearWrap();
  if(!looping)return;
  if(trackPos>=slideCount+1){trackPos=1;paintSlide(false);}
  else if(trackPos<=0){trackPos=slideCount;paintSlide(false);}
 }
 function scheduleWrapFallback(){
  clearWrap();
  wrapTimer=setTimeout(normalizeLoop,700);
 }
 function stepSlide(delta){
  if(slideCount<2)return;
  normalizeLoop();
  trackPos+=delta;
  if(trackPos>slideCount+1)trackPos=slideCount+1;
  if(trackPos<0)trackPos=0;
  paintSlide(true);
  if(trackPos===slideCount+1||trackPos===0)scheduleWrapFallback();
 }
 function goToReal(i){
  if(!slideCount)return;
  normalizeLoop();
  const real=((i%slideCount)+slideCount)%slideCount;
  trackPos=looping?real+1:0;
  paintSlide(true);
 }
 if(track)track.addEventListener('transitionend',e=>{
  if(e.target!==track||e.propertyName!=='transform')return;
  if(looping&&(trackPos===slideCount+1||trackPos===0))normalizeLoop();
 });
 function sliderVisible(){return !!slider&&!slider.hidden&&slideCount>1&&!document.hidden&&rechargeView&&!rechargeView.hidden&&!dialog.open&&!pay?.open;}
 function stopSlider(){if(slideTimer){clearInterval(slideTimer);slideTimer=null;}}
 function restartSlider(){
  stopSlider();
  if(slidePaused||!sliderVisible())return;
  slideTimer=setInterval(()=>{if(!sliderVisible()){stopSlider();return;}stepSlide(1);},SLIDE_MS);
 }
 const pauseSlider=()=>{slidePaused=true;stopSlider();};
 const resumeSlider=()=>{slidePaused=false;restartSlider();};
 if(slider){
  viewport.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')pauseSlider();});
  viewport.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')resumeSlider();});
  viewport.addEventListener('pointerdown',e=>{slideStartX=e.clientX;slideMoved=false;pauseSlider();});
  viewport.addEventListener('pointermove',e=>{if(slideStartX!==null&&Math.abs(e.clientX-slideStartX)>8)slideMoved=true;});
  const endSwipe=e=>{
   if(slideStartX!==null){const dx=e.clientX-slideStartX;if(Math.abs(dx)>36)stepSlide(dx<0?1:-1);}
   slideStartX=null;
   setTimeout(()=>{slideMoved=false;resumeSlider();},60);
  };
  viewport.addEventListener('pointerup',endSwipe);
  viewport.addEventListener('pointercancel',()=>{slideStartX=null;slideMoved=false;resumeSlider();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSlider();else if(rechargeView&&!rechargeView.hidden)void loadSlider();else restartSlider();});
  window.addEventListener('focus',()=>{if(rechargeView&&!rechargeView.hidden&&!document.hidden)void loadSlider();});
  if(rechargeView)new MutationObserver(()=>{if(!rechargeView.hidden)void loadSlider();else stopSlider();}).observe(rechargeView,{attributes:true,attributeFilter:['hidden']});
  dialog.addEventListener('close',()=>restartSlider());
  pay?.addEventListener('close',()=>restartSlider());
  window.addEventListener('pagehide',stopSlider);
  window.addEventListener('pageshow',()=>void loadSlider());
 }
 async function loadSlider(){
  if(!slider||slideLoading)return;
  slideLoading=true;
  try{await refresh();renderSlides(packs);}
  catch{slider.hidden=true;stopSlider();}
  finally{slideLoading=false;}
 }

 function operatorForPhone(phone){
  const pre=phone.slice(0,3);
  return Object.keys(prefixes).find(k=>prefixes[k].includes(pre))||'';
 }
 function openOffersDialog(){
  order=null;status.textContent='';mismatchOk='';ordersBox.open=false;
  if(!dialog.open)dialog.showModal();
 }
 async function openPackFromSlider(packId){
  stopSlider();
  const pack=packs.find(p=>p.id===packId);
  const typed=normalizeNumber($('recharge-query').value);
  openOffersDialog();
  networkSelect.value='';
  phoneInput.value=/^01[3-9][0-9]{8}$/.test(typed)?typed:normalizeNumber($('recharge-query').value);
  if(pack?.network)networkSelect.value=pack.network;
  else if(/^01[3-9][0-9]{8}$/.test(phoneInput.value))networkSelect.value=operatorForPhone(phoneInput.value);
  paintChips();
  // GB-50: render from already-loaded packs immediately; refresh in the background.
  renderPacks();renderOrders();
  const bgRefresh=refresh().catch(()=>{if(!packs.length)status.textContent=t('অফার লোড হয়নি।','Could not load offers.');});
  if(!packs.length)await bgRefresh;
  const target=packs.find(p=>p.id===packId);
  const card=list.querySelector('[data-pack-card="'+CSS.escape(packId)+'"]');
  const ready=target&&networkSelect.value&&/^01[3-9][0-9]{8}$/.test(normalizeNumber(phoneInput.value));
  if(ready){
   // Operator + valid number already known: go straight to the Buy payment popup.
   const expected=prefixes[networkSelect.value]||[];
   const phone=normalizeNumber(phoneInput.value);
   if(expected.length&&!expected.includes(phone.slice(0,3)))mismatchOk=networkSelect.value+'|'+phone;
   startCheckout(target);
   if(pay?.open)return;
  }
  if(card){
   card.scrollIntoView({block:'center',behavior:'smooth'});
   card.classList.remove('is-targeted');void card.offsetWidth;card.classList.add('is-targeted');
   setTimeout(()=>card.classList.remove('is-targeted'),2200);
  }
  if(!networkSelect.value)chips[0]?.focus({preventScroll:true});
  else if(!/^01[3-9][0-9]{8}$/.test(normalizeNumber(phoneInput.value)))phoneInput.focus({preventScroll:true});
  else card?.querySelector('[data-recharge-pack]')?.focus({preventScroll:true});
 }
 void loadSlider();
}

