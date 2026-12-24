// Auto-Recharge stepped wallet flow (4 steps):
// Step 1: Operator selection (GP, Robi, Airtel, Banglalink, Teletalk with official operator logos)
// Step 2: BD phone number (01XXXXXXXXX) + amount (৳10–৳10,000) + separated live balance breakdown
// Step 3: Mandatory server-side PIN / Biometric verification via window.gpRequestTxAuth -> /api/wallet/auto-recharge/prepare
// Step 3b: right after verification, /submit saves the request (status pending_approval, countdown_ends_at = now + 5 min)
// Step 4: Live 5-minute countdown (05:00 -> 00:00, অপেক্ষমাণ) with Cancel; at 00:00 it becomes পেন্ডিং. Deadline comes from the server timestamp.
// Uses pure DOM + textContent (zero HTML injection).

const OPERATORS = [
  { id: "gp", nameBn: "গ্রামীণফোন", nameEn: "Grameenphone", logo: "/images/operators/gp.png" },
  { id: "robi", nameBn: "রবি", nameEn: "Robi", logo: "/images/operators/robi.png" },
  { id: "airtel", nameBn: "এয়ারটেল", nameEn: "Airtel", logo: "/images/operators/airtel.png" },
  { id: "banglalink", nameBn: "বাংলালিংক", nameEn: "Banglalink", logo: "/images/operators/banglalink.png" },
  { id: "teletalk", nameBn: "টেলিটক", nameEn: "Teletalk", logo: "/images/operators/teletalk.png" },
];
const OP_MAP = new Map(OPERATORS.map((o) => [o.id, o]));
const COUNTDOWN_SEC = 300;
const WAIT_KEY = "gp_auto_recharge_waiting";

const bnToAscii = (s) => String(s || "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
const money = (paisa, en) => (en ? "BDT " : "৳") + (Number(paisa || 0) / 100).toLocaleString(en ? "en-US" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function wireAutoRechargeUI({ t, en, getState, onRefreshWallet }) {
  const openBtn = document.getElementById("auto-recharge-open");
  const dlg = document.getElementById("auto-recharge-dialog");
  if (!openBtn || !dlg) return;

  const $ = (id) => document.getElementById(id);
  const step1 = $("ar-step-1");
  const step2 = $("ar-step-2");
  const step4 = $("ar-step-4");
  const stepDone = $("ar-step-done");
  const opGrid = $("ar-operator-grid");
  const form = $("ar-form");
  const statusEl = $("ar-status");
  const balMainEl = $("ar-bal-main");
  const balVirtEl = $("ar-bal-virtual");
  const selectedOpLogo = $("ar-selected-op-logo");
  const selectedOpName = $("ar-selected-op-name");
  const countNum = $("ar-countdown-num");
  const countRing = $("ar-countdown-ring");
  const countSummary = $("ar-countdown-summary");
  const cancelBtn = $("ar-countdown-cancel");
  const doneInfo = $("ar-done-info");
  const historyList = $("ar-history-list");

  let selectedOp = null;
  let activeIntent = null;
  let countdownTimer = null;
  let remaining = COUNTDOWN_SEC;
  let submitting = false;
  let activeRequest = null;
  let clockOffset = 0;

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  };

  function setStatus(msg, bad = false) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.className = "ar-status" + (bad ? " is-error" : "");
  }

  function showStep(n) {
    step1.hidden = n !== 1;
    step2.hidden = n !== 2;
    step4.hidden = n !== 4;
    stepDone.hidden = n !== 5;
  }

  function stopCountdown() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  }

  async function api(path, method = "GET", body) {
    const headers = { "X-GP": "1" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch("/api/wallet/auto-recharge" + path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || data.code || ("HTTP " + r.status));
      err.code = data.code || data.error;
      err.status = r.status;
      throw err;
    }
    return data;
  }

  function renderBalances(bals) {
    if (!bals) return;
    if (balMainEl) balMainEl.textContent = money(bals.main_balance_paisa, en);
    if (balVirtEl) balVirtEl.textContent = money(bals.virtual_credit_paisa, en);
  }

  function statusText(st) {
    if (st === "waiting") return t("অপেক্ষমাণ", "Waiting");
    if (st === "pending_approval" || st === "pending") return t("পেন্ডিং", "Pending");
    if (st === "approved") return t("অনুমোদিত", "Approved");
    if (st === "rejected") return t("প্রত্যাখ্যাত", "Rejected");
    if (st === "cancelled") return t("বাতিল", "Cancelled");
    return st;
  }

  function renderHistory(rows) {
    if (!historyList) return;
    historyList.replaceChildren();
    if (!rows || !rows.length) {
      historyList.append(el("p", t("এখনো কোনো অটো রিচার্জ অনুরোধ নেই।", "No auto-recharge requests yet."), "ar-muted"));
      return;
    }
    for (const r of rows.slice(0, 8)) {
      const op = OP_MAP.get(r.operator);
      const card = el("div", null, "ar-hist-card");
      const top = el("div", null, "ar-hist-top");
      const left = el("div", null, "ar-hist-left");
      if (op) {
        const img = document.createElement("img");
        img.src = op.logo; img.alt = op.nameEn; img.width = 24; img.height = 24;
        left.append(img);
      }
      left.append(el("strong", (op ? (en ? op.nameEn : op.nameBn) : r.operator) + " · " + r.phone));
      const phase = r.phase || r.status;
      const badge = el("span", statusText(phase), "ar-badge ar-badge-" + phase);
      top.append(left, badge);
      card.append(top);
      const meta = money(r.amount_paisa, en) + " · " + (r.auth_mode === "biometric" ? t("বায়োমেট্রিক", "Biometric") : "PIN");
      card.append(el("small", meta, "ar-muted"));
      if (r.admin_note) card.append(el("small", t("নোট: ", "Note: ") + r.admin_note, "ar-muted"));
      historyList.append(card);
    }
  }

  async function loadBalancesAndHistory() {
    try {
      const data = await api("");
      renderBalances(data.balances);
      renderHistory(data.requests || []);
      if (Number(data.server_now)) clockOffset = Number(data.server_now) - Date.now();
      const waiting = (data.requests || []).find((r) => r.phase === "waiting" && Number(r.countdown_ends_at) > Date.now() + clockOffset);
      if (waiting && !activeRequest && step4.hidden && stepDone.hidden) startCountdown(waiting);
    } catch (e) {
      if (e.status === 423) { dlg.close(); }
    }
  }

  // Build Step 1 operator grid once
  opGrid.replaceChildren();
  for (const op of OPERATORS) {
    const b = el("button", null, "ar-op-btn");
    b.type = "button";
    b.dataset.arOp = op.id;
    const img = document.createElement("img");
    img.src = op.logo; img.alt = op.nameEn; img.width = 44; img.height = 44; img.loading = "lazy"; img.decoding = "async";
    b.append(img, el("span", en ? op.nameEn : op.nameBn));
    b.addEventListener("click", () => {
      selectedOp = op;
      selectedOpLogo.src = op.logo;
      selectedOpLogo.alt = op.nameEn;
      selectedOpName.textContent = en ? op.nameEn : op.nameBn;
      setStatus("");
      showStep(2);
      form.elements.phone?.focus();
    });
    opGrid.append(b);
  }

  const fmt = (sec) => String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");

  function startCountdown(req) {
    activeRequest = req;
    submitting = false;
    try { sessionStorage.setItem(WAIT_KEY, req.id); } catch {}
    const endsAt = Number(req.countdown_ends_at) || (Date.now() + clockOffset + COUNTDOWN_SEC * 1000);
    const op = OP_MAP.get(req.operator);
    countSummary.textContent = (op ? (en ? op.nameEn : op.nameBn) : req.operator) + " · " + req.phone + " · " + money(req.amount_paisa, en);
    const updateRing = () => {
      const leftMs = Math.max(0, endsAt - (Date.now() + clockOffset));
      const secs = Math.ceil(leftMs / 1000);
      countNum.textContent = fmt(secs);
      if (countRing) {
        const dash = 283;
        countRing.style.strokeDashoffset = String(Math.round(dash * (1 - Math.min(1, leftMs / (COUNTDOWN_SEC * 1000)))));
      }
      return secs;
    };
    updateRing();
    showStep(4);
    stopCountdown();
    countdownTimer = setInterval(() => {
      if (updateRing() <= 0) {
        stopCountdown();
        showPending(activeRequest);
      }
    }, 500);
  }

  function showPending(req) {
    activeRequest = null;
    try { sessionStorage.removeItem(WAIT_KEY); } catch {}
    const op = req ? OP_MAP.get(req.operator) : null;
    doneInfo.replaceChildren();
    doneInfo.append(
      el("strong", t("অনুরোধ পেন্ডিং", "Request pending"), "ar-done-title"),
      el("span", t("পেন্ডিং", "Pending"), "ar-badge ar-badge-pending_approval"),
    );
    if (req) {
      doneInfo.append(
        el("p", t("অর্ডার আইডি: ", "Order ID: ") + String(req.id).slice(0, 8).toUpperCase()),
        el("p", (op ? (en ? op.nameEn : op.nameBn) : req.operator) + " · " + req.phone + " · " + money(req.amount_paisa, en)),
      );
    }
    doneInfo.append(el("small", t("অ্যাডমিন অনুমোদন করলেই কেবল নির্বাচিত ব্যালেন্স থেকে টাকা কাটা হবে।", "Balance is deducted only after Admin approval."), "ar-muted"));
    setStatus("");
    showStep(5);
    void loadBalancesAndHistory();
    if (typeof onRefreshWallet === "function") void onRefreshWallet();
  }

  async function cancelActiveIntent() {
    stopCountdown();
    const req = activeRequest;
    activeRequest = null;
    activeIntent = null;
    try { sessionStorage.removeItem(WAIT_KEY); } catch {}
    if (req) {
      try { await api("/cancel", "POST", { id: req.id }); } catch {}
    }
  }

  cancelBtn?.addEventListener("click", async () => {
    cancelBtn.disabled = true;
    await cancelActiveIntent();
    cancelBtn.disabled = false;
    setStatus(t("অনুরোধ বাতিল করা হয়েছে। কোনো টাকা কাটা হয়নি।", "Request cancelled. No balance was deducted."));
    showStep(2);
    void loadBalancesAndHistory();
  });

  $("ar-back-op")?.addEventListener("click", () => { setStatus(""); showStep(1); });
  $("ar-done-new")?.addEventListener("click", () => { form.reset(); setStatus(""); showStep(1); });
  $("ar-close")?.addEventListener("click", () => { stopCountdown(); dlg.close(); });
  dlg.addEventListener("cancel", () => { stopCountdown(); });

  form?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!selectedOp) { showStep(1); return; }
    setStatus("");
    const rawPhone = bnToAscii(form.elements.phone.value).replace(/[\s-]/g, "").replace(/^\+?88/, "");
    if (!/^01[3-9][0-9]{8}$/.test(rawPhone)) {
      setStatus(t("সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।", "Enter a valid 11-digit BD mobile number (01XXXXXXXXX)."), true);
      return;
    }
    const rawAmt = bnToAscii(form.elements.amount.value).replace(/[,৳\s]/g, "").trim();
    const amtNum = Number(rawAmt);
    if (!/^\d+(?:\.\d{1,2})?$/.test(rawAmt) || !Number.isFinite(amtNum) || amtNum < 10 || amtNum > 10000) {
      setStatus(t("সঠিক পরিমাণ দিন (৳১০ – ৳১০,০০০)।", "Enter a valid amount (BDT 10 – 10,000)."), true);
      return;
    }

    const st = typeof getState === "function" ? getState() : null;
    const reqAuth = window.gpRequestTxAuth;
    if (typeof reqAuth !== "function") {
      setStatus(t("পিন যাচাই মডাল লোড হয়নি।", "PIN modal not ready."), true);
      return;
    }
    const summaryBn = "অটো রিচার্জ · " + selectedOp.nameBn + " · " + rawPhone + " · ৳" + rawAmt;
    const summaryEn = "Auto-Recharge · " + selectedOp.nameEn + " · " + rawPhone + " · BDT " + rawAmt;
    let auth = await reqAuth({
      titleBn: "অটো রিচার্জ নিশ্চিত করতে পিন দিন",
      titleEn: "Enter PIN to verify Auto-Recharge",
      summaryBn,
      summaryEn,
      uid: st?.id,
      passkeyCount: Number(st?.passkeyCount || 0),
    });

    while (auth) {
      try {
        const res = await api("/prepare", "POST", {
          operator: selectedOp.id,
          phone: rawPhone,
          amount: rawAmt,
          pin: auth.mode === "pin" ? auth.pin : "",
          biometricToken: auth.mode === "biometric" ? auth.biometricToken : "",
        });
        renderBalances(res.balances);
        try {
          const idemKey = "ar_" + res.id.replace(/-/g, "");
          const sub = await api("/submit", "POST", { id: res.id, intent_token: res.intent_token, idempotency_key: idemKey });
          const req = sub.request || {};
          if (Number(req.server_now)) clockOffset = Number(req.server_now) - Date.now();
          startCountdown({ ...res, ...req, id: res.id });
        } catch (se) {
          setStatus(se.code === "intent_expired" ? t("সময় শেষ হয়ে গেছে। আবার চেষ্টা করুন।", "Verification expired. Please try again.") : t("পাঠানো যায়নি। আবার চেষ্টা করুন।", "Could not submit. Try again."), true);
        }
        return;
      } catch (e) {
        if ((e.code === "wrong_pin" || e.code === "wrong_password") && auth.mode === "pin" && typeof auth.wrongPin === "function") {
          auth = await auth.wrongPin();
          continue;
        }
        setStatus(
          e.code === "pin_setup_required" ? t("প্রোফাইল থেকে প্রথমে ৬ সংখ্যার পিন সেট করুন।", "Set a 6-digit PIN in your Profile first.")
          : e.code === "too_many_attempts" ? t("অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।", "Too many attempts. Try again later.")
          : t("যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।", "Verification failed. Please try again."),
          true,
        );
        return;
      }
    }
  });

  openBtn.addEventListener("click", () => {
    stopCountdown();
    activeIntent = null;
    activeRequest = null;
    setStatus("");
    form?.reset();
    showStep(1);
    dlg.showModal();
    void loadBalancesAndHistory();
  });
}
