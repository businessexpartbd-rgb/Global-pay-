// The keypad edits only the existing password input. It never submits a payment,
// stores a PIN, logs credentials, or bypasses native server verification.
export function wireTransactionKeypads(scope=document){
 for(const keypad of scope.querySelectorAll('[data-tx-keypad]')){
  const input=document.getElementById(keypad.dataset.txKeypad);
  if(!input||keypad.dataset.wired)continue;
  keypad.dataset.wired='1';
  input.inputMode='none';
  for(const key of keypad.querySelectorAll('button[data-tx-key]')){
   key.addEventListener('click',()=>{
    if(input.disabled||input.closest('[hidden]'))return;
    const k=key.dataset.txKey;
    if(k==='done'){
     // Move to the existing explicit confirmation, never send automatically.
     input.blur();const form=input.form,submit=form?.querySelector('button[type="submit"]');
     if(submit&&!submit.disabled){submit.focus();submit.scrollIntoView({block:'nearest'})}
     return;
    }
    const digits=input.value.replace(/[^0-9]/g,'').slice(0,6);
    input.value=k==='delete'?digits.slice(0,-1):(digits+k).slice(0,6);
    input.dispatchEvent(new Event('input',{bubbles:true}));
   });
  }
 }
}
