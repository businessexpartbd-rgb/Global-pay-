// Shared Layer 1 strict per-provider TrxID validator (used on both client & server).

const DUMMY_TOKENS = [
  'TEST', 'FAKE', 'DEMO', 'ADMIN', 'QWERTY', 'ASDFGH', 'ZXCVBN',
  'IITRD', '1234', '0000', 'ABCD', 'TRXID', 'TXNID', 'BKASH', 'NAGAD', 'ROCKET', 'UPAY',
];

export function normalizeTrx(raw) {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function isPureSequence(s) {
  if (s.length < 4) return false;
  let asc = true;
  let desc = true;
  for (let i = 1; i < s.length; i++) {
    const diff = s.charCodeAt(i) - s.charCodeAt(i - 1);
    if (diff !== 1) asc = false;
    if (diff !== -1) desc = false;
    if (!asc && !desc) return false;
  }
  return asc || desc;
}

function fail(trx, code, message_bn, message_en) {
  return { ok: false, trx, code, message_bn, message_en };
}

export function validateTrx(raw, provider = '') {
  const trx = normalizeTrx(raw);
  if (!trx) {
    return fail(trx, 'trx_required', 'পেমেন্টের ট্রানজ্যাকশন আইডি (TrxID) লিখুন।', 'Enter the payment Transaction ID (TrxID).');
  }
  // Reject internal whitespace, hyphens, or symbols.
  if (!/^[A-Z0-9]+$/.test(trx)) {
    return fail(trx, 'invalid_trx', 'ট্রানজ্যাকশন আইডিতে শুধু ইংরেজি অক্ষর ও সংখ্যা দিন (কোনো স্পেস বা চিহ্ন নয়)।', 'Transaction ID must contain only letters and numbers (no spaces or symbols).');
  }

  const p = typeof provider === 'string' ? provider.trim().toLowerCase() : '';

  // Per-provider structural format rules first so length hints are clear.
  if (p === 'bkash') {
    if (!/^[A-Z0-9]{10}$/.test(trx) || !/[A-Z]/.test(trx) || !/[0-9]/.test(trx)) {
      return fail(trx, 'invalid_trx', 'সঠিক ১০ অক্ষরের বিকাশ TrxID দিন (অক্ষর ও সংখ্যা মিশ্রিত, যেমন: DE23P0YC09)।', 'Enter a valid 10-character bKash TrxID with letters and digits.');
    }
  } else if (p === 'nagad') {
    if (!/^[A-Z0-9]{8}$/.test(trx)) {
      return fail(trx, 'invalid_trx', 'সঠিক ৮ অক্ষরের নগদ TxnID দিন (যেমন: 72AB3CD4)।', 'Enter a valid 8-character Nagad TxnID.');
    }
  } else if (p === 'rocket') {
    if (!/^[A-Z0-9]{8,12}$/.test(trx)) {
      return fail(trx, 'invalid_trx', 'সঠিক ৮–১২ অক্ষরের রকেট TxnId দিন।', 'Enter a valid 8-12 character Rocket TxnId.');
    }
  } else if (p === 'upay') {
    if (!/^[A-Z0-9]{8,16}$/.test(trx)) {
      return fail(trx, 'invalid_trx', 'সঠিক ৮–১৬ অক্ষরের উপায় TrxID দিন।', 'Enter a valid 8-16 character Upay TrxID.');
    }
  } else {
    if (!/^[A-Z0-9]{8,20}$/.test(trx) || (!(/[A-Z]/.test(trx) && /[0-9]/.test(trx)) && !/^[0-9]{8,20}$/.test(trx))) {
      return fail(trx, 'invalid_trx', 'সঠিক পেমেন্টের আসল ট্রানজ্যাকশন আইডি (TrxID) দিন।', 'Enter a valid payment Transaction ID (TrxID).');
    }
  }

  // Anti-fake checks applied across all providers.
  if (/(.)\1{4,}/.test(trx) || new Set(trx).size < 3 || isPureSequence(trx)) {
    return fail(trx, 'invalid_trx', 'এটি সঠিক ট্রানজ্যাকশন আইডি নয়। আসল পেমেন্টের TrxID দিন।', 'This does not look like a real Transaction ID. Enter your real payment TrxID.');
  }
  for (const bad of DUMMY_TOKENS) {
    if (trx.includes(bad)) {
      return fail(trx, 'invalid_trx', 'ভুল বা ভুয়া TrxID গ্রহণযোগ্য নয়। আসল পেমেন্টের TrxID দিন।', 'Dummy or invalid TrxID is not accepted. Enter your real payment TrxID.');
    }
  }

  return { ok: true, trx, code: 'ok', message_bn: '', message_en: '' };
}
