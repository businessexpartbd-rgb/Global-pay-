import {mobilePacks} from './mobile-pack-catalog.js';

export function wireMobilePackAdmin({api,t,isActive}){
 const $=id=>document.getElementById(id);
 const status=$('mobile-pack-admin-status'),configs=$('mobile-pack-admin-config'),orders=$('mobile-pack-admin-orders');
 const make=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
 const label=p=>(p.gb?p.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+p.days+t(' দিন',' days')+' · ৳'+p.price;
 const networks={gp:'Grameenphone',robi:'Robi',airtel:'Airtel',banglalink:'Banglalink',teletalk:'Teletalk'};
 const labels={pending:t('পেন্ডিং','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('কনফার্মড','Confirmed'),rejected:t('বাতিল','Rejected')};
 let generation=0;
 async function mutate(button,action,body){
  if(!isActive())return;
  button.disabled=true;
  try{await api(action,body);await refresh();}
  catch{if(isActive())status.textContent=t('সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।','Could not save. Try again.');}
  finally{button.disabled=false;}
 }
 async function refresh(){
  const revision=++generation;
  try{
   const data=await api('ledger-mobile-packs');
   if(!isActive()||revision!==generation)return;
   status.textContent='';
   configs.replaceChildren(...mobilePacks.map(pack=>{
    const card=make('article','');card.className='arb-card';
    const select=make('select','');
    select.setAttribute('aria-label',t('পেমেন্ট নম্বর','Payment number')+' · '+label(pack));
    select.append(new Option(t('অপ্রকাশিত','Unpublished'),''));
    for(const channel of data.channels)select.append(new Option(channel.provider+' · '+channel.destination+' · '+channel.account_type,channel.id));
    select.value=data.channels.find(channel=>data.config.some(row=>row.pack===pack.id&&row.channel===channel.id))?.id||'';
    const save=make('button',t('সংরক্ষণ','Save'));save.type='button';
    save.onclick=()=>void mutate(save,'ledger-mobile-pack-publish',{pack:pack.id,channel:select.value});
    card.append(make('strong',label(pack)),select,save);
    return card;
   }));
   orders.replaceChildren(...data.orders.map(row=>{
    const card=make('article','');card.className='arb-card';
    const pack=mobilePacks.find(item=>item.id===row.pack);
    card.append(make('strong',(pack?label(pack):row.pack)+' · '+labels[row.status]),
     make('p',networks[row.network]+' · '+row.phone),
     make('p',row.provider+' · '+row.destination+' · '+row.trx));
    if(row.provider_ref)card.append(make('p',row.provider_ref));
    if(row.status==='pending'){
     const claim=make('button',t('যাচাই শুরু করুন','Start review'));claim.type='button';
     claim.onclick=()=>void mutate(claim,'ledger-mobile-pack-review',{id:row.id,decision:'claim'});
     card.append(claim);
    }else if(row.status==='processing'&&row.canReview){
     const reference=make('input','');
     reference.maxLength=100;
     reference.placeholder=t('প্যাক চালু বা ফেরত/বাতিলের রেফারেন্স','Activation or refund/rejection reference');
     reference.setAttribute('aria-label',reference.placeholder);
     for(const [decision,text] of [['complete',t('প্যাক চালু হয়েছে','Confirm activation')],['reject',t('বাতিল','Reject')]]){
      const button=make('button',text);button.type='button';
      button.onclick=()=>{
       if(reference.value.trim().length<5){reference.focus();status.textContent=t('রেফারেন্স দিন।','Enter a reference.');return;}
       if(confirm(text+' · '+row.phone))void mutate(button,'ledger-mobile-pack-review',{id:row.id,decision,reference:reference.value.trim()});
      };
      card.append(button);
     }
     card.append(reference);
    }
    return card;
   }));
   if(!data.orders.length)orders.append(make('p',t('কোনো অর্ডার নেই।','No orders yet.')));
  }catch{if(isActive()&&revision===generation)status.textContent=t('প্যাক ও অর্ডার লোড হয়নি।','Could not load packs and orders.');}
 }
 $('mobile-pack-admin-refresh').onclick=()=>void refresh();
 return {refresh,clear(){generation++;status.textContent='';configs.replaceChildren();orders.replaceChildren();}};
}
