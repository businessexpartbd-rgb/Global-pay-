import { wireShortcutEditor } from "./shortcut-editor.js";
import {wireProfileDrawer} from "./wallet-profile-drawer.js";
import {walletNotices} from "./wallet-notices.js";
// GB-49: prefetch /app/wallet/ on pointerdown/idle for instant section navigation.
const __gpPrefetched=new Set();
function __gpPrefetch(href){if(!href||__gpPrefetched.has(href))return;__gpPrefetched.add(href);try{const l=document.createElement("link");l.rel="prefetch";l.as="document";l.href=href;document.head.append(l);}catch{}}
document.addEventListener("pointerdown",(ev)=>{const a=ev.target?.closest?.("a[href^='/app/wallet']");if(a)__gpPrefetch(a.getAttribute("href"));},{passive:true});
// Capture ?ref=<CODE> from the app root URL and persist across navigation to signup.
try {
  const incomingRef = new URLSearchParams(location.search).get("ref")?.trim().toUpperCase();
  if (incomingRef && /^[A-Z0-9]{4,24}$/.test(incomingRef)) {
    try { localStorage.setItem("gp.ref", incomingRef); } catch {}
    // Referral links should lead directly to the wallet registration flow.
    // The dashboard persists the code and attributes the signup server-side.
    if (location.pathname === "/" || location.pathname === "/app/" || location.pathname === "/app") {
      location.replace("/app/wallet/?ref=" + encodeURIComponent(incomingRef) + (new URLSearchParams(location.search).get("lang") === "en" ? "&lang=en" : ""));
    }
    try { sessionStorage.setItem("gp.ref", incomingRef); } catch {}
    document.cookie = "gp_ref=" + encodeURIComponent(incomingRef) + "; Path=/; Max-Age=2592000; SameSite=Lax; Secure";
  }
} catch {}

const $ = (id) => document.getElementById(id);
const en = document.documentElement.lang === "en";
const t = (bn, english) => (en ? english : bn);

// Read the authenticated profile and the user's editable display name.
// Never derive a customer name from the hostname or untrusted URL parameters.
// The server already renders the signed-in customer's real name into the heading,
// so never reset it to the guest label before the check completes.
const HOME_AVATAR_PLACEHOLDER="/images/customer-avatar.svg";
function showHomeGuest(){
 const heading=$("home-customer-name");if(heading)heading.textContent=t("অতিথি","Guest");
 const img=$("home-customer-avatar");if(img){img.src=HOME_AVATAR_PLACEHOLDER;img.classList.add("is-placeholder");}
}
let homeNameRequest=0;
async function loadHomeCustomerName(){
 const heading=$("home-customer-name");if(!heading)return;
 if(document.body.dataset.walletMode!=="manual")return;
 const requestId=++homeNameRequest;
 const post=(action)=>fetch("/app/control",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","X-GP":"1"},body:JSON.stringify({action})});
 try{
  const response=await post("wallet-profile");
  if(requestId!==homeNameRequest)return;
  // Only an explicit 401 means signed out. Other failures keep the current name.
  if(response.status===401){showHomeGuest();return;}
  if(!response.ok)return;
  const data=await response.json();
  const profileName=typeof data?.profile?.name==="string"?data.profile.name.trim():"";
  if(profileName)heading.textContent=profileName.slice(0,100);
  let displayName="";
  try{
   const customResponse=await post("wallet-customization");
   if(requestId!==homeNameRequest)return;
   if(customResponse.status===401){showHomeGuest();return;}
   if(customResponse.ok){
    const custom=await customResponse.json();
    displayName=typeof custom?.display?.display_name==="string"?custom.display.display_name.trim():"";
    const avatar=custom?.display?.avatar;
    if(typeof avatar==="string" && (avatar.startsWith("/")&&!avatar.startsWith("//")||avatar.startsWith("data:image/"))){
     const img=$("home-customer-avatar");
     if(img){img.src=avatar;img.classList.remove("is-placeholder");}
    }
   }
  }catch{}
  if(requestId!==homeNameRequest)return;
  const name=displayName||profileName;
  if(name)heading.textContent=name.slice(0,100);
 }catch{/* transient network error: keep whatever valid name is already shown */}
}
void loadHomeCustomerName();
wireProfileDrawer({trigger:$("home-profile-open"),name:$("home-customer-name"),avatar:$("home-customer-avatar")});
window.addEventListener("pageshow",()=>{void loadHomeCustomerName();});
import { formatBalancePill } from "./balance-display.js";
const money = (cents) => "৳ " + (cents / 100).toLocaleString(en ? "en-BD" : "bn-BD", {minimumFractionDigits: 2, maximumFractionDigits: 2});
// GB-47: balance pill shows whole taka + official ".00" (paisa kept exact elsewhere).
const balancePill = (cents) => "৳ " + formatBalancePill(cents, en);
const balance = $("balance"), sheet = $("sheet"), list = $("list"), amount = $("value");
let timer, balanceRequest = 0;
function concealBalance() {
  clearTimeout(timer);
  balanceRequest++;
  balance.setAttribute("aria-pressed", "false");
  balance.setAttribute("aria-busy", "false");
  balance.disabled = false;
  balance.classList.remove("balance-revealed");
  balance.lastElementChild.textContent = t("ব্যালেন্স দেখুন", "Tap for balance");
}
balance.onclick = async () => {
  if (balance.getAttribute("aria-pressed") === "true") { concealBalance(); return; }
  if (balance.getAttribute("aria-busy") === "true") return;
  if (document.body.dataset.walletMode !== "manual") {
    balance.setAttribute("aria-pressed", "true");
    balance.lastElementChild.textContent = balancePill(0);
    timer = setTimeout(concealBalance, 5000);
    return;
  }
  const requestId = ++balanceRequest;
  balance.setAttribute("aria-busy", "true");
  balance.lastElementChild.textContent = t("লোড হচ্ছে…", "Loading…");
  try {
    const response = await fetch("/app/control", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: {"Content-Type": "application/json", "X-GP": "1"},
      body: JSON.stringify({action: "wallet-state"})
    });
    if (requestId !== balanceRequest) return;
    if (response.status === 423) {
      // 5-minute PIN lock: the locked wallet must be unlocked with PIN/biometric first.
      location.assign("/app/wallet/" + (en ? "?lang=en" : ""));
      return;
    }
    if (!response.ok) {
      balance.lastElementChild.textContent = response.status === 401
        ? t("ব্যালেন্স দেখতে লগইন করুন", "Sign in to view balance")
        : t("ব্যালেন্স পাওয়া যাচ্ছে না", "Balance unavailable");
      timer = setTimeout(concealBalance, 5000);
      return;
    }
    const data = await response.json();
    if (requestId !== balanceRequest) return;
    if (!Number.isSafeInteger(data.balance)) throw new Error("Invalid balance");
    balance.setAttribute("aria-pressed", "true");
    balance.classList.add("balance-revealed");
    balance.lastElementChild.textContent = balancePill(data.balance);
    timer = setTimeout(() => {balance.classList.remove("balance-revealed"); concealBalance();}, 5000);
  } catch {
    if (requestId === balanceRequest) {
      balance.lastElementChild.textContent = t("ব্যালেন্স পাওয়া যাচ্ছে না", "Balance unavailable");
      timer = setTimeout(concealBalance, 5000);
    }
  } finally {
    if (requestId === balanceRequest) balance.setAttribute("aria-busy", "false");
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {balance.classList.remove("balance-revealed"); concealBalance();}
});
$("more").onclick = () => {
  const expand = $("more").getAttribute("aria-expanded") === "false";
  $("more").setAttribute("aria-expanded", String(expand));
  $("more").firstElementChild.textContent = expand
    ? t("কম দেখুন", "Show less")
    : t("আরও দেখুন", "Show more");
  document
    .querySelectorAll(".gp-service")
    .forEach((el, i) => (el.hidden = i >= 8 && !expand));
};
// Legacy scroll carousel (only when the old .track markup is present).
const track = document.querySelector(".track"),
  dots = [...document.querySelectorAll(".dots button")];
if (track) {
  dots.forEach(
    (dot, i) =>
      (dot.onclick = () =>
        track.scrollTo({
          left: i * (track.clientWidth + 10),
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        })),
  );
  track.onscroll = () =>
    dots.forEach((dot, i) =>
      dot.setAttribute(
        "aria-pressed",
        String(i === Math.round(track.scrollLeft / (track.clientWidth + 10))),
      ),
    );
  setInterval(() => {
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches || track.matches(":focus-within") || track.matches(":hover")) return;
    const i = dots.findIndex((d) => d.getAttribute("aria-pressed") === "true");
    dots[(i + 1) % dots.length]?.click();
  }, 3000);
}
// Offer banner slider (7 promo banners + any admin-added banners, max 10).
{
  const host = document.querySelector("[data-offer-slider]");
  if (host) {
    import("./offer-slider.js").then(({ mountOfferSlider, GP_OFFERS, syncLiveHomeBanners, openWalletTermsModal }) => {
      mountOfferSlider(host, GP_OFFERS);
      void syncLiveHomeBanners(host);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) void syncLiveHomeBanners(host); });
      document.getElementById("wallet-home-terms-open")?.addEventListener("click", () => void openWalletTermsModal());
    });
  } else {
    document.getElementById("wallet-home-terms-open")?.addEventListener("click", () => {
      import("./offer-slider.js").then(({ openWalletTermsModal }) => void openWalletTermsModal());
    });
  }
}
const info = new Map();
for (const el of document.querySelectorAll("[data-detail]"))
  info.set(el.dataset.open || el.dataset.id, el);
const name = (id) => info.get(id)?.textContent.trim() || "";
const events = {
  profile: "login",
  deposit: "deposit",
  withdraw: "withdrawal",
  users: "referral",
};
const previews = {
  send: t("নমুনা প্রাপক", "Sample recipient"),
  mobile: "01XXX-XXXXXX",
  payment: t("নমুনা দোকান", "Sample shop"),
  bill: t("বিদ্যুৎ বিল", "Electricity bill"),
};
let current = "",
  pending = false,
  activity = [],
  shortcuts = ["mobile", "bill", "users", "history"],
  selection = [];
try {
  const saved = JSON.parse(localStorage.getItem("gp.quick"));
  if (
    Array.isArray(saved) &&
    saved.length === 4 &&
    new Set(saved).size === 4 &&
    saved.every((k) => [...list.children].some((el) => el.dataset.open === k))
  )
    shortcuts = saved;
} catch {}
try {
  const saved = JSON.parse(sessionStorage.getItem("gp.history"));
  if (Array.isArray(saved))
    activity = saved
      .filter((item) => item && info.has(item.id) && Number.isFinite(item.time))
      .slice(0, 30);
} catch {}
function renderQuick() {
  if (typeof shortcutEditor !== "undefined" && shortcutEditor) {
    for (const id of shortcuts) {
      const el = [...$("quick").children].find((c) => c.dataset.open === id);
      if (el) $("quick").appendChild(el);
    }
  }
  for (const el of $("quick").children)
    el.hidden = !shortcuts.includes(el.dataset.open);
}
renderQuick();
const shortcutEditor = wireShortcutEditor({ t, en, sheet: $("sheet") });
if (shortcutEditor) shortcuts = [...shortcutEditor.getPrefs().pinned];
function renderLog() {
  $("log").replaceChildren();
  if (!activity.length)
    $("log").textContent = t("এখনো কোনো কার্যক্রম নেই।", "No activity yet.");
  for (const item of activity) {
    const row = document.createElement("article"),
      time = document.createElement("small");
    row.textContent =
      name(item.id) +
      (item.value ? " · " + money(item.value) : "") +
      (item.preview ? t(" · প্রিভিউ", " · Preview") : "");
    time.textContent = new Date(item.time).toLocaleString(
      en ? "en-GB" : "bn-BD",
    );
    row.append(time);
    $("log").append(row);
  }
}
function marks() {
  for (const el of list.children) {
    if (current === "edit")
      el.setAttribute(
        "aria-pressed",
        String(selection.includes(el.dataset.open)),
      );
    else el.removeAttribute("aria-pressed");
  }
  $("gp-dialog-ok").disabled = current === "edit" && selection.length !== 4;
}
import { icons } from "./brands.js";
import { record, summary } from "./request-view.js";
let review,
  generation = 0;
function invalidate() {
  if (!review) return;
  review = null;
  $("result").textContent = "";
  $("simulate").textContent = t("প্রিভিউ দেখুন", "Preview");
}
for (const key of ["gp-provider", "gp-network"]) {
  const select = $(key),
    group = document.createElement("div");
  group.className = "providers";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", select.parentElement.firstChild.textContent);
  select.parentElement.after(group);
  select.style.display = "none";
  for (const option of select.options) {
    const btn = document.createElement("button"),
      img = new Image(38, 38);
    btn.type = "button";
    btn.dataset.provider = option.value;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.loading = "lazy";
    img.onerror = () => img.remove();
    img.src = icons[option.value];
    btn.append(img, option.textContent);
    btn.setAttribute("aria-pressed", String(option.selected));
    btn.onclick = () => {
      select.value = option.value;
      for (const child of group.children)
        child.setAttribute("aria-pressed", String(child === btn));
      invalidate();
    };
    group.append(btn);
  }
}
sheet.addEventListener("input", invalidate);
sheet.onclose = () => {
  generation++;
  review = null;
  $("gp-phone").value = "";
};
async function request(action, data = {}) {
  const res = await fetch("/app/control", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-GP": "1" },
    body: JSON.stringify({ action, ...data }),
  });
  if (!res.ok) throw res.status;
  return res.json();
}
function problem(e) {
  return e === 401
    ? t("প্রোফাইল থেকে ডেমো লগইন করুন।", "Log in from Profile first.")
    : e === 429
      ? t("এক মিনিট পর চেষ্টা করুন।", "Try again in a minute.")
      : t(
          "সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।",
          "Check your connection and retry.",
        );
}
async function historyRows(v) {
  const box = $("requests");
  box.textContent = t("লোড হচ্ছে…", "Loading…");
  try {
    const { rows } = await request("mine");
    if (v !== generation) return;
    box.replaceChildren(
      t("সাম্প্রতিক ডেমো অনুরোধ", "Recent demo requests"),
      ...rows.map((row) => record(row, t)),
    );
  } catch (e) {
    if (v === generation) box.textContent = problem(e);
  }
}

const travelMenu = $("travel-menu");
if (travelMenu) {
  $("travel-menu-close").addEventListener("click", () => travelMenu.close());
  travelMenu.addEventListener("click", event => {
    if (event.target === travelMenu) travelMenu.close();
  });
}
const billDirectory = $("bill-directory");
if (billDirectory && location.hash === "#bill-pay") {
  if (!billDirectory.open) billDirectory.showModal();
  history.replaceState(null, "", location.pathname + location.search);
}
if (billDirectory) {
  $("bill-directory-close").addEventListener("click", () => billDirectory.close());
  billDirectory.addEventListener("click", event => {
    if (event.target === billDirectory) billDirectory.close();
  });
}
const homeNotices=walletNotices({
 dialog:$("home-wallet-notices"),list:$("home-wallet-notice-list"),closeButton:$("home-wallet-notice-close"),t,lang:en?"en-BD":"bn-BD",
 allowed:()=>document.body.dataset.walletMode==="manual",
 api:async(action,body={})=>{const res=await fetch("/app/control",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","X-GP":"1"},body:JSON.stringify({action,...body})});if(!res.ok)throw res.status;return res.json()},
 onUnavailable:()=>{const d=$("home-wallet-notices");if(!d.open)d.showModal();const list=$("home-wallet-notice-list");list.replaceChildren();const p=document.createElement("p");p.textContent=t("আপনার ব্যক্তিগত বার্তা দেখতে লগইন বা ওয়ালেট আনলক করুন।","Sign in or unlock the wallet to view private notices.");const a=document.createElement("a");a.href="/app/wallet/?mode=offers"+(en?"&lang=en":"");a.textContent=t("ওয়ালেট খুলুন","Open wallet");list.append(p,a)}
});
window.addEventListener("pageshow",()=>void homeNotices.refreshBadge());
window.addEventListener("online",()=>void homeNotices.refreshBadge());
window.addEventListener("pagehide",()=>homeNotices.dismiss(true));
document.addEventListener("visibilitychange",()=>{if(document.hidden)homeNotices.dismiss(true);else void homeNotices.refreshBadge()});
setInterval(()=>void homeNotices.refreshBadge(),30000);
void homeNotices.refreshBadge();
homeNotices.checkUrlNotice();
function openPanel(id) {
  if(id==="gift"){if(sheet?.open)sheet.close();void homeNotices.open();return;}
  // Homepage "অ্যাড মানি" and "ব্যাংক" tiles open popup modals right over the homepage.
  if ((id === "deposit" || id === "international") && typeof window.gpOpenHomePopup === "function") {
    if (sheet?.open) sheet.close();
    window.gpOpenHomePopup(id === "international" ? "bank" : "mfs");
    return;
  }
  if (id === "game") {
    location.assign("/app/games/?lang=" + (document.documentElement.lang === "en" ? "en" : "bn"));
    return;
  }
  if (id === "bill" && billDirectory) {
    if (sheet.open) sheet.close();
    if (!billDirectory.open) billDirectory.showModal();
    $("bill-directory-close").focus();
    return;
  }
  if (id === "plane" && travelMenu) {
    if (sheet.open) sheet.close();
    if (!travelMenu.open) travelMenu.showModal();
    $("travel-menu-close").focus();
    return;
  }

  if(document.body.dataset.walletMode==="manual"){
    if(id==="wallet"){balance.click();return;}
    const routes={send:"mfssend",mobile:"recharge",withdraw:"external",payment:"payment",deposit:"deposit",history:"history",profile:"profile",users:"referral",international:"international"};
    if(Object.hasOwn(routes,id)){
      location.assign("/app/wallet/?lang="+(document.documentElement.lang==="en"?"en":"bn")+"&mode="+routes[id]);
      return;
    }
  }
  generation++;
  review = null;
  $("requests").hidden = id !== "history";
  if (id === "history") historyRows(generation);
  current = id;
  selection = [...shortcuts];
  const edit = id === "edit",
    all = id === "all";
  $("title").textContent = edit
    ? t("শর্টকাট সাজান", "Edit shortcuts")
    : all
      ? t("সব সেবা", "All services")
      : name(id);
  $("detail").textContent = edit
    ? ""
    : info.get(id)?.dataset.detail || "";
  $("detail").hidden = edit;
  if (edit) shortcutEditor?.open();
  else shortcutEditor?.close();
  $("result").textContent = id === "wallet" ? money(0) : "";
  $("loan-terms").hidden = id !== "bank";
  $("demo-note").hidden = id === "bank" || document.body.dataset.walletMode === "manual";
  if(id==="bank" && document.body.dataset.walletMode==="manual"){
    const currentGeneration=generation;
    $("result").textContent=t("ঋণযোগ্যতা যাচাই হচ্ছে…","Checking loan eligibility…");
    request("wallet-loan-eligibility").then(data=>{
      if(currentGeneration!==generation||current!=="bank")return;
      const format=n=>"৳ "+(n/100).toLocaleString(en?"en-BD":"bn-BD",{minimumFractionDigits:2,maximumFractionDigits:2});
      $("detail").textContent=t("৩টি সফল লেনদেন ও মোট ৳১০,০০০ লেনদেনের পরে ২০% পর্যন্ত সম্ভাব্য ঋণসীমা; মেয়াদ ৩ মাস।","After 3 completed transactions totalling ৳10,000, indicative eligibility is 20% of transaction volume, for 3 months.");
      $("result").textContent=(data.eligible?t("সম্ভাব্য ঋণসীমা: ","Indicative limit: ")+format(data.limit):t("এখনো যোগ্য নন।","Not yet eligible."))+" · "+t("সফল লেনদেন: ","Completed transactions: ")+data.count+" · "+t("মোট: ","Volume: ")+format(data.volume);
    }).catch(()=>{if(currentGeneration===generation)$("result").textContent=t("ঋণযোগ্যতা পাওয়া যায়নি।","Eligibility unavailable.")});
  }
  $("gp-channel").hidden = !["send", "deposit", "withdraw"].includes(id);
  $("gp-operator").hidden = id !== "mobile";
  $("gp-recipient").hidden = !["send", "mobile"].includes(id);
  $("gp-phone").required = ["send", "mobile"].includes(id);
  $("gp-phone").value = "";
  $("gp-recipient-label").textContent =
    id === "mobile"
      ? t("রিচার্জের নম্বর", "Recharge number")
      : t("প্রাপকের মোবাইল নম্বর", "Recipient mobile number");
  list.hidden = !(edit || all) || edit;
  $("log").hidden = id !== "history";
  if (id === "history") renderLog();
  $("demo").hidden = !(events[id] || previews[id]);
  amount.disabled = amount.parentElement.hidden =
    !["withdraw", "deposit"].includes(id) && !previews[id];
  amount.value = "100";
  $("simulate").textContent =
    id === "profile"
      ? t("ডেমো অতিথি লগইন", "Demo guest login")
      : previews[id]
        ? t("প্রিভিউ দেখুন", "Preview")
        : t("ডেমো ইভেন্ট তৈরি করুন", "Simulate event");
  $("gp-dialog-ok").textContent = edit
    ? t("সংরক্ষণ করুন", "Save")
    : t("ঠিক আছে", "Done");
  marks();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $("close").focus();
}
for (const el of document.querySelectorAll("[data-open]"))
  el.onclick = () => {
    const id = el.dataset.open;
    if (sheet.open && current === "edit") {
      if (selection.includes(id)) selection = selection.filter((k) => k !== id);
      else if (selection.length < 4) selection.push(id);
      else {
        $("result").textContent = t(
          "প্রথমে একটি সেবা সরান।",
          "Remove one service first.",
        );
        return;
      }
      $("result").textContent = "";
      marks();
    } else openPanel(id);
  };
$("all").onclick = () => openPanel("payment");
$("edit").onclick = () => openPanel("edit");
$("close").onclick = () => sheet.close();
$("gp-dialog-ok").onclick = () => {
  if (current === "edit" && shortcutEditor) {
    shortcutEditor.save();
    shortcuts = [...shortcutEditor.getPrefs().pinned];
    shortcutEditor.close();
  } else if (current === "edit") {
    shortcuts = selection;
    renderQuick();
    try {
      localStorage.setItem("gp.quick", JSON.stringify(shortcuts));
    } catch {}
  }
  sheet.close();
};
$("demo").onsubmit = async (e) => {
  e.preventDefault();
  if (pending) return;
  pending = $("simulate").disabled = true;
  const v = generation,
    id = current,
    value = amount.disabled ? null : amount.valueAsNumber,
    preview = !!previews[id];
  let message = "";
  try {
    if (["send", "mobile"].includes(id)) {
      const phone = $("gp-phone")
        .value.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 2534))
        .replace(/[\s-]/g, "");
      if (!/^01[3-9]\d{8}$/.test(phone)) {
        message = t(
          "সঠিক ১১ সংখ্যার নম্বর দিন।",
          "Enter a valid 11-digit mobile number.",
        );
        $("gp-phone").focus();
        return;
      }
      const data = {
        kind: id,
        amount: value,
        provider: $(id === "send" ? "gp-provider" : "gp-network").value,
        plan: id === "send" ? "" : $("gp-plan").value,
        suffix: phone.slice(-4),
      };
      if (!review || Object.keys(data).some((k) => data[k] !== review[k])) {
        review = { ...data, nonce: crypto.randomUUID() };
        message = summary(data, t);
        $("simulate").textContent = t(
          "ডেমো অনুরোধ নিশ্চিত করুন",
          "Confirm demo request",
        );
        return;
      }
      const sent = review;
      try {
        const { row } = await request("submit", sent);
        if (sent !== review) return;
        review = null;
        $("demo").hidden = true;
        $("gp-recipient").hidden =
          $("gp-channel").hidden =
          $("gp-operator").hidden =
            true;
        $("gp-phone").value = "";
        message =
          "#" +
          row.seq +
          " · " +
          summary(row, t) +
          t(
            " · ডেমো অনুরোধ সংরক্ষিত। ইতিহাসে অবস্থা দেখুন।",
            " · Demo request recorded. Check History for status.",
          );
      } catch (e) {
        message = problem(e);
      }
      return;
    }
    if (preview) message = money(value) + t(" · শুধু প্রিভিউ", " · Preview only");
    else {
      const response = await fetch("/app/control", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GP": "1" },
        body: JSON.stringify({
          action: "demo",
          kind: events[id],
          amount: value,
        }),
      });
      if (!response.ok) {
        message =
          response.status === 401
            ? t(
                "প্রথমে প্রোফাইল থেকে ডেমো লগইন করুন।",
                "Log in from Profile first.",
              )
            : t("ডেমো সেবা এখন পাওয়া যাচ্ছে না।", "Demo unavailable.");
        return;
      }
      message = t("ডেমো ইভেন্ট সংরক্ষিত হয়েছে।", "Demo event recorded.");
    }
    activity = [{ id, value, preview, time: Date.now() }, ...activity].slice(
      0,
      30,
    );
    try {
      sessionStorage.setItem("gp.history", JSON.stringify(activity));
    } catch {}
    if (current === "history") renderLog();
  } catch {
    message = t("সংযোগ পরীক্ষা করুন।", "Check your connection.");
  } finally {
    pending = $("simulate").disabled = false;
    if (generation === v) {
      $("result").textContent = message;
      $("result").scrollIntoView({ block: "nearest" });
    }
  }
};

// Right-edge Global Pay drawer; focus, Escape and backdrop all close it.
const menuOpen=$("wallet-menu-open"),menu=$("wallet-side-menu"),menuBackdrop=$("wallet-menu-backdrop"),menuClose=$("wallet-menu-close");
let menuReturnFocus=null;
function setWalletMenu(open){
 if(!menu||!menuOpen)return;
 if(open){menuReturnFocus=document.activeElement;menuBackdrop.hidden=false;menu.inert=false;menu.setAttribute("aria-hidden","false");menu.classList.add("is-open");menuOpen.setAttribute("aria-expanded","true");document.body.classList.add("wallet-menu-active");menuClose.focus();}
 else{menu.classList.remove("is-open");menu.inert=true;menu.setAttribute("aria-hidden","true");menuBackdrop.hidden=true;menuOpen.setAttribute("aria-expanded","false");document.body.classList.remove("wallet-menu-active");(menuReturnFocus?.isConnected?menuReturnFocus:menuOpen).focus();}
}
menuOpen?.addEventListener("click",()=>setWalletMenu(true));
menuClose?.addEventListener("click",()=>setWalletMenu(false));
menuBackdrop?.addEventListener("click",()=>setWalletMenu(false));
document.addEventListener("keydown",event=>{if(!menu?.classList.contains("is-open"))return;if(event.key==="Escape"){event.preventDefault();setWalletMenu(false);}else if(event.key==="Tab"){const controls=[...menu.querySelectorAll('button:not([disabled]),a[href]')];if(!controls.length)return;const first=controls[0],last=controls[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});


// Wallet-host-only PWA installation: the install event belongs to this origin,
// not the public marketing website on a different hostname.
(() => {
  const params = new URLSearchParams(location.search);
  // Installation is available to guests before registration or login.
  if (location.hostname !== "wallet.globalpay.agency") return;
  if (params.get("install") !== "1") return;
  const en = document.documentElement.lang === "en";
  const t = (bn, english) => en ? english : bn;
  const banner = document.createElement("section");
  banner.setAttribute("role", "region");
  banner.setAttribute("aria-label", t("ওয়ালেট ইনস্টল", "Install wallet"));
  banner.style.cssText = "position:fixed;z-index:9999;left:12px;right:12px;bottom:16px;max-width:440px;margin:auto;background:#fff;color:#182435;border:2px solid #e2136e;border-radius:16px;padding:16px;box-shadow:0 8px 32px #0003;font:15px system-ui,sans-serif";
  const label = document.createElement("p");
  label.style.cssText = "margin:0 0 12px;line-height:1.5";
  const install = document.createElement("button");
  install.type = "button";
  install.textContent = t("ওয়ালেট অ্যাপ ইনস্টল করুন", "Install wallet app");
  install.style.cssText = "background:#b90d59;color:white;border:0;border-radius:10px;padding:12px;font:700 15px system-ui;min-height:44px";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = t("বন্ধ করুন", "Close");
  close.style.cssText = "background:white;color:#182435;border:1px solid #8d9aaa;border-radius:10px;padding:12px;margin-left:8px;min-height:44px";
  close.onclick = () => banner.remove();
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let deferred = null;
  function update() {
    if (standalone) { banner.remove(); return; }
    label.textContent = ios
      ? t("Safari-তে Share → Add to Home Screen → Add চাপুন।", "In Safari, tap Share → Add to Home Screen → Add.")
      : deferred
        ? t("নিচের বাটনে চাপলে ব্রাউজারের অ্যাপ ইনস্টল নিশ্চিতকরণ দেখাবে।", "Tap below to open the browser's app installation confirmation.")
        : t("ব্রাউজারের মেনু থেকে Install app অথবা Add to Home screen বেছে নিন।", "Choose Install app or Add to Home screen from your browser menu.");
    install.hidden = ios || !deferred;
  }
  install.onclick = async () => {
    if (!deferred) return;
    const prompt = deferred; deferred = null;
    try { await prompt.prompt(); await prompt.userChoice; } catch {}
    update();
  };
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferred = event;
    update();
  });
  window.addEventListener("appinstalled", () => banner.remove());
  banner.append(label, install, close);
  document.body.append(banner);
  update();
})();
