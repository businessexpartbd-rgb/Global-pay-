// Admin Panel controller for Auto-Recharge Approval queue (#auto-recharge-admin).
// Pure DOM + textContent (zero HTML injection). Behind Admin session + same-origin + X-GP: 1.

const BASE = "/api/admin/auto-recharge";
const OP_INFO = {
  gp: { name: "Grameenphone", logo: "/images/operators/gp.png" },
  robi: { name: "Robi", logo: "/images/operators/robi.png" },
  airtel: { name: "Airtel", logo: "/images/operators/airtel.png" },
  banglalink: { name: "Banglalink", logo: "/images/operators/banglalink.png" },
  teletalk: { name: "Teletalk", logo: "/images/operators/teletalk.png" },
};

const money = (paisa) => "৳" + (Number(paisa || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function wireAutoRechargeAdmin({ t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const root = $("auto-recharge-admin");
  if (!root) return { refresh() {}, clear() {} };

  const statusEl = $("ar-admin-status");
  const countsEl = $("ar-admin-counts");
  const listEl = $("ar-admin-list");
  let filter = "pending_approval";
  let tickTimer = null;
  let clockOffset = 0;
  const phaseOf = (r) => r.phase || (r.status === "pending_approval" ? (Number(r.countdown_ends_at || 0) > Date.now() + clockOffset ? "waiting" : "pending") : r.status);
  const phaseLabel = (p) => ({ waiting: t("অপেক্ষমাণ", "Waiting"), pending: t("পেন্ডিং", "Pending"), pending_approval: t("পেন্ডিং", "Pending"), approved: t("অনুমোদিত", "Approved"), rejected: t("প্রত্যাখ্যাত", "Rejected"), cancelled: t("বাতিল", "Cancelled") })[p] || p;
  const mmss = (ms) => { const sec = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); };
  let state = { counts: { pending_approval: 0, approved: 0, rejected: 0 }, requests: [] };

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  };

  function setStatus(msg, bad = false) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.style.color = bad ? "#a3261c" : "";
  }

  async function call(path, method = "GET", body) {
    const headers = { "X-GP": "1" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch(BASE + path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || ("HTTP " + r.status));
      err.code = data.error;
      err.status = r.status;
      throw err;
    }
    return data;
  }

  function renderCounts() {
    const c = state.counts || {};
    if (countsEl) {
      countsEl.textContent = t(
        "অপেক্ষমাণ: " + (c.waiting || 0) + " · পেন্ডিং: " + (c.pending ?? c.pending_approval ?? 0) + " · অনুমোদিত: " + (c.approved || 0) + " · প্রত্যাখ্যাত: " + (c.rejected || 0) + " · বাতিল: " + (c.cancelled || 0),
        "Waiting: " + (c.waiting || 0) + " · Pending: " + (c.pending ?? c.pending_approval ?? 0) + " · Approved: " + (c.approved || 0) + " · Rejected: " + (c.rejected || 0) + " · Cancelled: " + (c.cancelled || 0),
      );
    }
  }

  function renderList() {
    listEl.replaceChildren();
    const rows = (state.requests || []).filter((r) => filter === "all" || (filter === "pending_approval" ? r.status === "pending_approval" : phaseOf(r) === filter || r.status === filter));
    if (!rows.length) {
      listEl.append(el("p", t("এই তালিকায় কোনো অনুরোধ নেই।", "No requests in this filter."), "sms-admin-hint"));
      return;
    }
    for (const r of rows) {
      const card = el("div", null, "sms-admin-card ar-admin-card");
      const head = el("div", null, "sms-admin-row");
      const opWrap = el("div", null, "ar-admin-op");
      const op = OP_INFO[r.operator];
      if (op) {
        const img = document.createElement("img");
        img.src = op.logo; img.alt = op.name; img.width = 28; img.height = 28;
        opWrap.append(img);
      }
      opWrap.append(el("strong", (op ? op.name : r.operator) + " · " + r.phone + " · " + money(r.amount_paisa)));
      const authPill = el("span", r.auth_mode === "biometric" ? "Biometric ✓" : "PIN ✓", "gt-pill gt-pill-ok");
      const phase = phaseOf(r);
      head.append(opWrap, el("span", phaseLabel(phase), "ar-badge ar-badge-" + phase), authPill);
      card.append(head);

      const userLine = (r.user_name || t("ওয়ালেট ইউজার", "Wallet user")) +
        (r.user_email ? " · " + r.user_email : "") +
        (r.user_phone_last4 ? " · " + r.user_phone_last4 : "") +
        " · ID: " + String(r.user_id || "").slice(0, 8);
      card.append(el("p", userLine, "sms-admin-hint"));

      // Separated live balance breakdown (Main vs Virtual Credit)
      const bals = r.balances || {};
      const balRow = el("div", null, "ar-admin-bals");
      balRow.append(
        el("span", t("মেইন ব্যালেন্স: ", "Main balance: ") + money(bals.main_balance_paisa), "ar-bal-chip"),
        el("span", t("ভার্চুয়াল ক্রেডিট: ", "Virtual credit: ") + money(bals.virtual_credit_paisa), "ar-bal-chip is-virt"),
      );
      card.append(balRow);

      const ts = r.submitted_at || r.created_at;
      card.append(el("small", t("সময়: ", "Time: ") + (ts ? new Date(ts).toLocaleString("en-GB") : "—") + " · " + t("স্ট্যাটাস: ", "Status: ") + phaseLabel(phaseOf(r)), "sms-admin-hint"));
      if (phaseOf(r) === "waiting") {
        const timer = el("p", "", "ar-admin-timer");
        timer.dataset.arEnds = String(r.countdown_ends_at);
        timer.textContent = t("অপেক্ষমাণ · বাকি ", "Waiting · remaining ") + mmss(Number(r.countdown_ends_at) - (Date.now() + clockOffset));
        card.append(timer);
      }

      if (r.phone) {
        const cpBtn = el("button", t("নম্বর কপি", "Copy number"), "gp-admin-copy-btn");
        cpBtn.type = "button";
        cpBtn.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(r.phone); cpBtn.textContent = t("কপি হয়েছে", "Copied"); setTimeout(() => { cpBtn.textContent = t("নম্বর কপি", "Copy number"); }, 1500); } catch {}
        });
        card.append(cpBtn);
      }
      if (r.status === "pending_approval") {
        const controls = el("div", null, "ar-admin-controls");
        const srcLabel = el("label", t("ব্যালেন্স সোর্স নির্বাচন", "Select balance bucket"));
        const srcSel = document.createElement("select");
        const optMain = document.createElement("option");
        optMain.value = "main_balance";
        optMain.textContent = t("মেইন ব্যালেন্স (Main — ডিফল্ট)", "Main Balance (default)");
        const optVirt = document.createElement("option");
        optVirt.value = "manual_credit";
        optVirt.textContent = t("ভার্চুয়াল ক্রেডিট (Admin-selected)", "Virtual Credit (Admin-selected)");
        srcSel.append(optMain, optVirt);
        srcLabel.append(srcSel);

        const amtLabel = el("label", t("অনুমোদিত পরিমাণ (টাকা)", "Approved amount (BDT)"));
        const amtInput = document.createElement("input");
        amtInput.type = "number"; amtInput.min = "1"; amtInput.max = "100000"; amtInput.step = "0.01";
        amtInput.value = (Number(r.amount_paisa || 0) / 100).toFixed(2);
        amtLabel.append(amtInput);

        const noteInput = document.createElement("input");
        noteInput.type = "text"; noteInput.maxLength = 300;
        noteInput.placeholder = t("নোট / কারণ (ঐচ্ছিক)", "Admin note / reason (optional)");

        const btnRow = el("div", null, "sms-copy-row gp-action-row");
        const approveBtn = el("button", t("অনুমোদন", "Approve"), "gp-btn-approve ar-adm-approve");
        approveBtn.type = "button";
        const rejectBtn = el("button", t("বাতিল", "Reject"), "gp-btn-reject ar-adm-reject");
        rejectBtn.type = "button";

        approveBtn.addEventListener("click", async () => {
          const bdt = Number(amtInput.value);
          if (!Number.isFinite(bdt) || bdt < 1) { setStatus(t("সঠিক পরিমাণ দিন।", "Enter a valid amount."), true); return; }
          const paisa = Math.round(bdt * 100);
          approveBtn.disabled = rejectBtn.disabled = true;
          try {
            await call("/" + r.id + "/approve", "POST", {
              source_bucket: srcSel.value,
              approved_amount_paisa: paisa,
              admin_note: noteInput.value.trim(),
            });
            setStatus(t("অনুমোদিত ও ব্যালেন্স সমন্বয় সম্পন্ন।", "Approved and ledger updated."));
            await refresh();
          } catch (e) {
            setStatus(e.code === "still_waiting" ? t("কাউন্টডাউন চলছে — পেন্ডিং হলে অনুমোদন করুন।", "Countdown still running — approve once Pending.") : e.code === "insufficient_bucket_balance" ? t("নির্বাচিত ব্যালেন্স বাকেটে পর্যাপ্ত ব্যালেন্স নেই।", "Insufficient balance in selected bucket.") : t("অনুমোদন ব্যর্থ: ", "Approve failed: ") + e.message, true);
            approveBtn.disabled = rejectBtn.disabled = false;
          }
        });

        rejectBtn.addEventListener("click", async () => {
          approveBtn.disabled = rejectBtn.disabled = true;
          try {
            await call("/" + r.id + "/reject", "POST", { admin_note: noteInput.value.trim() });
            setStatus(t("প্রত্যাখ্যান করা হয়েছে (৳০ কাটা হয়েছে)।", "Rejected (৳0 deducted)."));
            await refresh();
          } catch (e) {
            setStatus(t("প্রত্যাখ্যান ব্যর্থ: ", "Reject failed: ") + e.message, true);
            approveBtn.disabled = rejectBtn.disabled = false;
          }
        });

        btnRow.append(approveBtn, rejectBtn);
        controls.append(srcLabel, amtLabel, noteInput, btnRow);
        card.append(controls);
      } else {
        const srcText = r.approved_source === "manual_credit" ? t("ভার্চুয়াল ক্রেডিট", "Virtual credit") : r.approved_source === "main_balance" ? t("মেইন ব্যালেন্স", "Main balance") : "—";
        const detail = r.status === "approved"
          ? t("অনুমোদিত: ", "Approved: ") + money(r.approved_amount_paisa) + " (" + srcText + ")" + (r.admin_note ? " · " + r.admin_note : "")
          : r.status === "cancelled" ? t("ইউজার বাতিল করেছেন (৳০)", "Cancelled by user (৳0)") : t("প্রত্যাখ্যাত (৳০)", "Rejected (৳0)") + (r.admin_note ? " · " + r.admin_note : "");
        card.append(el("p", detail, "sms-admin-hint"));
      }
      listEl.append(card);
    }
  }

  async function refresh() {
    try {
      state = await call("");
      if (Number(state.server_now)) clockOffset = Number(state.server_now) - Date.now();
      renderCounts();
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = setInterval(() => {
        let elapsed = false;
        for (const node of listEl.querySelectorAll("[data-ar-ends]")) {
          const left = Number(node.dataset.arEnds) - (Date.now() + clockOffset);
          node.textContent = t("অপেক্ষমাণ · বাকি ", "Waiting · remaining ") + mmss(left);
          if (left <= 0) elapsed = true;
        }
        if (elapsed) { clearInterval(tickTimer); tickTimer = null; void refresh(); }
      }, 1000);
      renderList();
      setStatus("");
    } catch (e) {
      setStatus(e.status === 401 ? t("অ্যাডমিন লগইন প্রয়োজন।", "Admin login required.") : t("লোড করা যায়নি: ", "Could not load: ") + e.message, true);
    }
  }

  for (const btn of root.querySelectorAll("[data-ar-filter]")) {
    btn.addEventListener("click", () => {
      filter = btn.dataset.arFilter;
      for (const b of root.querySelectorAll("[data-ar-filter]")) b.setAttribute("aria-selected", String(b === btn));
      renderList();
    });
  }
  $("ar-admin-refresh")?.addEventListener("click", () => void refresh());

  return { refresh, clear() { setStatus(""); }, isActive };
}
