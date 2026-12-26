// GB-50: Rejection Reason Notice Board (রিজেক্ট কারণ নোটিশ বোর্ড).
const SCHEMA=[
 "CREATE TABLE IF NOT EXISTS gp_reject_notices (id TEXT PRIMARY KEY, uid TEXT NOT NULL, kind TEXT NOT NULL, target_id TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, UNIQUE(kind,target_id))",
 "CREATE INDEX IF NOT EXISTS gp_reject_notices_uid ON gp_reject_notices(uid, created DESC)",
];
let ready=false;
async function ensure(db){if(ready)return;for(const q of SCHEMA)await db.prepare(q).run();ready=true;}
const clean=v=>typeof v==='string'?v.replace(/[\u0000-\u001F]/g,' ').trim().slice(0,300):'';
const KINDS=new Set(['deposit','external','recharge','bank','bill','mobile_pack','auto_recharge','manual_credit','request','other']);

async function lookup(sql,kind,id){
 const q={
  deposit:"SELECT uid,amount,kind FROM gp_wallet_orders WHERE id=?",
  external:"SELECT uid,amount,kind FROM gp_wallet_orders WHERE id=?",
  recharge:"SELECT uid,amount,kind FROM gp_wallet_orders WHERE id=?",
  bank:'SELECT uid,bdt_paisa AS amount FROM gp_bank_receipts WHERE id=?',
  bill:'SELECT uid,amount FROM gp_bill_orders WHERE id=?',
  mobile_pack:'SELECT uid,amount FROM gp_mobile_pack_orders WHERE id=?',
  auto_recharge:'SELECT user_id AS uid,amount_paisa AS amount FROM gp_auto_recharge_requests WHERE id=?',
  manual_credit:'SELECT uid,amount FROM gp_manual_credits WHERE id=?',
 }[kind];
 if(!q)return null;
 try{return await sql(q,id).first();}catch{return null;}
}

export async function saveRejectNotice(db,sql,now,{kind,target_id,reason,uid,amount}){
 await ensure(db);
 reason=clean(reason);
 if(!reason||typeof target_id!=='string'||!target_id)return null;
 let k=KINDS.has(kind)?kind:'other';
 const row=await lookup(sql,k,target_id);
 if(k==='deposit'&&row?.kind&&row.kind!=='deposit')k=row.kind;
 const owner=row?.uid||uid||(k==='request'?(await sql('SELECT guest AS uid,amount*100 AS amount FROM gp_requests WHERE id=?',target_id).first().catch(()=>null))?.uid:null);
 if(!owner)return null;
 const amt=Number.isFinite(Number(row?.amount))?Number(row.amount):Number(amount)||0;
 await sql('INSERT INTO gp_reject_notices(id,uid,kind,target_id,amount,reason,created,updated) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(kind,target_id) DO UPDATE SET reason=excluded.reason,updated=excluded.updated',crypto.randomUUID(),owner,k,target_id,amt,reason,now,now).run();
 return true;
}

const LIST="SELECT n.id,n.uid,n.kind,n.target_id,n.amount,n.reason,n.created,n.updated,coalesce(d.display_name,p.name,'') AS user_name,coalesce(p.phone,'') AS user_phone FROM gp_reject_notices n LEFT JOIN gp_wallet_profiles p ON p.uid=n.uid LEFT JOIN gp_wallet_display d ON d.uid=n.uid";

export async function adminRejectNotices({b,db,sql,now,reply}){
 await ensure(db);
 if(b.action==='ledger-reject-notice-save'){
  if(b.id&&typeof b.id==='string'){
   const reason=clean(b.reason);if(!reason)return reply(400,{code:'reason_required'});
   const r=await sql('UPDATE gp_reject_notices SET reason=?,updated=? WHERE id=? RETURNING id',reason,now,b.id).first();
   return reply(r?200:404,{ok:!!r});
  }
  const ok=await saveRejectNotice(db,sql,now,{kind:String(b.kind||'other'),target_id:String(b.target_id||''),reason:b.reason,uid:typeof b.uid==='string'?b.uid:'',amount:b.amount});
  return reply(ok?200:400,{ok:!!ok});
 }
 const rows=await sql(LIST+' ORDER BY n.updated DESC LIMIT 100').all();
 return reply(200,{notices:rows.results||[]});
}

export async function walletRejectNotices({db,sql,uid,reply}){
 await ensure(db);
 const rows=await sql('SELECT id,kind,target_id,amount,reason,created,updated FROM gp_reject_notices WHERE uid=? ORDER BY updated DESC LIMIT 50',uid).all();
 return reply(200,{notices:rows.results||[]});
}

// Detect a rejection in an admin request and persist its reason after the action succeeds.
export function rejectionOf(b,url){
 if(!b||typeof b!=='object')return null;
 const a=b.action;
 if(a==='ledger-action'&&['reject','refund'].includes(b.decision))return {kind:'deposit',target_id:b.id,reason:b.reject_reason};
 if(a==='ledger-bank-review'&&b.decision==='reject')return {kind:'bank',target_id:b.id,reason:b.reject_reason};
 if(a==='ledger-bill-review'&&b.status==='refunded')return {kind:'bill',target_id:b.id,reason:b.reject_reason||b.note};
 if(a==='ledger-mobile-pack-review'&&b.decision==='reject')return {kind:'mobile_pack',target_id:b.id,reason:b.reject_reason};
 if(a==='ledger-manual-review'&&b.decision==='rejected')return {kind:'manual_credit',target_id:b.id,reason:b.reject_reason};
 const m=String(url||'').match(/\/api\/admin\/auto-recharge\/([a-f0-9-]{36})\/reject/i);
 if(m)return {kind:'auto_recharge',target_id:m[1],reason:b.reject_reason||b.admin_note};
 return null;
}
