// Wallet Homepage Banner Slider: D1 schema, seeded 6 cards, binary image validation, public feed & Admin CRUD.

export const DEFAULT_TERMS_BN = "১. পরিচিতি ও বিটা মোড\nGlobal Pay একটি স্বতন্ত্র ডিজিটাল ওয়ালেট প্ল্যাটফর্ম, যা বর্তমানে বিটা (Beta) মোডে একাধিক মোবাইল ব্যাংকিং পেমেন্ট মাধ্যম (বিকাশ, নগদ, রকেট, উপায়) ব্যবহারকারীদের সুবিধার্থে এক জায়গায় সাজিয়ে দিচ্ছে।\n\n২. স্বচ্ছ ডিসক্লেইমার\nGlobal Pay বাংলাদেশ ব্যাংক বা কোনো মোবাইল ফিন্যান্সিয়াল সার্ভিস (bKash, Nagad, Rocket, Upay)-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত, নিয়ন্ত্রিত বা অফিসিয়াল সহযোগী প্রতিষ্ঠান নয়। সকল লেনদেন, বোনাস ও প্যাক সেবা আমাদের নিজস্ব যাচাই প্রক্রিয়ার মাধ্যমে সম্পন্ন হয়।\n\n৩. যোগ্যতা ও বোনাস শর্তাবলি\n- প্রতিটি অফার ও বোনাসের জন্য নির্ধারিত ন্যূনতম পরিমাণ, সফল পেমেন্ট ও সঠিক ট্রানজ্যাকশন আইডি (TrxID) যাচাই বাধ্যতামূলক।\n- প্রতিটি অফার একটি অ্যাকাউন্ট বা একটি যোগ্য লেনদেনে একবারই প্রযোজ্য।\n- সফল পেমেন্ট ও সঠিক TrxID যাচাইয়ের পর ব্যালেন্স, বোনাস বা প্যাক স্বয়ংক্রিয়ভাবে অথবা যাচাই প্রক্রিয়া শেষে যুক্ত হবে। চূড়ান্ত নিশ্চিতকরণ সফল লেনদেন যাচাইয়ের ওপর নির্ভরশীল।\n\n৪. পেমেন্ট, যাচাই ও সহায়তা নীতি\n- ভুল নম্বর, ডুপ্লিকেট বা ভুয়া TrxID কিংবা শর্ত ভঙ্গের ক্ষেত্রে অর্ডার বাতিল হতে পারে।\n- যেকোনো অভিযোগ, প্রশ্ন বা সহায়তার জন্য ইন-অ্যাপ সাপোর্ট সেকশনে যোগাযোগ করুন।\n\n৫. পরিবর্তন ও সীমা\nবিটা মোডে ফিচার, বোনাস হার, প্যাকের মূল্য বা শর্তাবলি পূর্বনোটিশ ছাড়াই আপডেট বা স্থগিত হতে পারে। প্রযোজ্য সীমা ও নিয়ম মেনে ব্যবহার বাধ্যতামূলক।";
export const DEFAULT_TERMS_EN = "1. Overview & Beta Mode\nGlobal Pay is an independent digital wallet platform currently operating in Beta mode to conveniently organize multiple mobile banking payment channels (bKash, Nagad, Rocket, Upay) in one place.\n\n2. Independent Disclaimer\nGlobal Pay is NOT operated under, licensed by, regulated by, or officially affiliated with Bangladesh Bank or any mobile financial service (bKash, Nagad, Rocket, Upay). All transactions, bonuses, and pack services are processed through our standard verification flow.\n\n3. Eligibility & Bonus Rules\n- Each offer or bonus requires meeting the stated minimum amount, completing a successful payment, and passing Transaction ID (TrxID) verification.\n- Each offer applies once per eligible account or qualifying transaction.\n- Once payment and valid TrxID verification are completed, the balance, bonus, or pack is applied automatically or when the verification process finishes. Final confirmation depends on successful transaction verification.\n\n4. Payment, Verification & Support Policy\n- Orders with an incorrect recipient number, duplicate or invalid TrxID, or policy violations may be rejected.\n- For disputes or assistance, please contact the in-app Support section.\n\n5. Modifications & Limits\nDuring Beta mode, features, bonus rates, pack pricing, and terms may be updated or suspended without prior notice. Usage is subject to applicable limits and rules.";

export const ACTION_TYPES = new Set(['none', 'deposit', 'recharge', 'offers', 'invite', 'send', 'withdraw', 'support', 'url']);
const ALLOWED_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const MAX_IMAGE_BYTES = 300 * 1024;

export const SEEDED_HOME_BANNERS = [
  {
    id: 'instant-bonus',
    title: 'লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাস! শুধু আপনি পাচ্ছেন',
    title_en: 'Up to ৳1 Lakh Instant Bonus! Exclusively for You',
    alt_text: 'লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাস! শুধু আপনি পাচ্ছেন',
    description: "আপনার Global Pay ওয়ালেটে অ্যাড মানি করুন এবং উপভোগ করুন লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাসের বিশেষ সুযোগ!\n\n- বিকাশ, নগদ, রকেট বা উপায়—যেকোনো মাধ্যমে পেমেন্ট করে সঠিক TrxID জমা দিন।\n- সফল পেমেন্ট ও TrxID যাচাইয়ের পর ব্যালেন্স ও প্রযোজ্য ইনস্ট্যান্ট বোনাস আপনার ওয়ালেটে যুক্ত হবে।\n- বোনাসের পরিমাণ অফারের শর্ত ও যোগ্য লেনদেনের ওপর নির্ভরশীল।",
    description_en: "Add money to your Global Pay wallet and enjoy a special instant bonus opportunity of up to ৳1 lakh!\n\n- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.\n- Once your payment and TrxID are verified, your balance and eligible instant bonus are added to your wallet.\n- The bonus amount depends on the offer rules and the qualifying transaction.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি Global Pay ওয়ালেটে সফল ও যাচাইকৃত অ্যাড মানির ওপর প্রযোজ্য।\n- ব্যানারে উল্লেখিত “লাখ টাকা পর্যন্ত” সর্বোচ্চ সীমা বোঝায়; প্রতিটি লেনদেনে প্রযোজ্য বোনাস অফারের শর্ত অনুযায়ী নির্ধারিত হয়।\n- একই TrxID দিয়ে একবারই অনুরোধ জমা দেওয়া যাবে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies to successful, verified Add Money transactions in your Global Pay wallet.\n- “Up to ৳1 lakh” on the banner is a maximum limit; the bonus for each transaction is set by the offer rules.\n- Each TrxID can be submitted only once.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "বিকাশ, নগদ, রকেট ও উপায়—সব পেমেন্ট মাধ্যম এখন এক Global Pay ওয়ালেটে! প্রতিবার অ্যাড মানিতে উপভোগ করুন আকর্ষণীয় বোনাস অফার।\n\n- আপনার পছন্দের মাধ্যম বেছে নিন এবং সহজ কয়েকটি ধাপে অ্যাড মানি করুন।\n- প্রতিটি সফল পেমেন্টের সঠিক TrxID জমা দিন।\n- যাচাই সম্পন্ন হলে ব্যালেন্স ও প্রযোজ্য বোনাস আপনার ওয়ালেটে যুক্ত হবে।",
    description_en: "bKash, Nagad, Rocket, and Upay—all payment channels, now in one Global Pay wallet! Enjoy attractive bonus offers every time you add money.\n\n- Choose your preferred channel and add money in a few easy steps.\n- Submit the correct TrxID for each successful payment.\n- Once verification is complete, your balance and eligible bonus are added to your wallet.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি বিকাশ, নগদ, রকেট বা উপায়ের মাধ্যমে করা সফল অ্যাড মানিতে প্রযোজ্য।\n- প্রতিটি লেনদেনের জন্য সঠিক ও অনন্য TrxID প্রয়োজন।\n- বোনাসের পরিমাণ ও প্রযোজ্যতা চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies to successful Add Money transactions made via bKash, Nagad, Rocket, or Upay.\n- A correct, unique TrxID is required for every transaction.\n- The bonus amount and eligibility follow the rules of the running offer.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "গ্রামীণফোন, রবি, এয়ারটেল, বাংলালিংক ও টেলিটকের সাশ্রয়ী আনলিমিটেড ও মেগা ইন্টারনেট প্যাক এখন সরাসরি আপনার ওয়ালেটে!\n\n- আপনার অপারেটর বেছে নিন এবং মোবাইল নম্বর যাচাই করে পছন্দের প্যাক নির্বাচন করুন।\n- ওয়ালেট ব্যালেন্স দিয়ে প্যাক কিনুন—সেরা অফার ও ডিসকাউন্টে।\n- পেমেন্ট ও অর্ডার যাচাই সম্পন্ন হলে প্যাকটি আপনার নম্বরে চালু হবে।",
    description_en: "Affordable unlimited and mega internet packs for Grameenphone, Robi, Airtel, Banglalink, and Teletalk—now directly in your wallet!\n\n- Choose your operator, check your mobile number, and pick your favourite pack.\n- Buy packs with your wallet balance at the best offers and discounts.\n- Once payment and order verification are complete, the pack is activated on your number.",
    terms: "এই অফারের নিয়মাবলি\n- প্যাকের ধরন, মেয়াদ, ডেটা পরিমাণ ও মূল্য প্রতিটি প্যাকের বিবরণে দেখানো হয়।\n- অর্ডারের আগে অপারেটর ও মোবাইল নম্বর সঠিক কি না যাচাই করে নিন; ভুল নম্বরে পাঠানো প্যাক ফেরতযোগ্য নাও হতে পারে।\n- প্যাক চালু হওয়ার সময় সংশ্লিষ্ট অপারেটরের নেটওয়ার্ক ও যাচাই প্রক্রিয়ার ওপর নির্ভর করতে পারে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- Pack type, validity, data volume, and price are shown in each pack’s details.\n- Check that the operator and mobile number are correct before ordering; packs sent to a wrong number may not be refundable.\n- Activation time may depend on the operator’s network and the verification process.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "সহজে সাইন আপ করুন এবং প্রথম ডিপোজিটে পান দ্বিগুণ বোনাসের স্বাগতম অফার!\n\n- নতুন অ্যাকাউন্ট খুলে বিকাশ, নগদ, রকেট বা উপায়ে প্রথম ডিপোজিট করুন।\n- পেমেন্টের সঠিক TrxID জমা দিন।\n- সফল পেমেন্ট ও TrxID যাচাইয়ের পর স্বাগতম দ্বিগুণ বোনাস আপনার ওয়ালেটে যুক্ত হবে।",
    description_en: "Sign up easily and get a welcome offer of double bonus on your first deposit!\n\n- Open a new account and make your first deposit via bKash, Nagad, Rocket, or Upay.\n- Submit the correct TrxID of your payment.\n- Once your payment and TrxID are verified, the welcome double bonus is added to your wallet.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি শুধু নতুন অ্যাকাউন্টের প্রথম সফল ডিপোজিটে প্রযোজ্য।\n- প্রতিটি নতুন অ্যাকাউন্ট একবারই এই স্বাগতম বোনাস পাবে।\n- বোনাসের পরিমাণ ও প্রযোজ্য ন্যূনতম ডিপোজিট চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies only to the first successful deposit of a new account.\n- Each new account receives this welcome bonus only once.\n- The bonus amount and any minimum deposit follow the rules of the running offer.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "প্রথমবার ৳১,০০০ ডিপোজিট করুন এবং পান ৫০% থেকে ১০০% পর্যন্ত ইনস্ট্যান্ট বোনাস প্লাস!\n\n- প্রথম ডিপোজিটে ন্যূনতম ৳১,০০০ অ্যাড মানি করুন।\n- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে সঠিক TrxID জমা দিন।\n- সফল পেমেন্ট ও TrxID যাচাইয়ের পর প্রযোজ্য ইনস্ট্যান্ট বোনাস আপনার ওয়ালেটে যুক্ত হবে।",
    description_en: "Make your first ৳1,000 deposit and get 50% to 100% Instant Bonus Plus!\n\n- Add at least ৳1,000 on your first deposit.\n- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.\n- Once your payment and TrxID are verified, the eligible instant bonus is added to your wallet.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি প্রথমবার ন্যূনতম ৳১,০০০ ডিপোজিটে প্রযোজ্য।\n- ব্যানার অনুযায়ী বোনাস ৫০% থেকে ১০০% পর্যন্ত; প্রযোজ্য হার অফারের শর্ত অনুযায়ী নির্ধারিত হয়।\n- ৳১,০০০-এর কম ডিপোজিটে এই অফার প্রযোজ্য নয়।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies to a first deposit of at least ৳1,000.\n- As shown on the banner, the bonus ranges from 50% to 100%; the applicable rate is set by the offer rules.\n- Deposits below ৳1,000 do not qualify for this offer.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "বন্ধু ও পরিবারকে ইনভাইট করুন—তারা আপনার লিংকে অ্যাকাউন্ট খুললেই থাকছে ১০% অফার!\n\n- আপনার ব্যক্তিগত ইনভাইট লিংক বা রেফারেল কোড শেয়ার করুন।\n- আমন্ত্রিত ব্যক্তি আপনার লিংক দিয়ে নতুন অ্যাকাউন্ট খুলবেন।\n- শর্ত পূরণ ও যাচাই সম্পন্ন হলে প্রযোজ্য ১০% বোনাস যুক্ত হবে।",
    description_en: "Invite friends and family—when they open an account with your link, enjoy a 10% offer!\n\n- Share your personal invite link or referral code.\n- The invited person opens a new account through your link.\n- Once the conditions are met and verification is complete, the eligible 10% bonus is added.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি আপনার ইনভাইট লিংক দিয়ে খোলা নতুন ও বৈধ অ্যাকাউন্টের ক্ষেত্রে প্রযোজ্য।\n- নিজের অ্যাকাউন্ট বা ভুয়া/ডুপ্লিকেট অ্যাকাউন্টের জন্য রেফারেল বোনাস প্রযোজ্য নয়।\n- ১০% বোনাসের হিসাব ও প্রযোজ্য শর্ত চলমান রেফারেল অফারের নিয়ম অনুযায়ী নির্ধারিত হবে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies to new, valid accounts opened through your invite link.\n- Referral bonus does not apply to your own account or to fake or duplicate accounts.\n- How the 10% bonus is calculated and its conditions follow the rules of the running referral offer.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "সহজ প্রক্রিয়ায় সরাসরি আপনার মূল ওয়ালেটে ব্যালেন্স যুক্ত করুন—প্রতিদিন ২৪ ঘণ্টা, যতবার প্রয়োজন!\n\n- বিকাশ, নগদ, রকেট বা উপায় থেকে দিন-রাত যেকোনো সময় অ্যাড মানির অনুরোধ জমা দিন।\n- পেমেন্টের সঠিক TrxID দিন।\n- সফল পেমেন্ট ও TrxID যাচাই শেষে ব্যালেন্স সরাসরি আপনার মূল ওয়ালেটে যুক্ত হবে।",
    description_en: "Add balance directly to your main wallet with an easy process—24 hours a day, as often as you need!\n\n- Submit Add Money requests from bKash, Nagad, Rocket, or Upay at any time, day or night.\n- Provide the correct TrxID of your payment.\n- Once your payment and TrxID are verified, the balance is added directly to your main wallet.",
    terms: "এই অফারের নিয়মাবলি\n- অ্যাড মানির অনুরোধ প্রতিদিন ২৪ ঘণ্টা জমা দেওয়া যায়।\n- ব্যালেন্স যুক্ত হয় সফল পেমেন্ট ও সঠিক TrxID যাচাইয়ের পর।\n- শুধু অ্যাপে দেখানো অফিসিয়াল পেমেন্ট নম্বরে টাকা পাঠান এবং *শর্ত প্রযোজ্য।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- Add Money requests can be submitted 24 hours a day.\n- Balance is added after a successful payment and correct TrxID are verified.\n- Send money only to the official payment numbers shown in the app. *Conditions apply.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "মিস করবেন না! ৳১,০০০ অ্যাড মানি করলেই থাকছে অবিশ্বাস্য ধামাকা অফার!\n\n- বিকাশ, নগদ, রকেট বা উপায়ে ৳১,০০০ অ্যাড মানি করুন।\n- পেমেন্টের আসল ও সঠিক TrxID জমা দিন।\n- সফল পেমেন্ট ও TrxID যাচাই সম্পন্ন হলে ব্যালেন্স ও প্রযোজ্য ধামাকা অফার সুবিধা যুক্ত হবে।",
    description_en: "Don’t miss out! Add ৳1,000 and enjoy an incredible Dhamaka offer!\n\n- Add ৳1,000 via bKash, Nagad, Rocket, or Upay.\n- Submit the real, correct TrxID of your payment.\n- Once your payment and TrxID are verified, your balance and the eligible Dhamaka offer benefit are added.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি ৳১,০০০ অ্যাড মানির সফল ও যাচাইকৃত লেনদেনে প্রযোজ্য।\n- ধামাকা অফারের সুবিধা চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।\n- একই TrxID দিয়ে একবারই অনুরোধ জমা দেওয়া যাবে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies to successful, verified ৳1,000 Add Money transactions.\n- The Dhamaka offer benefit follows the rules of the running offer.\n- Each TrxID can be submitted only once.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
    description: "উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফারে অংশ নিন এবং উপভোগ করুন বিশেষ বোনাস সুবিধা!\n\n- ফ্ল্যাশ অফার চলাকালীন সময়ে অ্যাড মানি করুন।\n- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে সঠিক TrxID জমা দিন।\n- সফল পেমেন্ট ও TrxID যাচাইয়ের পর প্রযোজ্য বোনাস আপনার ওয়ালেটে যুক্ত হবে।",
    description_en: "Join the Weekly Add Money Golden Flash Offer and enjoy special bonus benefits!\n\n- Add money while the flash offer is running.\n- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.\n- Once your payment and TrxID are verified, the eligible bonus is added to your wallet.",
    terms: "এই অফারের নিয়মাবলি\n- অফারটি শুধু সাপ্তাহিক ফ্ল্যাশ অফারের নির্ধারিত সময়ের মধ্যে করা অ্যাড মানিতে প্রযোজ্য।\n- ফ্ল্যাশ অফারের সময়সীমা ও বোনাসের পরিমাণ অ্যাপে ঘোষিত অফার অনুযায়ী নির্ধারিত হবে।\n- সীমিত সময়ের অফার যেকোনো সময় শেষ বা পরিবর্তন হতে পারে।\n- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।",
    terms_en: "Offer Rules\n- This offer applies only to Add Money transactions made within the scheduled weekly flash offer window.\n- The flash offer timing and bonus amount follow the offer announced in the app.\n- Limited-time offers may end or change at any time.\n- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.",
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
  ]);
  await ensureEnglishColumns(db);
  await db.batch([
    ...SEEDED_HOME_BANNERS.map((r) =>
      db.prepare(`INSERT OR IGNORE INTO gp_home_banners
        (id, title, alt_text, description, terms, cta_label, image_url, image_data, image_mime, action_type, action_url, sort_order, enabled, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'image/webp', ?, '', ?, 1, 1766530000000)`)
        .bind(r.id, r.title, r.alt_text, r.description, r.terms, r.cta_label, r.image_url, r.action_type, r.sort_order)
    ),
  ]);
}

const EN_COLUMNS = ['title_en', 'description_en', 'terms_en', 'cta_label_en'];

// Adds the optional English copy columns when an older database does not have them yet.
export async function ensureEnglishColumns(db) {
  const info = await db.prepare('PRAGMA table_info(gp_home_banners)').all();
  const have = new Set((info.results || []).map((c) => c.name));
  for (const col of EN_COLUMNS) {
    if (have.has(col)) continue;
    try {
      await db.prepare(`ALTER TABLE gp_home_banners ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run();
    } catch (e) {
      if (!/duplicate column/i.test(String(e?.message || e))) throw e;
    }
  }
  // Fill English copy for the built-in banners only while their English fields are still empty.
  const stmts = [];
  for (const r of SEEDED_HOME_BANNERS) {
    for (const col of EN_COLUMNS) {
      if (typeof r[col] === 'string' && r[col]) {
        stmts.push(db.prepare(`UPDATE gp_home_banners SET ${col}=? WHERE id=? AND ${col}=''`).bind(r[col], r.id));
      }
    }
  }
  if (stmts.length) await db.batch(stmts);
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
    title_en: row.title_en || seed?.title_en || row.title || '',
    alt_text: row.alt_text || row.title || '',
    description: row.description || '',
    description_en: row.description_en || seed?.description_en || row.description || '',
    terms: row.terms || DEFAULT_TERMS_BN,
    terms_en: row.terms_en || seed?.terms_en || DEFAULT_TERMS_EN,
    cta_label: row.cta_label || '',
    cta_label_en: row.cta_label_en || seed?.cta_label_en || row.cta_label || '',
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
    .prepare('SELECT id, title, alt_text, description, terms, cta_label, title_en, description_en, terms_en, cta_label_en, image_url, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners WHERE enabled=1 ORDER BY sort_order ASC, updated_at DESC')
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
      'SELECT id, title, alt_text, description, terms, cta_label, title_en, description_en, terms_en, cta_label_en, image_url, image_mime, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners ORDER BY sort_order ASC, updated_at DESC'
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
    const hasEn = (k) => typeof b[k] === 'string';
    const enIn = {
      title_en: hasEn('title_en') ? b.title_en.trim().slice(0, 180) : null,
      description_en: hasEn('description_en') ? b.description_en.trim().slice(0, 1600) : null,
      terms_en: hasEn('terms_en') ? b.terms_en.trim().slice(0, 3000) : null,
      cta_label_en: hasEn('cta_label_en') ? b.cta_label_en.trim().slice(0, 80) : null,
    };
    const actionType = ACTION_TYPES.has(b.action_type) ? b.action_type : 'none';
    const actionUrl = actionType === 'url' ? validateSafeUrl(b.action_url, false) : '';
    if (actionType === 'url' && !actionUrl) return reply(400, { code: 'invalid_action_url' });
    const sortOrder = Number.isInteger(Number(b.sort_order)) ? Math.max(-1000, Math.min(10000, Number(b.sort_order))) : 0;
    const enabled = b.enabled === false || b.enabled === 0 ? 0 : 1;

    const existing = await sql('SELECT id, image_url, image_data, image_mime, title_en, description_en, terms_en, cta_label_en FROM gp_home_banners WHERE id=?', id).first();
    const seedEn = SEED_BY_ID.get(id);
    // Omitted English fields keep the stored value (or the built-in English copy for a new seeded id).
    const pickEn = (k) => (enIn[k] !== null ? enIn[k] : (existing ? (existing[k] || '') : (seedEn?.[k] || '')));
    const titleEn = pickEn('title_en');
    const descriptionEn = pickEn('description_en');
    const termsEn = pickEn('terms_en');
    const ctaLabelEn = pickEn('cta_label_en');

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
      `INSERT INTO gp_home_banners(id, title, alt_text, description, terms, cta_label, title_en, description_en, terms_en, cta_label_en, image_url, image_data, image_mime, action_type, action_url, sort_order, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title,
         alt_text=excluded.alt_text,
         description=excluded.description,
         terms=excluded.terms,
         cta_label=excluded.cta_label,
         title_en=excluded.title_en,
         description_en=excluded.description_en,
         terms_en=excluded.terms_en,
         cta_label_en=excluded.cta_label_en,
         image_url=excluded.image_url,
         image_data=excluded.image_data,
         image_mime=excluded.image_mime,
         action_type=excluded.action_type,
         action_url=excluded.action_url,
         sort_order=excluded.sort_order,
         enabled=excluded.enabled,
         updated_at=excluded.updated_at`,
      id, title, altText, description, terms, ctaLabel, titleEn, descriptionEn, termsEn, ctaLabelEn, imageUrl, imageData, imageMime, actionType, actionUrl, sortOrder, enabled, now
    ).run();

    const saved = await sql(
      'SELECT id, title, alt_text, description, terms, cta_label, title_en, description_en, terms_en, cta_label_en, image_url, action_type, action_url, sort_order, enabled, updated_at FROM gp_home_banners WHERE id=?',
      id
    ).first();
    return reply(200, { ok: true, banner: formatPublicBanner(saved) });
  }

  return reply(400);
}
