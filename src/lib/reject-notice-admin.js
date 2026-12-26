// GB-50 Admin: rejection reason prompt + রিজেক্ট নোটিশ বোর্ড panel.
const en=()=>document.documentElement.lang==='en';
const t=(bn,eng)=>en()?eng:bn;
const PRESETS=[['ভুল TrxID','Wrong TrxID'],['পেমেন্ট পাওয়া যায়নি','Payment not received'],['ভুল নম্বর','Wrong number'],['অপর্যাপ্ত তথ্য','Insufficient information']];

export function askRejectReason(){
 return new Promise(resolve=>{
  document.querySelector('.gp-reject-dialog')?.remove();
  const d=document.createElement('dialog');d.className='gp-reject-dialog';
  d.innerHTML='<form method="dialog" class="gp-reject-form"><h3></h3><div class="gp-reject-chips"></div><textarea maxlength="300" rows="3"></textarea><div class="gp-reject-actions"><button type="button" class="gp-btn-reject gp-reject-ok"></button><button type="button" class="gp-reject-cancel"></button></div></form>';
  d.querySelector('h3').textContent=t('রিজেক্ট কারণ নোটিশ বোর্ড','Rejection Reason Notice Board');
  const ta=d.querySelector('textarea');ta.placeholder=t('রিজেক্টের কারণ লিখুন (ইউজার এটি দেখতে পাবেন)','Write the rejection reason (the user will see it)');
  const chips=d.querySelector('.gp-reject-chips');
  for(const [bn,eng] of PRESETS){const c=document.createElement('button');c.type='button';c.className='gp-reject-chip';c.textContent=t(bn,eng);c.onclick=()=>{ta.value=t(bn,eng);ta.focus();};chips.append(c);}
  const ok=d.querySelector('.gp-reject-ok');ok.textContent=t('কারণসহ রিজেক্ট করুন','Reject with reason');
  const cancel=d.querySelector('.gp-reject-cancel');cancel.textContent=t('ফিরে যান','Back');
  let done=false;const finish=v=>{if(done)return;done=true;d.close();d.remove();resolve(v);};
  ok.onclick=()=>{const v=ta.value.trim();if(!v){ta.focus();return;}finish(v);};
  cancel.onclick=()=>finish(null);
  d.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
  document.body.append(d);d.showModal();ta.focus();
 });
}

function isRejectBody(b,url){
 if(!b)return false;
 if(b.action==='ledger-action'&&['reject','refund'].includes(b.decision))return 'body';
 if(b.action==='ledger-bank-review'&&b.decision==='reject')return 'body';
 if(b.action==='ledger-bill-review'&&b.status==='refunded')return 'bill';
 if(b.action==='ledger-mobile-pack-review'&&b.decision==='reject')return 'body';
 if(b.action==='ledger-manual-review'&&b.decision==='rejected')return 'body';
 if(b.action==='decide'&&b.status==='rejected')return 'body';
 if(/\/api\/admin\/auto-recharge\/[a-f0-9-]{36}\/reject/i.test(url))return 'auto';
 return false;
}

export function installRejectReasonHook(){
 if(window.__gpRejectHook)return;window.__gpRejectHook=true;
 const orig=window.fetch.bind(window);
 window.fetch=async(input,init)=>{
  try{
   const url=typeof input==='string'?input:input?.url||'';
   const method=String(init?.method||(typeof input!=='string'&&input?.method)||'GET').toUpperCase();
   if(method==='POST'&&typeof init?.body==='string'&&(url.includes('/app/control')||url.includes('/api/admin/auto-recharge/'))){
    let b=null;try{b=JSON.parse(init.body);}catch{}
    const kind=isRejectBody(b,url);
    if(kind){
     const reason=await askRejectReason();
     if(reason===null)return new Response(JSON.stringify({code:'reject_cancelled',error:'reject_cancelled'}),{status:409,headers:{'content-type':'application/json'}});
     b.reject_reason=reason;
     if(kind==='auto'&&!String(b.admin_note||'').trim())b.admin_note=reason;
     if(kind==='bill'&&!String(b.note||'').trim())b.note=reason;
     init={...init,body:JSON.stringify(b)};
    }
   }
  }catch{}
  return orig(input,init);
 };
}

async function api(action,data={}){
 const r=await fetch('/app/control',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({...data,action})});
 if(!r.ok)throw new Error('HTTP '+r.status);
 return r.json();
}
const KIND={deposit:['অ্যাড মানি','Add Money'],external:['সেন্ড মানি / ক্যাশ আউট','Send Money / Cash Out'],recharge:['মোবাইল রিচার্জ','Mobile Recharge'],bank:['ব্যাংক ট্রান্সফার','Bank transfer'],bill:['বিল পে','Bill Pay'],mobile_pack:['ইন্টারনেট প্যাক','Internet Pack'],auto_recharge:['অটো রিচার্জ','Auto Recharge'],manual_credit:['ওয়ালেট ক্রেডিট','Wallet credit'],other:['অন্যান্য','Other']};

export function mountRejectNoticeBoard(){
 const panel=document.getElementById('panel');if(!panel||document.getElementById('reject-notice-admin'))return;
 const sec=document.createElement('section');sec.id='reject-notice-admin';
 sec.innerHTML='<div class="gp-rn-head"><h2></h2><button type="button" class="gp-rn-refresh"></button></div><p class="gp-rn-status" role="status"></p><div class="gp-rn-list"></div>';
 sec.querySelector('h2').textContent=t('রিজেক্ট নোটিশ বোর্ড','Rejection Notice Board');
 sec.querySelector('.gp-rn-refresh').textContent=t('রিফ্রেশ','Refresh');
 const anchor=document.getElementById('admin-review-board');
 if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(sec,anchor.nextSibling);else panel.querySelector('main')?.append(sec);
 const nav=panel.querySelector('.admin-nav-grid');
 if(nav&&!nav.querySelector('[data-admin-nav="reject-notice-admin"]')){const a=document.createElement('a');a.href='#reject-notice-admin';a.dataset.adminNav='reject-notice-admin';a.innerHTML='<span aria-hidden="true">🛑</span><strong></strong>';a.querySelector('strong').textContent=t('রিজেক্ট নোটিশ বোর্ড','Rejection notices');a.addEventListener('click',e=>{e.preventDefault();a.dispatchEvent(new CustomEvent('gp-open-reject-board',{bubbles:true}));});nav.append(a);}
 const list=sec.querySelector('.gp-rn-list'),status=sec.querySelector('.gp-rn-status');
 async function load(){
  try{
   const d=await api('ledger-reject-notices');list.replaceChildren();
   for(const n of d.notices||[]){
    const card=document.createElement('article');card.className='gp-rn-card';
    const k=KIND[n.kind]||KIND.other;
    const title=document.createElement('strong');title.textContent=t(k[0],k[1])+' · ৳'+(Number(n.amount||0)/100).toFixed(2);
    const who=document.createElement('p');who.textContent=(n.user_name||t('ব্যবহারকারী','User'))+(n.user_phone?' · '+n.user_phone:'')+' · '+new Date(n.updated||n.created).toLocaleString('en-GB');
    const reason=document.createElement('p');reason.className='gp-rn-reason';reason.textContent=t('কারণ: ','Reason: ')+n.reason;
    const edit=document.createElement('button');edit.type='button';edit.className='gp-rn-edit';edit.textContent=t('কারণ সম্পাদনা','Edit reason');
    edit.onclick=async()=>{const v=await askRejectReason();if(v===null)return;try{await api('ledger-reject-notice-save',{id:n.id,reason:v});status.textContent=t('নোটিশ আপডেট হয়েছে।','Notice updated.');await load();}catch{status.textContent=t('আপডেট হয়নি।','Update failed.');}};
    card.append(title,who,reason,edit);list.append(card);
   }
   if(!(d.notices||[]).length)list.textContent=t('এখনো কোনো রিজেক্ট নোটিশ নেই।','No rejection notices yet.');
  }catch{status.textContent=t('নোটিশ লোড হয়নি।','Could not load notices.');}
 }
 sec.querySelector('.gp-rn-refresh').onclick=()=>void load();
 const panelObs=new MutationObserver(()=>{if(!panel.hidden){void load();panelObs.disconnect();}});
 if(panel.hidden)panelObs.observe(panel,{attributes:true,attributeFilter:['hidden']});else void load();
}
