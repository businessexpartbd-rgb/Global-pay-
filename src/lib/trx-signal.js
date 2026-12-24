// Instant Layer 1 TrxID signal for every MFS TrxID input (Add Money, homepage Add Money popup, Mobile Pack).
// Layer 1 only checks the FORMAT / obvious fake patterns. It never proves the payment was received;
// real-payment verification is Layer 2 (SMS Forwarder matching) on the server.
import { validateTrx } from './trx-validate.js';

const en = () => document.documentElement.lang === 'en';
const WARNING_BN = 'সতর্কতা: এটি সঠিক/আসল TrxID নয় — আসল পেমেন্টের সঠিক TrxID দিন।';
const WARNING_EN = 'Warning: this is not a correct/real TrxID — enter the correct TrxID from your real payment.';
const OK_BN = '✓ ফরম্যাট ঠিক আছে — জমা দেওয়ার জন্য প্রস্তুত (পেমেন্ট যাচাই সার্ভারে হবে)।';
const OK_EN = '✓ Format OK — ready to submit (payment verification happens on the server).';

function signalBox(input) {
  let box = input.parentElement?.querySelector(':scope > .gp-trx-signal');
  if (!box) {
    box = document.createElement('small');
    box.className = 'gp-trx-signal';
    box.setAttribute('role', 'alert');
    box.setAttribute('aria-live', 'polite');
    box.hidden = true;
    input.insertAdjacentElement('afterend', box);
  }
  return box;
}

function shake(input) {
  input.classList.remove('gp-trx-shake');
  void input.offsetWidth;
  input.classList.add('gp-trx-shake');
}

export function clearTrxSignal(input) {
  if (!input) return;
  input.classList.remove('gp-trx-invalid', 'gp-trx-ok', 'gp-trx-shake');
  input.removeAttribute('aria-invalid');
  const box = input.parentElement?.querySelector(':scope > .gp-trx-signal');
  if (box) { box.hidden = true; box.textContent = ''; box.classList.remove('is-error', 'is-ok'); }
}

export function showTrxInvalid(input, message, { doShake = true } = {}) {
  if (!input) return;
  input.classList.remove('gp-trx-ok');
  input.classList.add('gp-trx-invalid');
  input.setAttribute('aria-invalid', 'true');
  const box = signalBox(input);
  box.hidden = false;
  box.classList.remove('is-ok');
  box.classList.add('is-error');
  box.textContent = message || (en() ? WARNING_EN : WARNING_BN);
  if (doShake) shake(input);
}

export function showTrxOk(input) {
  if (!input) return;
  input.classList.remove('gp-trx-invalid', 'gp-trx-shake');
  input.removeAttribute('aria-invalid');
  const box = signalBox(input);
  box.hidden = false;
  box.classList.remove('is-error');
  box.classList.add('is-ok');
  box.textContent = en() ? OK_EN : OK_BN;
}

// Returns true when the value passes Layer 1. Empty value: clears signal unless showEmpty.
export function checkTrxInput(input, provider, { showEmpty = false, doShake = true } = {}) {
  if (!input) return true;
  const raw = String(input.value || '');
  if (!raw.trim() && !showEmpty) { clearTrxSignal(input); return false; }
  const res = validateTrx(raw, provider || '');
  if (res.ok) { showTrxOk(input); return true; }
  const hint = en() ? res.message_en : res.message_bn;
  showTrxInvalid(input, (en() ? WARNING_EN : WARNING_BN) + (hint ? ' ' + hint : ''), { doShake });
  return false;
}

// Live wiring: debounced input, immediate check at expected length, blur, and submit handled by caller.
export function wireTrxInput(input, getProvider, { expectedLength = () => 0 } = {}) {
  if (!input || input.dataset.trxSignalWired === '1') return;
  input.dataset.trxSignalWired = '1';
  let timer = null;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const len = String(input.value || '').trim().length;
    if (!len) { clearTrxSignal(input); return; }
    const want = Number(expectedLength(getProvider()) || 0);
    if (want && len >= want) { checkTrxInput(input, getProvider(), { doShake: false }); return; }
    // While typing below the expected length, do not flash red; clear stale errors.
    if (input.classList.contains('gp-trx-invalid') || input.classList.contains('gp-trx-ok')) clearTrxSignal(input);
    timer = setTimeout(() => {
      const l = String(input.value || '').trim().length;
      if (l >= (want || 6)) checkTrxInput(input, getProvider(), { doShake: false });
    }, 700);
  });
  input.addEventListener('blur', () => {
    clearTimeout(timer);
    if (String(input.value || '').trim()) checkTrxInput(input, getProvider());
  });
}

export function duplicateTrxMessage() {
  return en()
    ? 'This Transaction ID has already been used. Enter the TrxID of a new real payment.'
    : 'সতর্কতা: এই TrxID আগেই ব্যবহার করা হয়েছে — নতুন আসল পেমেন্টের TrxID দিন।';
}
