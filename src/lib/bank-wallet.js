const currencies={MY:"MYR",SA:"SAR",AE:"AED",OM:"OMR",QA:"QAR",KW:"KWD"};
const idOK=s=>typeof s==="string"&&/^[a-f0-9-]{36}$/.test(s);
const refOK=s=>typeof s==="string"&&/^[A-Za-z0-9 .:_/-]{5,100}$/.test(s);
export async function customerBank({b,sql,uid,now,reply,limited,verifyPin}){
 if(b.action==="wallet-bank-rates"){const x=await sql("SELECT * FROM gp_bank_rates").all();return reply(200,{rates:x.results});}
 if(b.action==="wallet-bank-history"){const x=await sql("SELECT r.*,k.bank_name,k.logo_url FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id WHERE r.uid=? ORDER BY r.created DESC LIMIT 100",uid).all();return reply(200,{receipts:x.results});}
 if(b.action!=="wallet-bank-submit")return reply(400);
 if(await limited("bank-submit:"+uid,20,3600000))return reply(429);
 if(!idOK(b.id)||!Number.isSafeInteger(b.amountMinor)||b.amountMinor<1||b.amountMinor>1000000000||!refOK(b.transferRef))return reply(400);
 if(verifyPin){
  const pinErr=await verifyPin();
  if(pinErr)return reply(pinErr.status,{code:pinErr.code});
 }
 const bank=await sql("SELECT * FROM gp_wallet_international_banks WHERE id=? AND enabled=1",b.bankId).first();if(!bank||currencies[bank.country]!==bank.currency)return reply(404);
 const rate=await sql("SELECT rate_paisa FROM gp_bank_rates WHERE country=?",bank.country).first();if(!rate)return reply(409,{code:"rate_unavailable"});
 const bdt=Math.round(b.amountMinor*rate.rate_paisa/100);if(!Number.isSafeInteger(bdt)||bdt<1)return reply(400);
 try{await sql("INSERT INTO gp_bank_receipts(id,uid,bank_id,country,currency,amount_minor,rate_paisa,bdt_paisa,transfer_ref,created) VALUES(?,?,?,?,?,?,?,?,?,?)",b.id,uid,bank.id,bank.country,bank.currency,b.amountMinor,rate.rate_paisa,bdt,b.transferRef.trim().toUpperCase(),now).run();}catch{return reply(409,{code:"duplicate_reference"});}
 return reply(200,{id:b.id,status:"pending",bdtPaisa:bdt});
}
export async function adminBank({b,sql,now,reply,hash,limited}){
 if(b.action==="ledger-bank-rates"){const x=await sql("SELECT * FROM gp_bank_rates").all();return reply(200,{rates:x.results});}
 if(b.action==="ledger-bank-rate-save"){
  if(await limited("bank-rate:"+hash,20,600000))return reply(429);
  if(currencies[b.country]!==b.currency||!Number.isSafeInteger(b.ratePaisa)||b.ratePaisa<1||b.ratePaisa>10000000)return reply(400);
  await sql("INSERT INTO gp_bank_rates(country,currency,rate_paisa,updated) VALUES(?,?,?,?) ON CONFLICT(country) DO UPDATE SET rate_paisa=excluded.rate_paisa,updated=excluded.updated",b.country,b.currency,b.ratePaisa,now).run();return reply(200,{ok:true});
 }
 if(b.action==="ledger-bank-receipts"){const x=await sql("SELECT r.*,k.bank_name,k.logo_url FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id ORDER BY r.created DESC LIMIT 100").all();return reply(200,{receipts:x.results});}
 if(b.action!=="ledger-bank-review")return reply(400);
 if(await limited("bank-review:"+hash,30,600000))return reply(429);
 if(!idOK(b.id)||!["approve","reject","settle"].includes(b.decision)||!refOK(b.reference))return reply(400);
 const from=b.decision==="settle"?"approved":"pending",to=b.decision==="settle"?"settled":b.decision==="approve"?"approved":"rejected";
 try{
  const row=b.decision==="settle"?await sql("UPDATE gp_bank_receipts SET status=?,settlement_ref=?,settled=?,reviewer=? WHERE id=? AND status=? RETURNING id,uid,bdt_paisa,status",to,b.reference.trim().toUpperCase(),now,hash,b.id,from).first():await sql("UPDATE gp_bank_receipts SET status=?,reviewed=?,reviewer=?,approval_ref=? WHERE id=? AND status=? RETURNING id,uid,bdt_paisa,status",to,now,hash,b.decision==="approve"?b.reference.trim().toUpperCase():null,b.id,from).first();
  return row?reply(200,{receipt:row}):reply(409,{code:"already_processed"});
 }catch(e){if(/insufficient_balance|UNIQUE|constraint/i.test(String(e)))return reply(409,{code:"conflict_or_insufficient_balance"});throw e;}
}
