// Honest, specific Bengali/English messages for WebAuthn biometric errors.
export function formatBiometricError(err, en = false) {
  const t = (bn, english) => (en ? english : bn);
  const code = String(err?.code || "");
  const name = String(err?.name || "");
  const status = Number(err?.status || 0);

  if (code === "no_passkey" || status === 404) {
    return t(
      "এই ডিভাইসে এখনো ফিঙ্গারপ্রিন্ট চালু করা হয়নি। সেটিংস থেকে চালু করুন অথবা ৬ সংখ্যার পিন দিন।",
      "Fingerprint is not enabled on this device yet. Enable it in Settings or enter your 6-digit PIN."
    );
  }
  if (code === "passkey_rp_mismatch" || status === 409) {
    return t(
      "এই ঠিকানায় ফিঙ্গারপ্রিন্ট ব্যবহার করতে ৬ সংখ্যার পিন দিয়ে ঢুকে সেটিংস থেকে ফিঙ্গারপ্রিন্ট একবার পুনরায় চালু করুন।",
      "This passkey was registered on another domain. Sign in with your 6-digit PIN and re-enable Fingerprint once in Settings."
    );
  }
  if (name === "NotAllowedError" || name === "AbortError") {
    return t(
      "ফিঙ্গারপ্রিন্ট যাচাই বাতিল বা সময় শেষ হয়েছে। আবার ট্যাপ করুন অথবা ৬ সংখ্যার পিন দিন।",
      "Fingerprint verification was canceled or timed out. Tap again or enter your 6-digit PIN."
    );
  }
  if (name === "NotSupportedError" || name === "InvalidStateError" || name === "SecurityError") {
    return t(
      "এই ডিভাইস বা ব্রাউজারে বায়োমেট্রিক সাপোর্ট পাওয়া যায়নি। ৬ সংখ্যার পিন দিন।",
      "Biometric verification is not supported on this device or browser. Enter your 6-digit PIN."
    );
  }
  if (status === 429 || code === "too_many_attempts") {
    return t(
      "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন অথবা ৬ সংখ্যার পিন দিন।",
      "Too many attempts. Please wait a moment or enter your 6-digit PIN."
    );
  }
  if (status === 401 || status === 403 || code === "challenge_expired" || code === "passkey_verify_failed") {
    return t(
      "সার্ভার বায়োমেট্রিক যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন অথবা ৬ সংখ্যার পিন দিন।",
      "Server biometric verification failed. Try again or enter your 6-digit PIN."
    );
  }
  return t(
    "ফিঙ্গারপ্রিন্ট যাচাই সম্পন্ন হয়নি। আবার চেষ্টা করুন অথবা ৬ সংখ্যার পিন দিন।",
    "Fingerprint verification could not be completed. Try again or enter your 6-digit PIN."
  );
}

export function isSilentAutoPromptError(err) {
  const name = String(err?.name || "");
  return name === "NotAllowedError" || name === "AbortError" || name === "SecurityError";
}
