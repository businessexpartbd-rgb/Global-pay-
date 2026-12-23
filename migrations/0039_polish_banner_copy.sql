-- Polish homepage banner copy (bn + en) and global wallet Terms; add editable English banner columns.
-- Text-only updates: image_url, image_data, enabled, sort_order and all gp_wallet_terms custom_* fields are left untouched.
-- statement
ALTER TABLE gp_home_banners ADD COLUMN title_en TEXT NOT NULL DEFAULT '';
-- statement
ALTER TABLE gp_home_banners ADD COLUMN description_en TEXT NOT NULL DEFAULT '';
-- statement
ALTER TABLE gp_home_banners ADD COLUMN terms_en TEXT NOT NULL DEFAULT '';
-- statement
ALTER TABLE gp_home_banners ADD COLUMN cta_label_en TEXT NOT NULL DEFAULT '';
-- statement
UPDATE gp_home_banners SET title='লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাস! শুধু আপনি পাচ্ছেন', description='আপনার Global Pay ওয়ালেটে অ্যাড মানি করুন এবং উপভোগ করুন লাখ টাকা পর্যন্ত ইনস্ট্যান্ট বোনাসের বিশেষ সুযোগ!

- বিকাশ, নগদ, রকেট বা উপায়—যেকোনো মাধ্যমে পেমেন্ট করে সঠিক TrxID জমা দিন।
- সফল পেমেন্ট ও TrxID যাচাইয়ের পর ব্যালেন্স ও প্রযোজ্য ইনস্ট্যান্ট বোনাস আপনার ওয়ালেটে যুক্ত হবে।
- বোনাসের পরিমাণ অফারের শর্ত ও যোগ্য লেনদেনের ওপর নির্ভরশীল।', terms='এই অফারের নিয়মাবলি
- অফারটি Global Pay ওয়ালেটে সফল ও যাচাইকৃত অ্যাড মানির ওপর প্রযোজ্য।
- ব্যানারে উল্লেখিত “লাখ টাকা পর্যন্ত” সর্বোচ্চ সীমা বোঝায়; প্রতিটি লেনদেনে প্রযোজ্য বোনাস অফারের শর্ত অনুযায়ী নির্ধারিত হয়।
- একই TrxID দিয়ে একবারই অনুরোধ জমা দেওয়া যাবে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='Up to ৳1 Lakh Instant Bonus! Exclusively for You', description_en='Add money to your Global Pay wallet and enjoy a special instant bonus opportunity of up to ৳1 lakh!

- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.
- Once your payment and TrxID are verified, your balance and eligible instant bonus are added to your wallet.
- The bonus amount depends on the offer rules and the qualifying transaction.', terms_en='Offer Rules
- This offer applies to successful, verified Add Money transactions in your Global Pay wallet.
- “Up to ৳1 lakh” on the banner is a maximum limit; the bonus for each transaction is set by the offer rules.
- Each TrxID can be submitted only once.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='instant-bonus';
-- statement
UPDATE gp_home_banners SET title='বিকাশ, নগদ, রকেট, উপায় সব ওয়ালেট এখন এক জায়গায়! প্রতিবার অ্যাড মানিতে নিশ্চিত অফার!', description='বিকাশ, নগদ, রকেট ও উপায়—সব পেমেন্ট মাধ্যম এখন এক Global Pay ওয়ালেটে! প্রতিবার অ্যাড মানিতে উপভোগ করুন আকর্ষণীয় বোনাস অফার।

- আপনার পছন্দের মাধ্যম বেছে নিন এবং সহজ কয়েকটি ধাপে অ্যাড মানি করুন।
- প্রতিটি সফল পেমেন্টের সঠিক TrxID জমা দিন।
- যাচাই সম্পন্ন হলে ব্যালেন্স ও প্রযোজ্য বোনাস আপনার ওয়ালেটে যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি বিকাশ, নগদ, রকেট বা উপায়ের মাধ্যমে করা সফল অ্যাড মানিতে প্রযোজ্য।
- প্রতিটি লেনদেনের জন্য সঠিক ও অনন্য TrxID প্রয়োজন।
- বোনাসের পরিমাণ ও প্রযোজ্যতা চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='bKash, Nagad, Rocket & Upay in One Wallet! Offer on Every Add Money!', description_en='bKash, Nagad, Rocket, and Upay—all payment channels, now in one Global Pay wallet! Enjoy attractive bonus offers every time you add money.

- Choose your preferred channel and add money in a few easy steps.
- Submit the correct TrxID for each successful payment.
- Once verification is complete, your balance and eligible bonus are added to your wallet.', terms_en='Offer Rules
- This offer applies to successful Add Money transactions made via bKash, Nagad, Rocket, or Upay.
- A correct, unique TrxID is required for every transaction.
- The bonus amount and eligibility follow the rules of the running offer.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='all-wallets-bonus';
-- statement
UPDATE gp_home_banners SET title='আনলিমিটেড ইন্টারনেট প্যাক এবং আরও অফার স্বল্প মূল্যে!', description='গ্রামীণফোন, রবি, এয়ারটেল, বাংলালিংক ও টেলিটকের সাশ্রয়ী আনলিমিটেড ও মেগা ইন্টারনেট প্যাক এখন সরাসরি আপনার ওয়ালেটে!

- আপনার অপারেটর বেছে নিন এবং মোবাইল নম্বর যাচাই করে পছন্দের প্যাক নির্বাচন করুন।
- ওয়ালেট ব্যালেন্স দিয়ে প্যাক কিনুন—সেরা অফার ও ডিসকাউন্টে।
- পেমেন্ট ও অর্ডার যাচাই সম্পন্ন হলে প্যাকটি আপনার নম্বরে চালু হবে।', terms='এই অফারের নিয়মাবলি
- প্যাকের ধরন, মেয়াদ, ডেটা পরিমাণ ও মূল্য প্রতিটি প্যাকের বিবরণে দেখানো হয়।
- অর্ডারের আগে অপারেটর ও মোবাইল নম্বর সঠিক কি না যাচাই করে নিন; ভুল নম্বরে পাঠানো প্যাক ফেরতযোগ্য নাও হতে পারে।
- প্যাক চালু হওয়ার সময় সংশ্লিষ্ট অপারেটরের নেটওয়ার্ক ও যাচাই প্রক্রিয়ার ওপর নির্ভর করতে পারে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='ইন্টারনেট প্যাক দেখুন →', title_en='Unlimited Internet Packs & More Offers at Low Prices!', description_en='Affordable unlimited and mega internet packs for Grameenphone, Robi, Airtel, Banglalink, and Teletalk—now directly in your wallet!

- Choose your operator, check your mobile number, and pick your favourite pack.
- Buy packs with your wallet balance at the best offers and discounts.
- Once payment and order verification are complete, the pack is activated on your number.', terms_en='Offer Rules
- Pack type, validity, data volume, and price are shown in each pack’s details.
- Check that the operator and mobile number are correct before ordering; packs sent to a wrong number may not be refundable.
- Activation time may depend on the operator’s network and the verification process.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='View Internet Packs →' WHERE id='unlimited-internet';
-- statement
UPDATE gp_home_banners SET title='সহজে সাইন আপ · সব মোবাইল ব্যাংকিং এখন এক ওয়ালেটে! প্রথম ডিপোজিটে দ্বিগুণ বোনাস!', description='সহজে সাইন আপ করুন এবং প্রথম ডিপোজিটে পান দ্বিগুণ বোনাসের স্বাগতম অফার!

- নতুন অ্যাকাউন্ট খুলে বিকাশ, নগদ, রকেট বা উপায়ে প্রথম ডিপোজিট করুন।
- পেমেন্টের সঠিক TrxID জমা দিন।
- সফল পেমেন্ট ও TrxID যাচাইয়ের পর স্বাগতম দ্বিগুণ বোনাস আপনার ওয়ালেটে যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি শুধু নতুন অ্যাকাউন্টের প্রথম সফল ডিপোজিটে প্রযোজ্য।
- প্রতিটি নতুন অ্যাকাউন্ট একবারই এই স্বাগতম বোনাস পাবে।
- বোনাসের পরিমাণ ও প্রযোজ্য ন্যূনতম ডিপোজিট চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='Easy Sign-Up · All Mobile Banking in One Wallet! Double Bonus on First Deposit!', description_en='Sign up easily and get a welcome offer of double bonus on your first deposit!

- Open a new account and make your first deposit via bKash, Nagad, Rocket, or Upay.
- Submit the correct TrxID of your payment.
- Once your payment and TrxID are verified, the welcome double bonus is added to your wallet.', terms_en='Offer Rules
- This offer applies only to the first successful deposit of a new account.
- Each new account receives this welcome bonus only once.
- The bonus amount and any minimum deposit follow the rules of the running offer.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='first-deposit-double';
-- statement
UPDATE gp_home_banners SET title='প্রথম ১০০০ টাকা ডিপোজিটে ৫০% থেকে ১০০% ইনস্ট্যান্ট বোনাস প্লাস!', description='প্রথমবার ৳১,০০০ ডিপোজিট করুন এবং পান ৫০% থেকে ১০০% পর্যন্ত ইনস্ট্যান্ট বোনাস প্লাস!

- প্রথম ডিপোজিটে ন্যূনতম ৳১,০০০ অ্যাড মানি করুন।
- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে সঠিক TrxID জমা দিন।
- সফল পেমেন্ট ও TrxID যাচাইয়ের পর প্রযোজ্য ইনস্ট্যান্ট বোনাস আপনার ওয়ালেটে যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি প্রথমবার ন্যূনতম ৳১,০০০ ডিপোজিটে প্রযোজ্য।
- ব্যানার অনুযায়ী বোনাস ৫০% থেকে ১০০% পর্যন্ত; প্রযোজ্য হার অফারের শর্ত অনুযায়ী নির্ধারিত হয়।
- ৳১,০০০-এর কম ডিপোজিটে এই অফার প্রযোজ্য নয়।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='50% to 100% Instant Bonus Plus on Your First ৳1,000 Deposit!', description_en='Make your first ৳1,000 deposit and get 50% to 100% Instant Bonus Plus!

- Add at least ৳1,000 on your first deposit.
- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.
- Once your payment and TrxID are verified, the eligible instant bonus is added to your wallet.', terms_en='Offer Rules
- This offer applies to a first deposit of at least ৳1,000.
- As shown on the banner, the bonus ranges from 50% to 100%; the applicable rate is set by the offer rules.
- Deposits below ৳1,000 do not qualify for this offer.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='deposit-1000-bonus';
-- statement
UPDATE gp_home_banners SET title='ইনভাইটে অ্যাকাউন্ট খুললেই ১০% ইনস্ট্যান্ট বোনাস!', description='বন্ধু ও পরিবারকে ইনভাইট করুন—তারা আপনার লিংকে অ্যাকাউন্ট খুললেই থাকছে ১০% অফার!

- আপনার ব্যক্তিগত ইনভাইট লিংক বা রেফারেল কোড শেয়ার করুন।
- আমন্ত্রিত ব্যক্তি আপনার লিংক দিয়ে নতুন অ্যাকাউন্ট খুলবেন।
- শর্ত পূরণ ও যাচাই সম্পন্ন হলে প্রযোজ্য ১০% বোনাস যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি আপনার ইনভাইট লিংক দিয়ে খোলা নতুন ও বৈধ অ্যাকাউন্টের ক্ষেত্রে প্রযোজ্য।
- নিজের অ্যাকাউন্ট বা ভুয়া/ডুপ্লিকেট অ্যাকাউন্টের জন্য রেফারেল বোনাস প্রযোজ্য নয়।
- ১০% বোনাসের হিসাব ও প্রযোজ্য শর্ত চলমান রেফারেল অফারের নিয়ম অনুযায়ী নির্ধারিত হবে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='ইনভাইট করুন →', title_en='10% Instant Bonus on Invited Account Sign-Up!', description_en='Invite friends and family—when they open an account with your link, enjoy a 10% offer!

- Share your personal invite link or referral code.
- The invited person opens a new account through your link.
- Once the conditions are met and verification is complete, the eligible 10% bonus is added.', terms_en='Offer Rules
- This offer applies to new, valid accounts opened through your invite link.
- Referral bonus does not apply to your own account or to fake or duplicate accounts.
- How the 10% bonus is calculated and its conditions follow the rules of the running referral offer.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Invite Now →' WHERE id='invite-10-bonus';
-- statement
UPDATE gp_home_banners SET title='সহজ প্রক্রিয়ায় সরাসরি ব্যালেন্স যুক্ত মূল ওয়ালেটে · প্রতিদিন ২৪ ঘণ্টা · আনলিমিটেড', description='সহজ প্রক্রিয়ায় সরাসরি আপনার মূল ওয়ালেটে ব্যালেন্স যুক্ত করুন—প্রতিদিন ২৪ ঘণ্টা, যতবার প্রয়োজন!

- বিকাশ, নগদ, রকেট বা উপায় থেকে দিন-রাত যেকোনো সময় অ্যাড মানির অনুরোধ জমা দিন।
- পেমেন্টের সঠিক TrxID দিন।
- সফল পেমেন্ট ও TrxID যাচাই শেষে ব্যালেন্স সরাসরি আপনার মূল ওয়ালেটে যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অ্যাড মানির অনুরোধ প্রতিদিন ২৪ ঘণ্টা জমা দেওয়া যায়।
- ব্যালেন্স যুক্ত হয় সফল পেমেন্ট ও সঠিক TrxID যাচাইয়ের পর।
- শুধু অ্যাপে দেখানো অফিসিয়াল পেমেন্ট নম্বরে টাকা পাঠান এবং *শর্ত প্রযোজ্য।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='Easy Direct Balance Credit to Main Wallet · 24/7 Unlimited', description_en='Add balance directly to your main wallet with an easy process—24 hours a day, as often as you need!

- Submit Add Money requests from bKash, Nagad, Rocket, or Upay at any time, day or night.
- Provide the correct TrxID of your payment.
- Once your payment and TrxID are verified, the balance is added directly to your main wallet.', terms_en='Offer Rules
- Add Money requests can be submitted 24 hours a day.
- Balance is added after a successful payment and correct TrxID are verified.
- Send money only to the official payment numbers shown in the app. *Conditions apply.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='easy-add-money-247';
-- statement
UPDATE gp_home_banners SET title='৳১,০০০ টাকা অ্যাড মানিতে অবিশ্বাস্য ধামাকা অফার!', description='মিস করবেন না! ৳১,০০০ অ্যাড মানি করলেই থাকছে অবিশ্বাস্য ধামাকা অফার!

- বিকাশ, নগদ, রকেট বা উপায়ে ৳১,০০০ অ্যাড মানি করুন।
- পেমেন্টের আসল ও সঠিক TrxID জমা দিন।
- সফল পেমেন্ট ও TrxID যাচাই সম্পন্ন হলে ব্যালেন্স ও প্রযোজ্য ধামাকা অফার সুবিধা যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি ৳১,০০০ অ্যাড মানির সফল ও যাচাইকৃত লেনদেনে প্রযোজ্য।
- ধামাকা অফারের সুবিধা চলমান অফারের শর্ত অনুযায়ী নির্ধারিত হবে।
- একই TrxID দিয়ে একবারই অনুরোধ জমা দেওয়া যাবে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='৳1,000 Add Money Dhamaka Offer!', description_en='Don’t miss out! Add ৳1,000 and enjoy an incredible Dhamaka offer!

- Add ৳1,000 via bKash, Nagad, Rocket, or Upay.
- Submit the real, correct TrxID of your payment.
- Once your payment and TrxID are verified, your balance and the eligible Dhamaka offer benefit are added.', terms_en='Offer Rules
- This offer applies to successful, verified ৳1,000 Add Money transactions.
- The Dhamaka offer benefit follows the rules of the running offer.
- Each TrxID can be submitted only once.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='add-money-1000-dhamaka';
-- statement
UPDATE gp_home_banners SET title='উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফার!', description='উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফারে অংশ নিন এবং উপভোগ করুন বিশেষ বোনাস সুবিধা!

- ফ্ল্যাশ অফার চলাকালীন সময়ে অ্যাড মানি করুন।
- বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করে সঠিক TrxID জমা দিন।
- সফল পেমেন্ট ও TrxID যাচাইয়ের পর প্রযোজ্য বোনাস আপনার ওয়ালেটে যুক্ত হবে।', terms='এই অফারের নিয়মাবলি
- অফারটি শুধু সাপ্তাহিক ফ্ল্যাশ অফারের নির্ধারিত সময়ের মধ্যে করা অ্যাড মানিতে প্রযোজ্য।
- ফ্ল্যাশ অফারের সময়সীমা ও বোনাসের পরিমাণ অ্যাপে ঘোষিত অফার অনুযায়ী নির্ধারিত হবে।
- সীমিত সময়ের অফার যেকোনো সময় শেষ বা পরিবর্তন হতে পারে।
- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', cta_label='অ্যাড মানি / ডিপোজিট করুন →', title_en='Weekly Add Money Golden Flash Offer!', description_en='Join the Weekly Add Money Golden Flash Offer and enjoy special bonus benefits!

- Add money while the flash offer is running.
- Pay with bKash, Nagad, Rocket, or Upay and submit the correct TrxID.
- Once your payment and TrxID are verified, the eligible bonus is added to your wallet.', terms_en='Offer Rules
- This offer applies only to Add Money transactions made within the scheduled weekly flash offer window.
- The flash offer timing and bonus amount follow the offer announced in the app.
- Limited-time offers may end or change at any time.
- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', cta_label_en='Add Money / Deposit →' WHERE id='weekly-golden-flash';
-- statement
UPDATE gp_wallet_terms SET body_bn='১. পরিচিতি ও বিটা মোড
Global Pay একটি স্বতন্ত্র ডিজিটাল ওয়ালেট প্ল্যাটফর্ম, যা বর্তমানে বিটা (Beta) মোডে একাধিক মোবাইল ব্যাংকিং পেমেন্ট মাধ্যম (বিকাশ, নগদ, রকেট, উপায়) ব্যবহারকারীদের সুবিধার্থে এক জায়গায় সাজিয়ে দিচ্ছে।

২. স্বচ্ছ ডিসক্লেইমার
Global Pay বাংলাদেশ ব্যাংক বা কোনো মোবাইল ফিন্যান্সিয়াল সার্ভিস (bKash, Nagad, Rocket, Upay)-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত, নিয়ন্ত্রিত বা অফিসিয়াল সহযোগী প্রতিষ্ঠান নয়। সকল লেনদেন, বোনাস ও প্যাক সেবা আমাদের নিজস্ব যাচাই প্রক্রিয়ার মাধ্যমে সম্পন্ন হয়।

৩. যোগ্যতা ও বোনাস শর্তাবলি
- প্রতিটি অফার ও বোনাসের জন্য নির্ধারিত ন্যূনতম পরিমাণ, সফল পেমেন্ট ও সঠিক ট্রানজ্যাকশন আইডি (TrxID) যাচাই বাধ্যতামূলক।
- প্রতিটি অফার একটি অ্যাকাউন্ট বা একটি যোগ্য লেনদেনে একবারই প্রযোজ্য।
- সফল পেমেন্ট ও সঠিক TrxID যাচাইয়ের পর ব্যালেন্স, বোনাস বা প্যাক স্বয়ংক্রিয়ভাবে অথবা যাচাই প্রক্রিয়া শেষে যুক্ত হবে। চূড়ান্ত নিশ্চিতকরণ সফল লেনদেন যাচাইয়ের ওপর নির্ভরশীল।

৪. পেমেন্ট, যাচাই ও সহায়তা নীতি
- ভুল নম্বর, ডুপ্লিকেট বা ভুয়া TrxID কিংবা শর্ত ভঙ্গের ক্ষেত্রে অর্ডার বাতিল হতে পারে।
- যেকোনো অভিযোগ, প্রশ্ন বা সহায়তার জন্য ইন-অ্যাপ সাপোর্ট সেকশনে যোগাযোগ করুন।

৫. পরিবর্তন ও সীমা
বিটা মোডে ফিচার, বোনাস হার, প্যাকের মূল্য বা শর্তাবলি পূর্বনোটিশ ছাড়াই আপডেট বা স্থগিত হতে পারে। প্রযোজ্য সীমা ও নিয়ম মেনে ব্যবহার বাধ্যতামূলক।', body_en='1. Overview & Beta Mode
Global Pay is an independent digital wallet platform currently operating in Beta mode to conveniently organize multiple mobile banking payment channels (bKash, Nagad, Rocket, Upay) in one place.

2. Independent Disclaimer
Global Pay is NOT operated under, licensed by, regulated by, or officially affiliated with Bangladesh Bank or any mobile financial service (bKash, Nagad, Rocket, Upay). All transactions, bonuses, and pack services are processed through our standard verification flow.

3. Eligibility & Bonus Rules
- Each offer or bonus requires meeting the stated minimum amount, completing a successful payment, and passing Transaction ID (TrxID) verification.
- Each offer applies once per eligible account or qualifying transaction.
- Once payment and valid TrxID verification are completed, the balance, bonus, or pack is applied automatically or when the verification process finishes. Final confirmation depends on successful transaction verification.

4. Payment, Verification & Support Policy
- Orders with an incorrect recipient number, duplicate or invalid TrxID, or policy violations may be rejected.
- For disputes or assistance, please contact the in-app Support section.

5. Modifications & Limits
During Beta mode, features, bonus rates, pack pricing, and terms may be updated or suspended without prior notice. Usage is subject to applicable limits and rules.' WHERE id=1;
