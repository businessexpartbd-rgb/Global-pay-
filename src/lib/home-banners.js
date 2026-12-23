// Wallet Homepage Banner Slider: D1 schema, seeded 6 cards, binary image validation, public feed & Admin CRUD.

export const DEFAULT_TERMS_BN = "১. পরিচিতি ও বিটা মোড\nGlobal Pay একটি স্বতন্ত্র ডিজিটাল ওয়ালেট প্ল্যাটফর্ম, যা বর্তমানে বিটা (Beta) মোডে একাধিক মোবাইল ব্যাংকিং পেমেন্ট মাধ্যম (বিকাশ, নগদ, রকেট, উপায়) ব্যবহারকারীদের সুবিধার্থে এক জায়গায় সাজিয়ে দিচ্ছে।\n\n২. স্বচ্ছ ডিসক্লেইমার\nGlobal Pay বাংলাদেশ ব্যাংক বা কোনো মোবাইল ফিন্যান্সিয়াল সার্ভিস (bKash, Nagad, Rocket, Upay)-এর অধীনস্থ, অনুমোদিত বা অফিসিয়াল সহযোগী প্রতিষ্ঠান নয়। সকল লেনদেন, বোনাস ও প্যাক সার্ভিস নিজস্ব অ্যাডমিন যাচাই প্রক্রিয়ার মাধ্যমে পরিচালিত হয়।\n\n৩. যোগ্যতা ও বোনাস শর্তাবলি\n- প্রতিটি অফার ও বোনাসের জন্য নির্ধারিত ন্যূনতম পরিমাণ, সফল পেমেন্ট ও সঠিক ট্রানজ্যাকশন আইডি (TrxID) যাচাই বাধ্যতামূলক।\n- প্রতিটি অফার একটি অ্যাকাউন্ট বা একটি যোগ্য লেনদেনে একবারই প্রযোজ্য এবং চূড়ান্ত অনুমোদন অ্যাডমিন রিভিউ-সাপেক্ষ।\n\n৪. পেমেন্ট, যাচাই ও সহায়তা নীতি\n- ভুল নম্বর, ডুপ্লিকেট বা ভুয়া TrxID কিংবা শর্ত ভঙ্গের ক্ষেত্রে অর্ডার বাতিল হতে পারে।\n- যেকোনো অভিযোগ, প্রশ্ন বা সহায়তার জন্য ইন-অ্যাপ সাপোর্ট সেকশনে যোগাযোগ করুন।\n\n৫. পরিবর্তন ও সীমা\nবিটা মোডে ফিচার, বোনাস হার, প্যাকের মূল্য বা শর্তাবলি পূর্বনোটিশ ছাড়াই আপডেট বা স্থগিত হতে পারে। প্রযোজ্য সীমা ও নিয়ম মেনে ব্যবহার বাধ্যতামূলক।";
export const DEFAULT_TERMS_EN = "1. Overview & Beta Mode\nGlobal Pay is an independent digital wallet platform currently operating in Beta mode to conveniently organize multiple mobile banking payment channels (bKash, Nagad, Rocket, Upay) in one place.\n\n2. Independent Disclaimer\nGlobal Pay is NOT operated under, licensed by, regulated by, or officially affiliated with Bangladesh Bank or any mobile financial service (bKash, Nagad, Rocket, Upay). All transactions, bonuses, and pack services are processed through our own admin verification flow.\n\n3. Eligibility & Bonus Rules\n- Each offer or bonus requires meeting the minimum amount, completing a real payment, and passing Transaction ID (TrxID) verification.\n- Offers apply once per eligible account or qualifying transaction and remain subject to final admin review.\n\n4. Payment, Review & Support Policy\n- Orders with an incorrect recipient number, duplicate or invalid TrxID, or policy violations may be rejected.\n- For disputes or assistance, please contact the in-app Support section.\n\n5. Modifications & Limits\nDuring Beta mode, features, bonus rates, pack pricing, and terms may be updated or suspended without prior notice. Usage is subject to applicable limits and rules.";

export const ACTION_TYPES = new Set(['none', 'deposit', 'recharge', 'offers', 'invite', 'send', 'withdraw', 'support', 'url']);
const ALLOWED_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const MAX_IMAGE_BYTES = 300 * 1024;

export const SEEDED_HOME_BANNERS = [
  {
    id: 'instant-bonus',
    title: 'লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাস! শুধু আপনি পাচ্ছেন',
    title_en: 'Up to ৳1 Lakh Instant Bonus! Exclusively for You',
    alt_text: 'লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাস! শুধু আপনি পাচ্ছেন',
    description: "গ্লোবাল পে ওয়ালেটে অনুমোদিত যেকোনো মোবাইল ব্যাংকিং মাধ্যমে অ্যাড মানি করে উপভোগ করুন বিশেষ ইনস্ট্যান্ট বোনাস অফার।\n\n- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে আসল TrxID জমা দিন।\n- অ্যাডমিন যাচাই শেষে আপনার ওয়ালেটে ব্যালেন্স ও প্রযোজ্য বোনাস যুক্ত হবে।",
    description_en: 'Add money to your Global Pay wallet via any supported mobile banking channel and enjoy our special instant bonus offer.\n\n- Pay via bKash, Nagad, Rocket, or Upay and submit your real TrxID.\n- Once verified by admin, your balance and eligible bonus are credited.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'অ্যাড মানি / ডিপোজিট করুন →',
    cta_label_en: 'Add Money / Deposit →',
    image_url: '/images/banners/instant-bonus.webp',
    action_type: 'deposit',
    action_url: '',
    sort_order: 1,
    enabled: 1,
  },
  {
    id: 'all-wallets-bonus',
    title: 'বিকাশ, নগদ, রকেট, উপায় সব ওয়ালেট এখন এক জায়গায়! প্রতিবার অ্যাড মানিতে নিশ্চিত অফার!',
    title_en: 'bKash, Nagad, Rocket & Upay in One Wallet! Offer on Every Add Money!',
    alt_text: 'বিকাশ, নগদ, রকেট, উপায় সব ওয়ালেট এখন এক জায়গায়',
    description: "একই ওয়ালেট থেকে বিকাশ, নগদ, রকেট ও উপায়ের মাধ্যমে সহজেই অ্যাড মানি করুন।\n\n- প্রতিবার সঠিক পেমেন্ট ও TrxID যাচাইয়ের মাধ্যমে উপভোগ করুন আমাদের বিটা মোডের বিশেষ অফার সুবিধা।",
    description_en: 'Add money seamlessly using bKash, Nagad, Rocket, or Upay from a single wallet interface.\n\n- Enjoy our Beta mode promotional offers on every verified payment with a real TrxID.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'অ্যাড মানি / ডিপোজিট করুন →',
    cta_label_en: 'Add Money / Deposit →',
    image_url: '/images/banners/all-wallets-bonus.webp',
    action_type: 'deposit',
    action_url: '',
    sort_order: 2,
    enabled: 1,
  },
  {
    id: 'unlimited-internet',
    title: 'আনলিমিটেড ইন্টারনেট প্যাক এবং আরও অফার স্বল্প মূল্যে!',
    title_en: 'Unlimited Internet Packs & More Offers at Low Prices!',
    alt_text: 'আনলিমিটেড ইন্টারনেট প্যাক এবং আরও অফার স্বল্প মূল্যে',
    description: "গ্রামীণফোন, রবি, এয়ারটেল, বাংলালিংক ও টেলিটকের জন্য সাশ্রয়ী আনলিমিটেড ও মেগা ইন্টারনেট প্যাক এখন সরাসরি ওয়ালেটেই।\n\n- আপনার অপারেটর ও নম্বর যাচাই করে পছন্দের প্যাক অর্ডার করুন।",
    description_en: 'Get affordable unlimited and mega internet data packs for Grameenphone, Robi, Airtel, Banglalink, and Teletalk directly in your wallet.\n\n- Select your operator, verify your number, and order anytime.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'ইন্টারনেট প্যাক দেখুন →',
    cta_label_en: 'View Internet Packs →',
    image_url: '/images/banners/unlimited-internet.webp',
    action_type: 'recharge',
    action_url: '',
    sort_order: 3,
    enabled: 1,
  },
  {
    id: 'first-deposit-double',
    title: 'সহজে সাইন আপ · সব মোবাইল ব্যাংকিং এখন এক ওয়ালেটে! প্রথম ডিপোজিটে দ্বিগুণ বোনাস!',
    title_en: 'Easy Sign-Up · All Mobile Banking in One Wallet! Double Bonus on First Deposit!',
    alt_text: 'সহজে সাইন আপ · প্রথম ডিপোজিটে দ্বিগুণ বোনাস',
    description: "নতুন অ্যাকাউন্টে প্রথম সফল ডিপোজিটে থাকছে বিশেষ স্বাগতম বোনাস অফার।\n\n- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে সঠিক TrxID জমা দিন এবং অ্যাডমিন অনুমোদনের পর বোনাস সুবিধা উপভোগ করুন।",
    description_en: 'New accounts receive a special welcome bonus on their first verified deposit.\n\n- Pay via bKash, Nagad, Rocket, or Upay, submit your real TrxID, and enjoy your welcome bonus after admin review.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'অ্যাড মানি / ডিপোজিট করুন →',
    cta_label_en: 'Add Money / Deposit →',
    image_url: '/images/banners/first-deposit-double.webp',
    action_type: 'deposit',
    action_url: '',
    sort_order: 4,
    enabled: 1,
  },
  {
    id: 'deposit-1000-bonus',
    title: 'প্রথম ১০০০ টাকা ডিপোজিটে ৫০% থেকে ১০০% ইনস্ট্যান্ট বোনাস প্লাস!',
    title_en: '50% to 100% Instant Bonus Plus on Your First ৳1,000 Deposit!',
    alt_text: 'প্রথম ১০০০ টাকা ডিপোজিটে ৫০% থেকে ১০০% ইনস্ট্যান্ট বোনাস প্লাস',
    description: "প্রথমবার ন্যূনতম ৳১,০০০ অ্যাড মানি করলে প্রযোজ্য শর্তসাপেক্ষে থাকছে ৫০% থেকে ১০০% পর্যন্ত ইনস্ট্যান্ট বোনাস প্লাস অফার।\n\n- সফল পেমেন্টের আসল TrxID দিয়ে অর্ডার জমা দিন।",
    description_en: 'Make your first qualifying deposit of ৳1,000 or more to unlock 50% to 100% Instant Bonus Plus subject to offer terms.\n\n- Submit your real payment TrxID to request verification.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'অ্যাড মানি / ডিপোজিট করুন →',
    cta_label_en: 'Add Money / Deposit →',
    image_url: '/images/banners/deposit-1000-bonus.webp',
    action_type: 'deposit',
    action_url: '',
    sort_order: 5,
    enabled: 1,
  },
  {
    id: 'invite-10-bonus',
    title: 'ইনভাইটে অ্যাকাউন্ট খুললেই ১০% ইনস্ট্যান্ট বোনাস!',
    title_en: '10% Instant Bonus on Invited Account Sign-Up!',
    alt_text: 'ইনভাইটে অ্যাকাউন্ট খুললেই ১০% ইনস্ট্যান্ট বোনাস',
    description: "আপনার ব্যক্তিগত রেফারেল লিংক বন্ধু ও পরিবারের সাথে শেয়ার করুন।\n\n- আপনার ইনভাইট লিংক দিয়ে নতুন অ্যাকাউন্ট খুলে সফল লেনদেন করলে প্রযোজ্য ১০% রেফারেল বোনাস সুবিধা উপভোগ করুন।",
    description_en: 'Share your personal referral link with friends and family.\n\n- When they sign up through your link and complete a verified transaction, earn an eligible 10% referral bonus.',
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: 'ইনভাইট করুন →',
    cta_label_en: 'Invite Now →',
    image_url: '/images/banners/invite-10-bonus.webp',
    action_type: 'invite',
    action_url: '',
    sort_order: 6,
    enabled: 1,
  },
  {
    id: "easy-add-money-247",
    title: "সহজ প্রক্রিয়ায় সরাসরি ব্যালেন্স যুক্ত মূল ওয়ালেটে · প্রতিদিন ২৪ ঘণ্টা · আনলিমিটেড",
    title_en: "Easy Direct Balance Credit to Main Wallet · 24/7 Unlimited",
    alt_text: "সহজ প্রক্রিয়ায় সরাসরি মূল ওয়ালেটে ব্যালেন্স যুক্ত ২৪/৭ আনলিমিটেড",
    description: "দিনের যেকোনো সময় সহজ প্রক্রিয়ায় বিকাশ, নগদ, রকেট বা উপায়ের মাধ্যমে আপনার মূল ওয়ালেটে ব্যালেন্স যুক্ত করুন।\n\n- প্রতিদিন ২৪ ঘণ্টা অর্ডার জমা দেওয়ার সুবিধা।\n- সফল পেমেন্ট ও আসল TrxID যাচাই শেষে ব্যালেন্স সরাসরি মূল ওয়ালেটে যুক্ত হয়।",
    description_en: "Add balance directly to your main wallet anytime via bKash, Nagad, Rocket, or Upay.\n\n- Submit deposit requests 24/7.\n- Balance is credited to your main wallet after verifying your real payment TrxID.",
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: "অ্যাড মানি / ডিপোজিট করুন →",
    cta_label_en: "Add Money / Deposit →",
    image_url: "/images/banners/easy-add-money-247.webp",
    action_type: "deposit",
    action_url: '',
    sort_order: 7,
    enabled: 1,
  },
  {
    id: "add-money-1000-dhamaka",
    title: "৳১,০০০ টাকা অ্যাড মানিতে অবিশ্বাস্য ধামাকা অফার!",
    title_en: "৳1,000 Add Money Dhamaka Offer!",
    alt_text: "৳১,০০০ টাকা অ্যাড মানিতে অবিশ্বাস্য ধামাকা",
    description: "মিস করবেন না! অনুমোদিত যেকোনো মাধ্যমে ৳১,০০০ টাকা অ্যাড মানি করলেই থাকছে স্পেশাল ধামাকা অফার।\n\n- টাকা পাঠিয়ে আসল ট্রানজ্যাকশন আইডি (TrxID) জমা দিন।\n- অ্যাডমিন যাচাই সম্পন্ন হলেই ব্যালেন্স ও প্রযোজ্য অফার সুবিধা উপভোগ করুন।",
    description_en: "Don't miss out! Add ৳1,000 via any supported channel to enjoy our special Dhamaka offer.\n\n- Send payment and submit your real TrxID.\n- Once verified by admin, enjoy your balance and eligible offer benefit.",
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: "অ্যাড মানি / ডিপোজিট করুন →",
    cta_label_en: "Add Money / Deposit →",
    image_url: "/images/banners/add-money-1000-dhamaka.webp",
    action_type: "deposit",
    action_url: '',
    sort_order: 8,
    enabled: 1,
  },
  {
    id: "weekly-golden-flash",
    title: "উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফার!",
    title_en: "Weekly Add Money Golden Flash Offer!",
    alt_text: "উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফার",
    description: "সাপ্তাহিক গোল্ডেন ফ্ল্যাশ অফারে অ্যাড মানি করে উপভোগ করুন বিশেষ বোনাস সুবিধা।\n\n- সীমিত সময়ের ফ্ল্যাশ অফার চলাকালীন সঠিক পেমেন্ট ও আসল TrxID জমা দিন।\n- অ্যাডমিন অনুমোদনের পর বোনাস যুক্ত হবে।",
    description_en: "Add money during our Weekly Golden Flash Offer to enjoy special bonus rewards.\n\n- Submit a verified payment and real TrxID during the flash window.\n- Eligible rewards are credited after admin review.",
    terms: DEFAULT_TERMS_BN,
    terms_en: DEFAULT_TERMS_EN,
    cta_label: "অ্যাড মানি / ডিপোজিট করুন →",
    cta_label_en: "Add Money / Deposit →",
    image_url: "/images/banners/weekly-golden-flash.webp",
    action_type: "deposit",
    action_url: '',
    sort_order: 9,
    enabled: 1,
  },
];

const SEED_BY_ID = new Map(SEEDED_HOME_BANNERS.map((b) => [b.id, b]));

export async function ensureHomeBannersSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_home_banners (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      alt_text TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      terms TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      image_data TEXT,
      image_mime TEXT NOT NULL DEFAULT 'image/webp',
      action_type TEXT NOT NULL DEFAULT 'none' CHECK(action_type IN ('none','deposit','recharge','offers','invite','send','withdraw','support','url')),
      action_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS gp_home_banners_order ON gp_home_banners(enabled, sort_order ASC, updated_at DESC)'),
    ...SEEDED_HOME_BANNERS.map((r) =>
      db.prepare(`INSERT OR IGNORE INTO gp_home_banners
        (id, title, alt_text, description, terms, cta_label, image_url, image_data, image_mime, action_type, action_url, sort_order, enabled, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'image/webp', ?, '', ?, 1, 1766530000000)`)
        .bind(r.id, r.title, r.alt_text, r.description, r.terms, r.cta_label, r.image_url, r.action_type, r.sort_order)
    ),
  ]);
}

function decodeBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function validateBannerImage(dataUri) {
  if (typeof dataUri !== 'string') return { ok: false, code: 'invalid_image' };
  const trimmed = dataUri.trim();
  const match = trimmed.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return { ok: false, code: 'invalid_image_format' };
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIMES.has(mime)) return { ok: false, code: 'unsupported_image_mime' };
  const cleanB64 = match[2].replace(/\s+/g, '');
  if (cleanB64.length > 420000) return { ok: false, code: 'image_too_large' };
  let bytes;
  try {
    bytes = decodeBase64(cleanB64);
  } catch {
    return { ok: false, code: 'invalid_image_base64' };
  }
  if (bytes.length < 16 || bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, code: 'image_too_large' };
  }
  const isWebp = mime === 'image/webp' && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  const isJpeg = mime === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = mime === 'image/png' && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (!isWebp && !isJpeg && !isPng) {
    return { ok: false, code: 'invalid_image_magic' };
  }
  return { ok: true, mime, base64: cleanB64, bytes };
}

export function validateSafeUrl(raw, allowEmpty = true) {
  if (typeof raw !== 'string') return allowEmpty ? '' : null;
  const s = raw.trim();
  if (!s) return allowEmpty ? '' : null;
  if (s.length > 300) return null;
  if (s.startsWith('/') && !s.startsWith('//') && !/[\s<>"]/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.toString();
  } catch {}
  return null;
}

export function validateBannerImageUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > 300) return null;
  if ((s.startsWith('/images/') || s.startsWith('/api/banners/img/')) && !s.includes('..') && !/[\s<>"]/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.toString();
  } catch {}
  return null;
}

function formatPublicBanner(row) {
  const seed = SEED_BY_ID.get(row.id);
  let url = row.image_url || '';
  if (url.startsWith('/api/banners/img/') && !url.includes('?v=') && row.updated_at) {
    url = url + '?v=' + row.updated_at;
  }
  return {
    id: row.id,
    title: row.title || '',
    title_en: seed?.title_en || row.title || '',
    alt_text: row.alt_text || row.title || '',
    description: row.description || '',
    description_en: seed?.description_en || row.description || '',
    terms: row.terms || DEFAULT_TERMS_BN,
    terms_en: seed?.terms_en || row.terms || DEFAULT_TERMS_EN,
    cta_label: row.cta_label || '',
    cta_label_en: seed?.cta_label_en || row.cta_label || '',
    image_url: url,
    action_type: row.action_type || 'none',
    action_url: row.action_url || '',
    sort_order: Number(row.sort_order || 0),
    enabled: Number(row.enabled) === 1 ? 1 : 0,
    updated_at: Number(row.updated_at || 0),
  };
}

export async function listEnabledHomeBanners(db) {
  await ensureHomeBannersSchema(db);
  const res = await db
    .prepare('SELECT id, title, alt_text, description, terms, cta_label, image_url, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners WHERE enabled=1 ORDER BY sort_order ASC, updated_at DESC')
    .all();
  return (res.results || []).map(formatPublicBanner);
}

export async function homeBannerAdmin({ b, db, sql, now, reply, hash }) {
  await ensureHomeBannersSchema(db);
  const authed = await sql('SELECT 1 AS ok FROM gp_sessions WHERE hash=? AND expires>?', hash, now).first();
  if (!authed) return reply(401);

  const a = b.action;

  if (a === 'ledger-banner-list') {
    const res = await sql(
      'SELECT id, title, alt_text, description, terms, cta_label, image_url, image_mime, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners ORDER BY sort_order ASC, updated_at DESC'
    ).all();
    return reply(200, { banners: (res.results || []).map(formatPublicBanner) });
  }

  if (a === 'ledger-banner-toggle') {
    const id = typeof b.id === 'string' ? b.id.trim() : '';
    if (!/^[a-z0-9-]{1,64}$/.test(id)) return reply(400, { code: 'invalid_id' });
    const enabled = b.enabled === true || b.enabled === 1 ? 1 : 0;
    const row = await sql('UPDATE gp_home_banners SET enabled=?, updated_at=? WHERE id=? RETURNING id, enabled', enabled, now, id).first();
    return row ? reply(200, { ok: true, id: row.id, enabled: row.enabled }) : reply(404);
  }

  if (a === 'ledger-banner-reorder') {
    if (Array.isArray(b.order) && b.order.length) {
      const ids = b.order.filter((x) => typeof x === 'string' && /^[a-z0-9-]{1,64}$/.test(x)).slice(0, 100);
      if (!ids.length) return reply(400);
      await db.batch(ids.map((id, i) => db.prepare('UPDATE gp_home_banners SET sort_order=?, updated_at=? WHERE id=?').bind(i + 1, now, id)));
      return reply(200, { ok: true });
    }
    const id = typeof b.id === 'string' ? b.id.trim() : '';
    const dir = b.direction === 'up' ? -1 : b.direction === 'down' ? 1 : 0;
    if (!/^[a-z0-9-]{1,64}$/.test(id) || !dir) return reply(400);
    const all = (await sql('SELECT id, sort_order FROM gp_home_banners ORDER BY sort_order ASC, updated_at DESC').all()).results || [];
    const idx = all.findIndex((r) => r.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= all.length) return reply(200, { ok: true });
    const reordered = [...all];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    await db.batch(reordered.map((r, i) => db.prepare('UPDATE gp_home_banners SET sort_order=?, updated_at=? WHERE id=?').bind(i + 1, now, r.id)));
    return reply(200, { ok: true });
  }

  if (a === 'ledger-banner-delete') {
    const id = typeof b.id === 'string' ? b.id.trim() : '';
    if (!/^[a-z0-9-]{1,64}$/.test(id)) return reply(400, { code: 'invalid_id' });
    const row = await sql('DELETE FROM gp_home_banners WHERE id=? RETURNING id', id).first();
    return row ? reply(200, { ok: true, id: row.id }) : reply(404);
  }

  if (a === 'ledger-banner-save') {
    const rawId = typeof b.id === 'string' ? b.id.trim().toLowerCase() : '';
    if (rawId && !/^[a-z0-9-]{1,64}$/.test(rawId)) return reply(400, { code: 'invalid_id' });
    const id = rawId || ('banner-' + crypto.randomUUID().slice(0, 8));
    const title = typeof b.title === 'string' ? b.title.trim().slice(0, 180) : '';
    const altText = (typeof b.alt_text === 'string' ? b.alt_text.trim().slice(0, 180) : '') || title;
    const description = typeof b.description === 'string' ? b.description.trim().slice(0, 1600) : '';
    const terms = (typeof b.terms === 'string' ? b.terms.trim().slice(0, 3000) : '') || DEFAULT_TERMS_BN;
    const ctaLabel = typeof b.cta_label === 'string' ? b.cta_label.trim().slice(0, 80) : '';
    const actionType = ACTION_TYPES.has(b.action_type) ? b.action_type : 'none';
    const actionUrl = actionType === 'url' ? validateSafeUrl(b.action_url, false) : '';
    if (actionType === 'url' && !actionUrl) return reply(400, { code: 'invalid_action_url' });
    const sortOrder = Number.isInteger(Number(b.sort_order)) ? Math.max(-1000, Math.min(10000, Number(b.sort_order))) : 0;
    const enabled = b.enabled === false || b.enabled === 0 ? 0 : 1;

    const existing = await sql('SELECT id, image_url, image_data, image_mime FROM gp_home_banners WHERE id=?', id).first();

    let imageUrl = '';
    let imageData = existing?.image_data ?? null;
    let imageMime = existing?.image_mime || 'image/webp';

    if (typeof b.image_data === 'string' && b.image_data.trim()) {
      const img = validateBannerImage(b.image_data);
      if (!img.ok) return reply(400, { code: img.code });
      imageData = 'data:' + img.mime + ';base64,' + img.base64;
      imageMime = img.mime;
      imageUrl = '/api/banners/img/' + id;
    } else if (typeof b.image_url === 'string' && b.image_url.trim()) {
      const cleanUrl = validateBannerImageUrl(b.image_url.split('?')[0]);
      if (!cleanUrl) return reply(400, { code: 'invalid_image_url' });
      imageUrl = cleanUrl;
      if (!cleanUrl.startsWith('/api/banners/img/')) imageData = null;
    } else if (existing?.image_url) {
      imageUrl = existing.image_url;
    } else {
      return reply(400, { code: 'image_required' });
    }

    await sql(
      `INSERT INTO gp_home_banners(id, title, alt_text, description, terms, cta_label, image_url, image_data, image_mime, action_type, action_url, sort_order, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title,
         alt_text=excluded.alt_text,
         description=excluded.description,
         terms=excluded.terms,
         cta_label=excluded.cta_label,
         image_url=excluded.image_url,
         image_data=excluded.image_data,
         image_mime=excluded.image_mime,
         action_type=excluded.action_type,
         action_url=excluded.action_url,
         sort_order=excluded.sort_order,
         enabled=excluded.enabled,
         updated_at=excluded.updated_at`,
      id, title, altText, description, terms, ctaLabel, imageUrl, imageData, imageMime, actionType, actionUrl, sortOrder, enabled, now
    ).run();

    const saved = await sql(
      'SELECT id, title, alt_text, description, terms, cta_label, image_url, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners WHERE id=?',
      id
    ).first();
    return reply(200, { ok: true, banner: formatPublicBanner(saved) });
  }

  return reply(400);
}
