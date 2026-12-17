// Transactional email via Resend (https://resend.com/docs/api-reference/emails/send-email).
// The API key lives only in the Worker secret GP_RESEND_API_KEY and is never logged or returned.
export const OTP_TTL_MS = 300000; // strict maximum: 5 minutes
export const LOGO_URL = 'https://wallet.globalpay.agency/images/global-pay-email-logo.png';
export const emailConfigured = env => typeof env.GP_RESEND_API_KEY === 'string' && env.GP_RESEND_API_KEY.trim().length >= 10;
export const normalizeEmail = v => {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  return s.length >= 6 && s.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s) ? s : null;
};
const escape = s => String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function otpEmail(code, name) {
  const safeCode = escape(code), hello = name ? escape(name) : '';
  const subject = 'Global Pay · আপনার রিকভারি কোড / Your recovery code: ' + code;
  const text = [
    'Global Pay',
    '',
    (name ? 'প্রিয় ' + name + ',' : 'প্রিয় গ্রাহক,'),
    'আপনার অ্যাকাউন্ট রিকভারির ৬ সংখ্যার OTP কোড:',
    '',
    code,
    '',
    'এই কোডটির মেয়াদ সর্বোচ্চ ৫ মিনিট। কোডটি একবারই ব্যবহার করা যাবে।',
    'কোডটি কারও সাথে শেয়ার করবেন না। Global Pay কখনো আপনার কাছে OTP চায় না।',
    'আপনি এই অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন; আপনার পাসওয়ার্ড অপরিবর্তিত থাকবে।',
    '',
    '---',
    '',
    (name ? 'Dear ' + name + ',' : 'Hello,'),
    'Your 6-digit OTP code for account recovery:',
    '',
    code,
    '',
    'This code expires in 5 minutes and can be used only once.',
    'Never share this code. Global Pay will never ask you for an OTP.',
    'If you did not request this, ignore this email; your password stays unchanged.',
    '',
    'Global Pay · https://wallet.globalpay.agency/'
  ].join('\n');
  const html = `<!doctype html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#fff6fa;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Global Pay রিকভারি কোড / recovery code: ${safeCode} · মেয়াদ ৫ মিনিট / expires in 5 minutes</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fff6fa;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #f3dbe7;border-radius:20px;overflow:hidden;font-family:Arial,'Nirmala UI','Hind Siliguri',sans-serif;color:#291c32;">
<tr><td align="center" style="background:#ffffff;padding:26px 24px 10px;">
<img src="${LOGO_URL}" width="132" height="86" alt="Global Pay" style="display:block;width:132px;height:auto;border:0;outline:none;text-decoration:none;">
<div style="font-size:24px;font-weight:bold;color:#a3094b;margin-top:6px;letter-spacing:.3px;">Global Pay</div>
</td></tr>
<tr><td style="height:6px;background:#e2136e;background-image:linear-gradient(120deg,#ac094e,#e2136e);font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:26px 28px 6px;">
<h1 style="margin:0 0 10px;font-size:21px;line-height:1.35;color:#291c32;">অ্যাকাউন্ট রিকভারি কোড<br><span style="font-size:16px;font-weight:normal;color:#675363;">Account recovery code</span></h1>
<p style="margin:0 0 6px;font-size:15px;line-height:1.6;">${hello ? 'প্রিয় ' + hello + ',' : 'প্রিয় গ্রাহক,'} আপনার পাসওয়ার্ড রিসেট করতে নিচের ৬ সংখ্যার OTP কোডটি ব্যবহার করুন।</p>
<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#675363;">${hello ? 'Dear ' + hello + ',' : 'Hello,'} use the 6-digit OTP code below to reset your password.</p>
</td></tr>
<tr><td align="center" style="padding:0 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#fff0f6;border:2px dashed #e2136e;border-radius:16px;"><tr><td align="center" style="padding:18px 10px 6px;">
<div style="font-size:12px;letter-spacing:1px;color:#a3094b;text-transform:uppercase;">OTP · ৬ সংখ্যা / 6 digits</div>
<div style="font-family:'Courier New',Courier,monospace;font-size:44px;line-height:1.2;font-weight:bold;letter-spacing:12px;color:#a3094b;padding:6px 0 4px 12px;-webkit-user-select:all;user-select:all;">${safeCode}</div>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:16px 28px 4px;">
<div style="display:inline-block;background:#fde8f1;color:#9c1445;font-size:14px;font-weight:bold;border-radius:999px;padding:8px 16px;">&#9201; এই কোডটির মেয়াদ সর্বোচ্চ ৫ মিনিট · This code expires in 5 minutes</div>
</td></tr>
<tr><td style="padding:18px 28px 24px;">
<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#675363;">কোডটি কারও সাথে শেয়ার করবেন না। Global Pay কখনো আপনার কাছে OTP চায় না। আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন; আপনার পাসওয়ার্ড অপরিবর্তিত থাকবে।</p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#675363;">Never share this code. Global Pay will never ask you for an OTP. If you did not request this, ignore this email; your password stays unchanged.</p>
</td></tr>
<tr><td align="center" style="background:#fff6fa;border-top:1px solid #f3dbe7;padding:14px 20px;font-size:12px;color:#8d536c;">Global Pay · <a href="https://wallet.globalpay.agency/" style="color:#9c1445;text-decoration:none;">wallet.globalpay.agency</a></td></tr>
</table>
</td></tr></table>
</body></html>`;
  return {subject, text, html};
}
export async function sendEmail(env, to, message) {
  if (!emailConfigured(env)) return false;
  const from = typeof env.GP_EMAIL_FROM === 'string' && env.GP_EMAIL_FROM.trim() ? env.GP_EMAIL_FROM.trim() : 'Global Pay <noreply@globalpay.agency>';
  try {
    const r = await fetch('https://api.resend.com/emails', {method:'POST', redirect:'manual', headers:{Authorization:'Bearer ' + env.GP_RESEND_API_KEY.trim(), 'Content-Type':'application/json'}, body:JSON.stringify({from, to:[to], subject:message.subject, html:message.html, text:message.text}), signal:AbortSignal.timeout(12000)});
    if (!r.ok) { console.error('Resend email failed: HTTP ' + r.status); return false; }
    return true;
  } catch { console.error('Resend email unavailable'); return false; }
}
