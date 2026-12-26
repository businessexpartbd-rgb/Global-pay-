// GB-54 Admin payment confirmation tile and popup.
const en=()=>document.documentElement.lang==='en';
const t=(bn,eng)=>en()?eng:bn;
const taka=n=>(Number(n||0)/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const providers={bkash:'bKash',nagad:'Nagad',rocket:'Rocket',upay:'Upay'};

async function api(action,data={}){
 const r=await fetch('/app/control',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({...data,action})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok) throw new Error(d.code||'failed');
 return d;
}
async function copyText(value){
 try{await navigator.clipboard.writeText(String(value));return true}catch{return false}
}

export function mountPaymentConfirmation(){
 const panel=document.getElementById('panel');
 if(!panel||document.getElementById('payment-confirm-admin'))return;
 const sec=document.createElement('section');
 sec.id='payment-confirm-admin';
 sec.hidden=true;
 sec.innerHTML='<h2></h2><p class="gp-pc-status" role="status"></p><div class="gp-pc-list"></div>';
 sec.querySelector('h2').textContent=t('পেমেন্ট কনফার্মেশন','Payment confirmation');
 panel.append(sec);
 const nav=panel.querySelector('.admin-nav-grid');
 if(nav&&!nav.querySelector('[data-admin-nav="payment-confirm-admin"]')){
  const a=document.createElement('a');
  a.href='#payment-confirm-admin';
  a.dataset.adminNav='payment-confirm-admin';
  a.innerHTML='<span aria-hidden="true">✅</span><strong></strong>';
  a.querySelector('strong').textContent=t('পেমেন্ট কনফার্মেশন','Payment confirmation');
  const reject=nav.querySelector('[data-admin-nav="reject-notice-admin"]');
  if(reject) reject.after(a); else nav.append(a);
  a.addEventListener('click',e=>{e.preventDefault();openPaymentConfirm();});
 }
}

function openPaymentConfirm(){
 document.getElementById('gp-payment-confirm-dialog')?.remove();
 const d=document.createElement('dialog');
 d.id='gp-payment-confirm-dialog';
 d.className='gp-payment-confirm-dialog';
 const head=document.createElement('div');
 head.className='gp-pc-head';
 const h=document.createElement('h2');
 h.textContent=t('পেমেন্ট কনফার্মেশন','Payment confirmation');
 const x=document.createElement('button');
 x.type='button'; x.textContent='✕'; x.onclick=()=>d.close();
 head.append(h,x);
 const status=document.createElement('p');
 status.className='gp-pc-status'; status.setAttribute('role','status');
 const list=document.createElement('div');
 list.className='gp-pc-list';
 d.append(head,status,list);
 d.addEventListener('close',()=>d.remove());
 document.body.append(d);
 d.showModal();
 void loadConfirmations(list,status);
}

async function loadConfirmations(list,status){
 status.textContent=t('লোড হচ্ছে…','Loading…');
 try{
  const [queue,history]=await Promise.all([api('ledger-queue'),api('ledger-history',{search:'',provider:'',status:''})]);
  const rows=[];
  const seen=new Set();
  for(const o of [...(queue.pending||[]),...(history.rows||queue.all||[])]){
   if(o.kind!=='deposit'||seen.has(o.id)) continue;
   seen.add(o.id); rows.push(o);
  }
  rows.sort((a,b)=>Number(b.created||0)-Number(a.created||0));
  list.replaceChildren();
  for(const row of rows.slice(0,40)) list.append(confirmCard(row,list,status));
  status.textContent=rows.length?t('সাম্প্রতিক ডিপোজিট','Recent deposits'):t('কোনো ডিপোজিট নেই।','No deposits.');
 }catch{
  status.textContent=t('তালিকা লোড হয়নি।','Could not load.');
 }
}

function confirmCard(row,list,status){
 const card=document.createElement('article');
 card.className='gp-pc-card';
 const sender=String(row.sms_sender_number||row.sender||'').trim();
 const line=(label,value,copy)=>{
  const p=document.createElement('p'); p.className='gp-pc-line';
  const s=document.createElement('span'); s.textContent=label;
  const b=document.createElement('b'); b.textContent=value||'—';
  p.append(s,b);
  if(copy&&value){
   const btn=document.createElement('button'); btn.type='button'; btn.className='gp-copy-btn';
   btn.textContent=t('নম্বর কপি','Copy number');
   btn.onclick=async()=>{await copyText(value); btn.textContent=t('কপি হয়েছে ✓','Copied ✓');};
   p.append(btn);
  }
  return p;
 };
 card.append(line(t('প্রেরক নম্বর','Sender number'),sender,true));
 if(row.sms_sender_number){const badge=document.createElement('p'); badge.className='gp-sms-badge is-ok'; badge.textContent=t('SMS থেকে প্রাপ্ত','From SMS'); card.append(badge);}
 card.append(line(t('ওয়ালেট আইডি','Wallet ID'),row.support_code||row.uid||'—',false));
 card.append(line(t('টাকার পরিমাণ ও মাধ্যম','Amount and method'),'৳'+taka(row.amount)+' · '+(providers[row.provider]||row.provider||''),false));
 const banner=document.createElement('p');
 banner.className='gp-pc-confirmed';
 banner.textContent=t('✓ এটি ইউজারের ওয়ালেটে যুক্ত হয়েছে','✓ Added to the user wallet');
 if(row.status==='completed') card.append(banner);
 if(row.status==='pending'){
  const ok=document.createElement('button');
  ok.type='button'; ok.className='gp-btn-approve gp-pc-confirm';
  ok.textContent=t('ওয়ালেটে কনফার্ম করুন','Confirm to wallet');
  ok.onclick=async()=>{
   ok.disabled=true;
   try{
    await api('ledger-action',{id:row.id,decision:'approve',amount:row.amount,confirmed:true});
    ok.remove();
    card.append(banner);
   }catch{ok.disabled=false; status.textContent=t('কনফার্ম হয়নি।','Not confirmed.');}
  };
  card.append(ok);
 }
 const details=document.createElement('details');
 details.className='gp-pc-details';
 const sum=document.createElement('summary');
 sum.textContent=t('বিস্তারিত লেনদেন হিস্ট্রি','Transaction details');
 details.append(sum);
 const bits=[
  [t('নাম','Name'),row.user_name||'—'],
  [t('স্ট্যাটাস','Status'),row.status||'—'],
  ['TrxID',row.trx||'—'],
  [t('সময়','Time'),row.created?new Date(Number(row.created)).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'}):'—'],
 ];
 for(const [k,v] of bits){const p=document.createElement('p'); p.textContent=k+': '+v; details.append(p);}
 card.append(details);
 return card;
}
