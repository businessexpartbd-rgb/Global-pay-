import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateSupportReply, SYSTEM_PROMPT } from "../src/lib/support-chat.js";

const root = path.resolve(import.meta.dirname, "..");
const walletHtml = fs.readFileSync(path.join(root, "src/pages/app/wallet.astro"), "utf8");
const pinBoxes = fs.readFileSync(path.join(root, "src/components/WalletPinBoxes.astro"), "utf8");
const consoleHtml = fs.readFileSync(path.join(root, "src/pages/app/console.astro"), "utf8");
const appIndex = fs.readFileSync(path.join(root, "src/pages/app/index.astro"), "utf8");

// 1. MFS exact order: bKash, Nagad, Rocket, Upay
const bIdx = walletHtml.indexOf('data-mfs-pick="bkash"');
const nIdx = walletHtml.indexOf('data-mfs-pick="nagad"');
const rIdx = walletHtml.indexOf('data-mfs-pick="rocket"');
const uIdx = walletHtml.indexOf('data-mfs-pick="upay"');
assert.ok(bIdx > 0 && bIdx < nIdx && nIdx < rIdx && rIdx < uIdx, "MFS logos must be in exact order: bKash, Nagad, Rocket, Upay");
assert.ok(walletHtml.includes("টাকা ওয়ালেটে যুক্ত করতে ট্যাপ করুন"), "MFS instruction line missing");
assert.ok(fs.existsSync(path.join(root, "public/images/upay.svg")), "upay.svg missing");

// 2. Verbatim Bangladesh Bank regulatory notice in T&C modal
assert.ok(
  walletHtml.includes("বাংলাদেশ ব্যাংকের নিয়ন্ত্রক কাঠামোর আওতাধীন ডিজিটাল আর্থিক সেবাগুলোকে এক প্ল্যাটফর্মে আনার লক্ষ্যে Global Pay।"),
  "Regulatory notice missing from Wallet T&C modal"
);

// 3. Admin Panel has Upay in exact 4th order & Support Tickets section
const cb = consoleHtml.indexOf('value="bkash"');
const cn = consoleHtml.indexOf('value="nagad"');
const cr = consoleHtml.indexOf('value="rocket"');
const cu = consoleHtml.indexOf('value="upay"');
assert.ok(cb > 0 && cb < cn && cn < cr && cr < cu, "Admin MFS dropdown must be bKash, Nagad, Rocket, Upay");
assert.ok(consoleHtml.includes('id="admin-support-section"'), "Admin Support Tickets section missing");

// 4. Single-field 6-digit masked PIN (NO 6 separate digit boxes, NO "আনলক করুন" button)
assert.ok(!pinBoxes.includes("data-pin-box="), "6 separate PIN digit boxes must be removed");
assert.ok(pinBoxes.includes("data-pin-single-input"), "Single 6-digit PIN input missing");
assert.ok(!walletHtml.includes('id="pin-unlock-submit"'), "Unlock button must be removed for auto-unlock");

// 5. Upcoming features badge + reassuring line & zero demo text on wallet home
assert.ok(appIndex.includes("আমরা প্রক্রিয়াধীন হালনাগাদ করতেছি, আপডেট পাবেন।"), "Upcoming reassuring text missing");
assert.ok(!appIndex.includes("এটি একটি ডেমো ব্যালেন্স"), "Demo balance text must be removed");

// 6. Support prompt contains all required rules
assert.ok(SYSTEM_PROMPT.includes("৩০-৫০%") || SYSTEM_PROMPT.includes("30%–50%"), "Weekly bonus 30-50% missing from prompt");
assert.ok(SYSTEM_PROMPT.includes("১০% ইনস্ট্যান্ট ক্যাশব্যাক"), "10% referral cashback missing from prompt");
assert.ok(SYSTEM_PROMPT.includes("প্রসেসিং চলছে"), "Play/App Store beta processing rule missing from prompt");
assert.ok(SYSTEM_PROMPT.includes("NEVER state any specific Taka amount, number, or percentage for the first-deposit instant bonus"), "First deposit instant bonus no-number rule missing");

// 7. Live Gemini AI check when GEMINI_API_KEY is available
const key = process.env.GEMINI_API_KEY || "";
if (key) {
  const r1 = await generateSupportReply({
    key,
    message: "রেফারাল লিংক দিয়ে অ্যাকাউন্ট খুললে আর প্রথম ডিপোজিটে কী বোনাস পাওয়া যায়?",
    isFirstTurn: true,
    history: [],
  });
  assert.ok(r1.reply.startsWith("আসসালামু আলাইকুম"), "First turn must start with Salam: " + r1.reply);
  assert.ok(r1.reply.includes("১০%") || r1.reply.includes("10%"), "Must mention 10% referral cashback: " + r1.reply);
  assert.ok(r1.reply.includes("ইনস্ট্যান্ট বোনাস"), "Must mention ইনস্ট্যান্ট বোনাস: " + r1.reply);

  const r2 = await generateSupportReply({
    key,
    message: "অ্যাপটা গুগল প্লে স্টোরে পাওয়া যাচ্ছে না কেন?",
    isFirstTurn: false,
    history: [
      { role: "user", text: "রেফারাল লিংক দিয়ে অ্যাকাউন্ট খুললে কী বোনাস পাওয়া যায়?" },
      { role: "model", text: r1.reply },
    ],
  });
  assert.ok(!/^আসসালামু/i.test(r2.reply), "Ongoing turn must NOT repeat Salam: " + r2.reply);
  assert.ok(/বেটা|প্রসেসিং|Beta|processing/i.test(r2.reply), "Must explain Beta & Play/App Store processing: " + r2.reply);
  console.log("LIVE GEMINI R1 (" + r1.source + "):", r1.reply);
  console.log("LIVE GEMINI R2 (" + r2.source + "):", r2.reply);
}

console.log("v13 Wallet + Admin + Support + PIN + Speed upgrade checks passed!");
