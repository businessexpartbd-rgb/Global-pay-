// Pure parser for Bangladesh MFS incoming payment SMS (bKash, Nagad, Rocket, Upay).
import { normalizeTrx } from './trx-validate.js';

const PROVIDERS = new Set(['bkash', 'nagad', 'rocket', 'upay']);

export function normalizePhone(v) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const digits = String(v).replace(/\D+/g, '');
  if (/^8801[3-9][0-9]{8,9}$/.test(digits)) return digits.slice(2);
  if (/^01[3-9][0-9]{8,9}$/.test(digits)) return digits;
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

export function bnToEnDigits(str) {
  return String(str || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}
function parseAmountPaisa(raw) {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.round(raw * 100);
  }
  if (typeof raw !== 'string') return 0;
  const clean = raw.replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return 0;
  const n = Number(clean);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100);
}

function detectProvider(senderId, text) {
  const s = String(senderId || '').trim().toLowerCase();
  if (s.includes('bkash')) return 'bkash';
  if (s.includes('nagad')) return 'nagad';
  if (s.includes('16216') || s.includes('rocket') || s.includes('dbbl')) return 'rocket';
  if (s.includes('upay')) return 'upay';
  const t = String(text || '').toLowerCase();
  if (t.includes('bkash')) return 'bkash';
  if (t.includes('nagad')) return 'nagad';
  if (t.includes('rocket') || t.includes('16216')) return 'rocket';
  if (t.includes('upay')) return 'upay';
  return '';
}

function isOutgoingOrNonPayment(text) {
  const t = String(text || '');
  // Explicitly reject OTPs, PINs, promos, and outgoing debits.
  if (/\b(?:otp|one[- ]time|verification code|secret code|your pin|pin is|password)\b/i.test(t)) return true;
  if (/\b(?:you have sent|sent\s+tk\.?|send money\s+tk\.?[\d.,\s]+to\b|payment\s+(?:of\s+)?tk\.?[\d.,\s]+to\b|mobile recharge|bill pay|paid\s+tk\.?|debited|successfully paid)\b/i.test(t)) return true;
  // Cash Out TO someone is outgoing; Cash Out FROM 01... (agent receiving) is incoming.
  if (/\bcash\s*out\b/i.test(t) && !/\bfrom\s+(?:\+?880?1|01)[3-9]\d{8,9}/i.test(t)) return true;
  return false;
}

function parseRawSms(provider, senderId, text, receiver = '', isTest = 0) {
  const body = bnToEnDigits(String(text || '').trim());
  if (!body) return { ok: false, ignored: true, reason: 'empty_message' };
  if (isOutgoingOrNonPayment(body)) return { ok: false, ignored: true, reason: 'not_incoming_payment' };

  const p = PROVIDERS.has(provider) ? provider : detectProvider(senderId, body);
  if (!p) return { ok: false, ignored: true, reason: 'unknown_provider' };

  let amount = 0;
  let trx = '';
  let sender = '';
  let fee = 0;
  let balance = 0;
  let smsTime = '';

  if (p === 'bkash') {
    const incoming = /\b(?:you have received(?:\s+payment)?|received\s+tk\.?|cash\s*in\s+tk\.?|cash\s*out\s+tk\.?[\d.,\s]+from\b)/i.test(body);
    if (!incoming) return { ok: false, ignored: true, reason: 'not_incoming_payment' };
    const amtM = body.match(/(?:received(?:\s+payment)?|cash\s*in|cash\s*out)\s+(?:of\s+)?tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const trxM = body.match(/\bTrxID[:\s]+([A-Z0-9]{6,20})\b/i);
    const fromM = body.match(/\bfrom\s+(\+?880?1[3-9][0-9]{8}|01[3-9][0-9]{8})\b/i);
    const feeM = body.match(/\bFee\s+Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const balM = body.match(/\bBalance\s+Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const timeM = body.match(/\bat\s+(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?)/i);
    amount = amtM ? parseAmountPaisa(amtM[1]) : 0;
    trx = trxM ? normalizeTrx(trxM[1]) : '';
    sender = fromM ? normalizePhone(fromM[1]) : '';
    fee = feeM ? parseAmountPaisa(feeM[1]) : 0;
    balance = balM ? parseAmountPaisa(balM[1]) : 0;
    smsTime = timeM ? timeM[1].trim() : '';
  } else if (p === 'nagad') {
    const incoming = /\b(?:money received|cash\s*in(?:\s+received|\s+successful)?|payment received|received\s+(?:amount|tk\.?|bdt))|টাকা\s*পে(?:য়ে|য়ে)ছেন|ক্যাশ\s*ইন/i.test(body);
    if (!incoming) return { ok: false, ignored: true, reason: 'not_incoming_payment' };
    const amtM = body.match(/(?:Amount[:\s]+(?:Tk\.?|BDT|৳)?|Tk\.?|BDT|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const trxM = body.match(/(?:\b(?:TxnID|TrxID|Txn\s*Id|Trx\s*Id)|ট্রানজ্যাকশন\s*আইডি)[:\s]+([A-Z0-9]{6,20})\b/i);
    const fromM = body.match(/\b(?:Sender|From)[:\s]+(\+?880?1[3-9][0-9]{8}|01[3-9][0-9]{8})\b/i);
    const balM = body.match(/\bBalance[:\s]+Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const timeM = body.match(/(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?)/);
    amount = amtM ? parseAmountPaisa(amtM[1]) : 0;
    trx = trxM ? normalizeTrx(trxM[1]) : '';
    sender = fromM ? normalizePhone(fromM[1]) : '';
    balance = balM ? parseAmountPaisa(balM[1]) : 0;
    smsTime = timeM ? timeM[1].trim() : '';
  } else if (p === 'rocket') {
    const incoming = /\b(?:received\s+from|cash\s*in|received\s+tk\.?|tk\.?\s*[0-9,]+(?:\.[0-9]{1,2})?\s+received)\b/i.test(body);
    if (!incoming) return { ok: false, ignored: true, reason: 'not_incoming_payment' };
    const amtM = body.match(/Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const trxM = body.match(/\b(?:TxnId|TxnID|TrxID|Trx\s*Id)[:\s]+([A-Z0-9]{6,20})\b/i);
    const fromM = body.match(/\bfrom\s+(\+?880?1[3-9][0-9]{8,9}|01[3-9][0-9]{8,9})\b/i);
    const balM = body.match(/\bBalance[:\s]+Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const timeM = body.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?)/);
    amount = amtM ? parseAmountPaisa(amtM[1]) : 0;
    trx = trxM ? normalizeTrx(trxM[1]) : '';
    sender = fromM ? normalizePhone(fromM[1]) : '';
    balance = balM ? parseAmountPaisa(balM[1]) : 0;
    smsTime = timeM ? timeM[1].trim() : '';
  } else if (p === 'upay') {
    const incoming = /\b(?:you have received|money received|cash\s*in|received\s+tk\.?|payment received)\b/i.test(body);
    if (!incoming) return { ok: false, ignored: true, reason: 'not_incoming_payment' };
    const amtM = body.match(/Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const trxM = body.match(/\b(?:TrxID|TxnID|Txn\s*Id)[:\s]+([A-Z0-9]{6,20})\b/i);
    const fromM = body.match(/\b(?:from|Sender)[:\s]+(\+?880?1[3-9][0-9]{8}|01[3-9][0-9]{8})\b/i);
    const balM = body.match(/\bBalance[:\s]+Tk\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const timeM = body.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?)/);
    amount = amtM ? parseAmountPaisa(amtM[1]) : 0;
    trx = trxM ? normalizeTrx(trxM[1]) : '';
    sender = fromM ? normalizePhone(fromM[1]) : '';
    balance = balM ? parseAmountPaisa(balM[1]) : 0;
    smsTime = timeM ? timeM[1].trim() : '';
  }

  if (!sender) {
    const anyFrom = body.match(/(?:\bfrom\b|\bsender\b|প্রেরক)[:\s]*(\+?880?1[3-9][0-9]{8,9}|01[3-9][0-9]{8,9})/i);
    if (anyFrom) sender = normalizePhone(anyFrom[1]);
  }

  if (!trx || amount <= 0) {
    return { ok: false, ignored: true, reason: 'unparseable_payment_sms' };
  }

  return {
    ok: true,
    data: {
      provider: p,
      trx,
      amount,
      sender,
      receiver: normalizePhone(receiver),
      fee,
      balance,
      sms_time: smsTime.slice(0, 40),
      raw_text: body.slice(0, 600),
      sender_id: String(senderId || '').trim().slice(0, 40),
      is_test: isTest ? 1 : 0,
    },
  };
}

export function parseSmsPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, ignored: true, reason: 'invalid_payload' };
  }
  const rawText = String(payload.text ?? payload.message ?? payload.body ?? payload.raw_message ?? payload.raw_text ?? '').trim();
  const senderId = String(payload.sender_id ?? payload.from ?? payload.address ?? '').trim();
  const receiver = String(payload.receiver ?? payload.to ?? payload.sim_number ?? '').trim();
  const isTest = payload.is_test === true || payload.is_test === 1 ? 1 : 0;

  // Structured JSON mode (if trx_id/trx AND amount/amount_paisa are supplied directly).
  const rawProvider = String(payload.provider ?? payload.platform ?? '').trim().toLowerCase();
  const rawTrx = normalizeTrx(payload.trx_id ?? payload.trx ?? '');
  const hasStructuredAmount = payload.amount_paisa !== undefined || payload.amount !== undefined;

  if (rawTrx && hasStructuredAmount) {
    if (rawText && isOutgoingOrNonPayment(rawText)) {
      return { ok: false, ignored: true, reason: 'not_incoming_payment' };
    }
    const provider = PROVIDERS.has(rawProvider) ? rawProvider : detectProvider(senderId, rawText);
    if (!provider) return { ok: false, ignored: true, reason: 'unknown_provider' };
    const amount = payload.amount_paisa !== undefined
      ? (Number.isInteger(Number(payload.amount_paisa)) && Number(payload.amount_paisa) > 0 ? Number(payload.amount_paisa) : 0)
      : parseAmountPaisa(payload.amount);
    if (amount <= 0) return { ok: false, ignored: true, reason: 'invalid_amount' };
    return {
      ok: true,
      data: {
        provider,
        trx: rawTrx,
        amount,
        sender: normalizePhone(payload.sender || ''),
        receiver: normalizePhone(receiver),
        fee: payload.fee !== undefined ? parseAmountPaisa(payload.fee) : 0,
        balance: payload.balance !== undefined ? parseAmountPaisa(payload.balance) : 0,
        sms_time: String(payload.sms_time ?? payload.timestamp ?? '').trim().slice(0, 40),
        raw_text: rawText.slice(0, 600),
        sender_id: senderId.slice(0, 40),
        is_test: isTest,
      },
    };
  }

  // Raw SMS text mode.
  return parseRawSms(rawProvider, senderId, rawText, receiver, isTest);
}
