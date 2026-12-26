import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSmsPayload } from '../src/lib/sms-parser.js';

const samples = [
  ['bkash', 'You have received Tk 20.00 from 01890484355. Fee Tk 0.00. Balance Tk 100.00. TrxID DLR7EMUK29 at 27/12/2026 01:05'],
  ['bkash', 'You have received Tk 20.00 from ০১৮৯০৪৮৪৩৫৫. Fee Tk 0.00. Balance Tk 100.00. TrxID DLR7EMUK29 at 27/12/2026 01:05'],
  ['nagad', 'Money Received. Amount: Tk 20.00 Sender: 01890484355 TxnID 76JPWW7W Balance: Tk 50.00'],
  ['nagad', 'Money Received. Amount: Tk 20.00 প্রেরক 01890484355 TxnID 76JPWW7W'],
  ['rocket', 'Tk 20.00 received from +8801890484355. TxnId 12345678'],
  ['upay', 'You have received Tk 20.00 from 8801890484355. TrxID UPAY1234'],
];
for (const [provider, text] of samples) {
  const parsed = parseSmsPayload({ sender_id: provider, message: text });
  assert.equal(parsed.ok, true, provider + ' parse ' + JSON.stringify(parsed));
  assert.equal(parsed.data.sender, '01890484355', provider + ' sender ' + parsed.data.sender);
}

const admin = fs.readFileSync('src/lib/ledger-admin.js', 'utf8');
const ledger = fs.readFileSync('src/lib/ledger.js', 'utf8');
const users = fs.readFileSync('src/lib/console.js', 'utf8');
const confirm = fs.readFileSync('src/lib/payment-confirm-admin.js', 'utf8');
assert.ok(ledger.includes('sms_sender_number'), 'queue returns sms_sender_number');
assert.ok(admin.includes('sms_sender_number') && admin.includes('SMS থেকে প্রাপ্ত'), 'deposit shows sms sender');
assert.ok(admin.includes("row.kind!=='deposit'") || admin.includes('row.kind!==\'deposit\''), 'record id hidden on deposit');
assert.ok(users.includes('বিস্তারিত') && users.includes('openUserDetails'), 'compact user details');
assert.ok(confirm.includes('পেমেন্ট কনফার্মেশন') && confirm.includes('ওয়ালেটে কনফার্ম করুন') && confirm.includes('✓ এটি ইউজারের ওয়ালেটে যুক্ত হয়েছে'), 'confirmation popup');
assert.ok(fs.readFileSync('public/app-sw.js','utf8').includes('gp-wallet-assets-v26'), 'SW v26');
assert.ok(fs.readFileSync('src/pages/app/wallet.astro','utf8').includes('যে নম্বর থেকে টাকা পাঠিয়েছেন'), 'sender field');
console.log('PASS tests/gb54-admin-sms-sender.mjs');
