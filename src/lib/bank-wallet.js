import { BANK_CURRENCIES } from "./bank-logos.js";
const currencies = BANK_CURRENCIES;
const idOK=s=>typeof s==="string"&&/^[a-f0-9-]{36}$/.test(s);
const refOK=s=>typeof s==="string"&&/^[A-Za-z0-9 .:_/-]{5,100}$/.test(s);
export async function customerBank({b,sql,uid,now,reply,limited,verifyPin,push}){
 if(b.action==="wallet-bank-rates"){const x=await sql("SELECT * FROM gp_bank_rates").all();return reply(200,{rates:x.results});}
 if(b.action==="wallet-bank-history"){const x=await sql("SELECT r.*,k.bank_name,k.account_type,k.routing_number,k.logo_url,k.logo_key,k.logo_data FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id WHERE r.uid=? ORDER BY r.created DESC LIMIT 100",uid).all();return reply(200,{receipts:x.results});}
 if(b.action!=="wallet-bank-submit")return reply(400);
 if(await limited("bank-submit:"+uid,20,3600000))return reply(429);
 const rawRef=typeof b.transferRef==="string"?b.transferRef.trim():"";
 if(!idOK(b.id)||!Number.isSafeInteger(b.amountMinor)||b.amountMinor<1||b.amountMinor>1000000000)return reply(400);
 if(rawRef&&!refOK(rawRef))return reply(400);
 if(verifyPin){
  const pinErr=await verifyPin();
  if(pinErr)return reply(pinErr.status,{code:pinErr.code});
 }
 // Transfer reference is OPTIONAL; if omitted, generate an internal deterministic ref tied to the idempotency UUID.
 const cleanRef=(rawRef||("BNK-"+b.id.replace(/-/g,"").slice(0,10))).toUpperCase();
 const existing=await sql("SELECT id,bank_id,amount_minor,transfer_ref,status,bdt_paisa FROM gp_bank_receipts WHERE id=? AND uid=?",b.id,uid).first();
 if(existing){
  if(existing.bank_id===b.bankId&&existing.amount_minor===b.amountMinor&&existing.transfer_ref===cleanRef){
   return reply(200,{id:existing.id,status:existing.status==="approved"||existing.status==="settled"?"completed":existing.status,receiptStatus:existing.status,bdtPaisa:existing.bdt_paisa});
  }
  return reply(409,{code:"conflict"});
 }
 const bank=await sql("SELECT * FROM gp_wallet_international_banks WHERE id=? AND enabled=1 AND deleted=0",b.bankId).first();if(!bank||currencies[bank.country]!==bank.currency)return reply(404);
 let rate=await sql("SELECT rate_paisa FROM gp_bank_rates WHERE country=?",bank.country).first();
 if(!rate&&bank.country==="BD")rate={rate_paisa:100};
 if(!rate)return reply(409,{code:"rate_unavailable"});
 const bdt=Math.round(b.amountMinor*rate.rate_paisa/100);if(!Number.isSafeInteger(bdt)||bdt<1)return reply(400);
 try{
  await sql("INSERT INTO gp_bank_receipts(id,uid,bank_id,country,currency,amount_minor,rate_paisa,bdt_paisa,transfer_ref,created) VALUES(?,?,?,?,?,?,?,?,?,?)",b.id,uid,bank.id,bank.country,bank.currency,b.amountMinor,rate.rate_paisa,bdt,cleanRef,now).run();
 }catch{return reply(409,{code:"duplicate_reference"});}
 // ANTI-FAKE PROTECTION: Bank receipts ALWAYS stay 'pending' until Admin verifies real bank funds and approves.
 // ZERO fake balance can ever be credited on submit.
 if(push)await push();
 return reply(200,{id:b.id,status:"pending",receiptStatus:"pending",bdtPaisa:bdt,transferRef:cleanRef});
}
export async function adminBank({b,sql,now,reply,hash,limited}){
 if(b.action==="ledger-bank-rates"){const x=await sql("SELECT * FROM gp_bank_rates").all();return reply(200,{rates:x.results});}
 if(b.action==="ledger-bank-rate-save"){
  if(await limited("bank-rate:"+hash,20,600000))return reply(429);
  if(currencies[b.country]!==b.currency||!Number.isSafeInteger(b.ratePaisa)||b.ratePaisa<1||b.ratePaisa>10000000)return reply(400);
  await sql("INSERT INTO gp_bank_rates(country,currency,rate_paisa,updated) VALUES(?,?,?,?) ON CONFLICT(country) DO UPDATE SET rate_paisa=excluded.rate_paisa,updated=excluded.updated",b.country,b.currency,b.ratePaisa,now).run();return reply(200,{ok:true});
 }
 if(b.action==="ledger-bank-receipts"){const x=await sql("SELECT r.*,k.bank_name,k.account_type,k.routing_number,k.logo_url,k.logo_key,k.logo_data,p.name AS user_name,p.phone AS user_phone FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id LEFT JOIN gp_wallet_profiles p ON p.uid=r.uid ORDER BY r.created DESC LIMIT 100").all();return reply(200,{receipts:x.results});}
 if(b.action!=="ledger-bank-review")return reply(400);
 if(await limited("bank-review:"+hash,30,600000))return reply(429);
 if(!idOK(b.id)||!["approve","reject","settle"].includes(b.decision))return reply(400);
 const givenBankRef=typeof b.reference==="string"?b.reference.trim():"";
 if(givenBankRef&&!refOK(givenBankRef))return reply(400);
 if(!givenBankRef){const rec=await sql("SELECT id,transfer_ref FROM gp_bank_receipts WHERE id=?",b.id).first();if(!rec)return reply(404);const own=String(rec.transfer_ref||"").trim();b={...b,reference:refOK(own)?own:"BNK-"+rec.id.replace(/-/g,"").slice(0,12)};}
 const from=b.decision==="settle"?"approved":"pending",to=b.decision==="settle"?"settled":b.decision==="approve"?"approved":"rejected";
 try{
  const row=b.decision==="settle"?await sql("UPDATE gp_bank_receipts SET status=?,settlement_ref=?,settled=?,reviewer=? WHERE id=? AND status=? RETURNING id,uid,bdt_paisa,status",to,b.reference.trim().toUpperCase(),now,hash,b.id,from).first():await sql("UPDATE gp_bank_receipts SET status=?,reviewed=?,reviewer=?,approval_ref=? WHERE id=? AND status=? RETURNING id,uid,bdt_paisa,status",to,now,hash,b.decision==="approve"?b.reference.trim().toUpperCase():null,b.id,from).first();
  if(row&&(b.decision==="approve"||b.decision==="reject")){
   const taka=(Number(row.bdt_paisa||0)/100).toFixed(2);
   const msg=b.decision==="approve"
    ?"আপনার ব্যাংক ট্রান্সফার অ্যাড মানি (৳"+taka+") অনুমোদিত হয়েছে এবং ওয়ালেটে যুক্ত হয়েছে।"
    :"আপনার ব্যাংক ট্রান্সফার অ্যাড মানি অনুরোধ (৳"+taka+") বাতিল করা হয়েছে। প্রয়োজনে সাপোর্ট টিকিটে যোগাযোগ করুন।";
   await sql("INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)",crypto.randomUUID(),row.uid,msg,now).run().catch(()=>{});
  }
  return row?reply(200,{receipt:row}):reply(409,{code:"already_processed"});
 }catch(e){if(/insufficient_balance|UNIQUE|constraint/i.test(String(e)))return reply(409,{code:"conflict_or_insufficient_balance"});throw e;}
}
