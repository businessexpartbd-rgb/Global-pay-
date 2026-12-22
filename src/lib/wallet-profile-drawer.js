// The drawer uses only already-visible identity information. Account changes
// still go through existing signed-in settings and their security checks.
export function wireProfileDrawer({trigger,name,avatar,onSelect,canOpen=()=>true}){
 const dialog=document.getElementById('wallet-profile-drawer');
 if(!trigger||!dialog)return null;
 const close=document.getElementById('gp-profile-drawer-close');
 trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dialog.id);trigger.setAttribute('aria-expanded','false');
 trigger.addEventListener('click',event=>{
  if(!canOpen())return;
  event.preventDefault();
  document.getElementById('gp-profile-drawer-name').textContent=name?.textContent?.trim()||'Global Pay';
  if(avatar?.getAttribute('src'))document.getElementById('gp-profile-drawer-avatar').src=avatar.getAttribute('src');
  if(!dialog.open)dialog.showModal();
  trigger.setAttribute('aria-expanded','true');
  close.focus();
 });
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',event=>{if(event.target===dialog){const b=dialog.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)dialog.close()}});
 dialog.addEventListener('close',()=>{if(dialog.open)return;trigger.setAttribute('aria-expanded','false');document.getElementById('gp-profile-drawer-name').textContent='';document.getElementById('gp-profile-drawer-avatar').src='/images/customer-avatar.svg'});
 if(onSelect)for(const a of dialog.querySelectorAll('[data-profile-route]'))a.addEventListener('click',event=>{event.preventDefault();dialog.close();onSelect(a.dataset.profileRoute)});
 return dialog;
}
