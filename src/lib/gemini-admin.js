// Admin controller for the "Gemini প্রশ্ন" training tab (#gemini-training-admin).
// All dynamic text is rendered with textContent / DOM nodes — never HTML injection.

const BASE = "/api/admin/gemini-training";

export function wireGeminiTrainingAdmin({ t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const root = $("gemini-training-admin");
  if (!root) return { refresh() {}, clear() {} };

  const statusEl = $("gt-status");
  const pill = $("gt-conn-pill");
  const liveCount = $("gt-live-count");
  const list = $("gt-qa-list");
  const form = $("gt-qa-form");
  let state = { settings: {}, qa: [], live: { banners: 0, packs: 0 }, gemini_configured: false };

  const setStatus = (msg, bad = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.style.color = bad ? "#a3261c" : "";
  };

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
    let data = {};
    try { data = await r.json(); } catch { data = {}; }
    if (!r.ok) {
      const err = new Error(data.message || data.error || ("HTTP " + r.status));
      err.code = data.error;
      err.status = r.status;
      throw err;
    }
    return data;
  }

  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  }

  function renderStatus() {
    const ok = !!state.gemini_configured;
    pill.className = "gt-pill " + (ok ? "gt-pill-ok" : "gt-pill-off");
    pill.textContent = ok ? t("সংযুক্ত", "Connected") : t("API কী সেট নেই", "API key not set");
    const b = Number(state.live?.banners || 0);
    const p = Number(state.live?.packs || 0);
    liveCount.textContent = t("অফার যুক্ত: " + b + "টি ব্যানার, " + p + "টি প্যাক", "Offers linked: " + b + " banners, " + p + " packs");
  }

  function fillSettings() {
    const s = state.settings || {};
    $("gt-general-bn").value = s.general_instructions_bn || "";
    $("gt-general-en").value = s.general_instructions_en || "";
    $("gt-dont-bn").value = s.global_dont_say_bn || "";
    $("gt-dont-en").value = s.global_dont_say_en || "";
    $("gt-office-bn").value = s.office_address_bn || "";
    $("gt-office-en").value = s.office_address_en || "";
  }

  function renderList() {
    list.replaceChildren();
    const rows = Array.isArray(state.qa) ? state.qa : [];
    if (!rows.length) {
      list.append(el("p", t("এখনো কোনো রুল নেই।", "No rules yet."), "sms-admin-hint"));
      return;
    }
    for (const q of rows) {
      const card = el("div", null, "gt-qa-card" + (Number(q.enabled) ? "" : " gt-off"));
      card.dataset.id = String(q.id);
      const head = el("div", null, "sms-admin-row");
      head.append(el("strong", (q.topic || t("সাধারণ", "General")) + " · #" + q.id + " · " + t("অগ্রাধিকার ", "Priority ") + q.priority));
      const sw = el("button", null, "gt-switch");
      sw.type = "button";
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", Number(q.enabled) ? "true" : "false");
      sw.setAttribute("aria-label", t("চালু/বন্ধ", "Enable/disable"));
      sw.addEventListener("click", () => toggle(q));
      head.append(sw);
      card.append(head);
      if (q.question_bn) card.append(el("p", "প্রশ্ন: " + q.question_bn, "gt-qa-q"));
      if (q.question_en) card.append(el("p", "Q: " + q.question_en, "gt-qa-q"));
      if (q.answer_bn) card.append(el("p", "উত্তর: " + q.answer_bn, "gt-qa-a"));
      if (q.answer_en) card.append(el("p", "A: " + q.answer_en, "gt-qa-a"));
      if (q.dont_say_bn || q.dont_say_en) card.append(el("p", t("যা বলবে না: ", "Do not say: ") + [q.dont_say_bn, q.dont_say_en].filter(Boolean).join(" / "), "sms-admin-hint"));
      if (q.match_keywords) card.append(el("small", t("কীওয়ার্ড: ", "Keywords: ") + q.match_keywords, "sms-admin-hint"));
      const actions = el("div", null, "sms-copy-row");
      const edit = el("button", t("এডিট", "Edit"));
      edit.type = "button";
      edit.addEventListener("click", () => openForm(q));
      const del = el("button", t("মুছুন", "Delete"));
      del.type = "button";
      del.addEventListener("click", () => remove(q));
      actions.append(edit, del);
      card.append(actions);
      list.append(card);
    }
  }

  function apply(data) {
    state = { ...state, ...data };
    renderStatus();
    renderList();
  }

  async function refresh() {
    try {
      const data = await call("");
      apply(data);
      fillSettings();
      setStatus("");
    } catch (e) {
      setStatus(e.status === 401 ? t("অ্যাডমিন লগইন প্রয়োজন।", "Admin login required.") : t("লোড করা যায়নি: ", "Could not load: ") + e.message, true);
    }
  }

  function clear() {
    form.hidden = true;
    $("gt-test-result").hidden = true;
    setStatus("");
  }

  function openForm(q) {
    $("gt-qa-form-title").textContent = q ? t("রুল এডিট", "Edit rule") : t("নতুন রুল", "New rule");
    $("gt-qa-id").value = q ? String(q.id) : "";
    $("gt-qa-topic").value = q?.topic || "";
    $("gt-qa-keywords").value = q?.match_keywords || "";
    $("gt-qa-q-bn").value = q?.question_bn || "";
    $("gt-qa-q-en").value = q?.question_en || "";
    $("gt-qa-a-bn").value = q?.answer_bn || "";
    $("gt-qa-a-en").value = q?.answer_en || "";
    $("gt-qa-d-bn").value = q?.dont_say_bn || "";
    $("gt-qa-d-en").value = q?.dont_say_en || "";
    $("gt-qa-priority").value = String(q ? q.priority : 10);
    $("gt-qa-enabled").checked = q ? !!Number(q.enabled) : true;
    form.hidden = false;
    form.scrollIntoView?.({ block: "nearest" });
  }

  async function toggle(q) {
    try {
      apply(await call("/qa/" + q.id, "PUT", { enabled: Number(q.enabled) ? 0 : 1 }));
      setStatus(t("আপডেট হয়েছে।", "Updated."));
    } catch (e) {
      setStatus(t("আপডেট ব্যর্থ: ", "Update failed: ") + e.message, true);
    }
  }

  async function remove(q) {
    if (!confirm(t("এই রুলটি মুছবেন?", "Delete this rule?"))) return;
    try {
      apply(await call("/qa/" + q.id, "DELETE"));
      setStatus(t("রুল মুছে ফেলা হয়েছে।", "Rule deleted."));
    } catch (e) {
      setStatus(t("মুছতে ব্যর্থ: ", "Delete failed: ") + e.message, true);
    }
  }

  $("gt-qa-new")?.addEventListener("click", () => openForm(null));
  $("gt-qa-cancel")?.addEventListener("click", () => { form.hidden = true; });

  form?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const id = $("gt-qa-id").value;
    const payload = {
      topic: $("gt-qa-topic").value,
      match_keywords: $("gt-qa-keywords").value,
      question_bn: $("gt-qa-q-bn").value,
      question_en: $("gt-qa-q-en").value,
      answer_bn: $("gt-qa-a-bn").value,
      answer_en: $("gt-qa-a-en").value,
      dont_say_bn: $("gt-qa-d-bn").value,
      dont_say_en: $("gt-qa-d-en").value,
      priority: Number($("gt-qa-priority").value || 10),
      enabled: $("gt-qa-enabled").checked ? 1 : 0,
    };
    try {
      apply(await call(id ? "/qa/" + id : "/qa", id ? "PUT" : "POST", payload));
      form.hidden = true;
      setStatus(t("রুল সেভ হয়েছে।", "Rule saved."));
    } catch (e) {
      setStatus(t("সেভ ব্যর্থ: ", "Save failed: ") + e.message, true);
    }
  });

  $("gt-settings-form")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      const data = await call("/settings", "PUT", {
        general_instructions_bn: $("gt-general-bn").value,
        general_instructions_en: $("gt-general-en").value,
        global_dont_say_bn: $("gt-dont-bn").value,
        global_dont_say_en: $("gt-dont-en").value,
        office_address_bn: $("gt-office-bn").value,
        office_address_en: $("gt-office-en").value,
      });
      apply(data);
      fillSettings();
      setStatus(t("সেটিংস সেভ হয়েছে।", "Settings saved."));
    } catch (e) {
      setStatus(t("সেভ ব্যর্থ: ", "Save failed: ") + e.message, true);
    }
  });

  $("gt-test-form")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const lang = root.querySelector('input[name="gt-test-lang"]:checked')?.value === "en" ? "en" : "bn";
    let q = $("gt-test-question").value.trim();
    if (!q) { setStatus(t("একটি প্রশ্ন লিখুন।", "Type a question."), true); return; }
    if (lang === "en" && !/[a-z]/i.test(q)) q = q + " (please answer in English)";
    const box = $("gt-test-result");
    const meta = $("gt-test-meta");
    const reply = $("gt-test-reply");
    const btn = $("gt-test-send");
    box.hidden = false;
    meta.textContent = "";
    reply.textContent = t("Gemini উত্তর দিচ্ছে…", "Waiting for Gemini…");
    btn.disabled = true;
    try {
      const data = await call("/test", "POST", { question: q, lang });
      reply.textContent = data.reply || "";
      meta.textContent = t("সময়: ", "Latency: ") + Number(data.latency_ms || 0) + " ms";
    } catch (e) {
      reply.textContent = e.code === "gemini_not_configured"
        ? t("Gemini API কী এখনো Worker সিক্রেটে সেট করা হয়নি।", "The Gemini API key is not set in Worker secrets yet.")
        : t("টেস্ট ব্যর্থ: ", "Test failed: ") + e.message;
    } finally {
      btn.disabled = false;
    }
  });

  return { refresh, clear, isActive };
}
