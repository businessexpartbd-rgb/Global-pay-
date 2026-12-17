// Edit content here. Empty app and store URLs mean the app has not launched.
export const appLinks = { web:'', google:'', apple:'', qr:'' };
const b = (bn:string,en:string) => ({bn,en});
export const site = {
  brand:'Global Pay', logo:'GP',
  title:b('Global Pay | ডিজিটাল ওয়ালেট ও আর্থিক সেবা','Global Pay | Digital wallet and financial services'),
  description:b('Global Pay-এর প্রস্তাবিত ডিজিটাল ওয়ালেট ও আর্থিক সেবার তথ্য এবং ব্যবহার নির্দেশনা।','Explore Global Pay’s proposed digital wallet and financial services.'),
  notice:b('পরিকল্পিত সেবার প্রিভিউ — বাস্তব টাকা গ্রহণ বা আর্থিক লেনদেন এখনো চালু হয়নি।','Service preview — real money collection and financial transactions are not available.'),
  nav:[['services','সেবাসমূহ','Services'],['how','ব্যবহারের নিয়ম','How it works'],['event','ইভেন্ট','Events'],['security','নিরাপত্তা','Security'],['faq','জিজ্ঞাসা','FAQ']],
  featured:[
    {target:'payments', icon:'wallet', title:b('পেমেন্টের মাধ্যম','Payment channels')},
    {target:'how', icon:'history', title:b('অ্যাপ ব্যবহারের ধাপ','Getting started')},
    {target:'security', icon:'shield', title:b('অ্যাকাউন্টের নিরাপত্তা','Account security')},
  ],
  slides:[
    {accent:b('বহুমুখী আর্থিক সেবা।','More financial possibilities.'), title:b('একটি ডিজিটাল ওয়ালেট,','One digital wallet.'), detail:b('ডিজিটাল লেনদেন, কমিশন, রেফারেল, সঞ্চয়, বীমা ও অনলাইন ঋণের প্রস্তাবিত সেবাগুলো সম্পর্কে জানুন।','Discover planned transfers, commissions, referrals, savings, insurance and digital loans.'), visual:'wallet'},
    {accent:b('সব হিসাব এক জায়গায়।','Everything in one place.'), title:b('আর্থিক হিসাব,','Your financial records.'), detail:b('লেনদেনের ইতিহাস ও যোগ্য কমিশনের পৃথক হিসাব—পরিকল্পিত অ্যাপের একক ড্যাশবোর্ডে।','A planned dashboard for transaction history and eligible commissions, with clear records.'),visual:'history'},
    {accent:b('ভবিষ্যতের পরিকল্পনা।','Plan for tomorrow.'),title:b('আর্থিক সম্ভাবনা,','Financial possibilities.'),detail:b('অনুমোদিত অংশীদারের মাধ্যমে সঞ্চয়, ঋণ ও বীমার প্রস্তাবিত সুবিধা সম্পর্কে জানুন।','Learn about proposed savings, loans and insurance through authorized institutions.'),visual:'shield'},
  ],
  services:[
    {id:'deposit',name:b('ডিপোজিট','Deposit'),detail:b('অনুমোদিত চ্যানেলে টাকা জমা করার পরিকল্পনা।','Planned funding through approved payment channels.'),terms:b('প্রস্তাবিত ন্যূনতম ৳৫০; পেমেন্ট প্রতিষ্ঠানের সীমা ও অনুমোদন সাপেক্ষে। এই ওয়েবসাইটে টাকা পাঠাবেন না।','Proposed minimum BDT 50, subject to provider limits and authorization. Do not send money to this website.')},
    {id:'withdraw',name:b('উত্তোলন','Withdrawal'),detail:b('যাচাইকৃত অ্যাকাউন্টে উত্তোলনের আবেদন।','Request withdrawals to a verified account.'),terms:b('উত্তোলন, চার্জ ও সীমা চূড়ান্ত হলে প্রকাশ করা হবে। বর্তমানে সক্রিয় নয়।','Withdrawal rules, fees and limits will be published before activation.')},
    {id:'percent',name:b('কমিশন','Commission'),detail:b('যোগ্য লেনদেনের কমিশনের হিসাব।','Track commission from eligible transactions.'),terms:b('কমিশন প্রকৃত আয় ও প্রকাশিত শর্তের ভিত্তিতে হবে। কোনো নিশ্চিত মুনাফা বা হার প্রতিশ্রুত নয়।','Commission depends on actual earnings and published eligibility. No fixed or guaranteed return.')},
    {id:'users',name:b('ইনভাইট ও রেফারেল','Invite & referral'),detail:b('যোগ্য রেফারেলের পুরস্কারের ধারণা।','A proposed eligible referral reward program.'),terms:b('পুরস্কারের হার, অর্থায়ন ও যোগ্যতা অনুমোদনের পরে প্রকাশ করা হবে। এখন সক্রিয় নয়।','Reward rates, funding and eligibility will be published after approval. Not active.')},
    {id:'wallet',name:b('ডিজিটাল ওয়ালেট','Digital wallet'),detail:b('ব্যালেন্স ও লেনদেনের পৃথক হিসাব।','Balances and transaction records in one place.'),terms:b('প্রিভিউতে কোনো আসল ব্যালেন্স নেই; লাইসেন্সপ্রাপ্ত ব্যবস্থার অনুমোদন প্রয়োজন।','The preview holds no real balance; authorized infrastructure is required.')},
    {id:'send',name:b('টাকা পাঠান','Send money'),detail:b('অনুমোদিত চ্যানেলে ট্রান্সফার।','Transfers through approved channels.'),terms:b('প্রাপকের তথ্য ও চার্জ যাচাইয়ের পর সেবা চালু হবে।','Recipient verification and fees will be confirmed before launch.')},
    {id:'savings',name:b('সঞ্চয়','Savings'),detail:b('অনুমোদিত প্রতিষ্ঠানভিত্তিক সঞ্চয়ের ধারণা।','Proposed savings through authorized institutions.'),terms:b('সঞ্চয় পণ্য, মেয়াদ ও ঝুঁকি সংশ্লিষ্ট প্রতিষ্ঠানের শর্তে নির্ধারিত হবে।','Products, terms and risk depend on the authorized institution.')},
    {id:'shield',name:b('বীমা','Insurance'),detail:b('বীমা সেবার প্রস্তাবিত তথ্য।','Explore proposed insurance services.'),terms:b('পলিসি, প্রিমিয়াম ও যোগ্যতা সংশ্লিষ্ট লাইসেন্সপ্রাপ্ত বীমাকারীর মাধ্যমে নির্ধারিত হবে।','Policies, premiums and eligibility depend on a licensed insurer.')},
    {id:'bank',name:b('অনলাইন ঋণ','Digital loan'),detail:b('প্রস্তাবিত ঋণ সেবার নির্দেশনা।','Guidance on proposed loan services.'),terms:b('ঋণের সিদ্ধান্ত, সুদ, ফি ও পরিশোধের শর্ত সংশ্লিষ্ট অনুমোদিত ঋণদাতা নির্ধারণ করবেন।','Approval, interest, fees and repayment terms are set by the authorized lender.')},
    {id:'bill',name:b('বিল পেমেন্ট','Bill payment'),detail:b('এক জায়গায় বিল পরিশোধের ধারণা।','Proposed bill payments in one place.'),terms:b('বিলার ও অনুমোদিত পেমেন্ট চ্যানেল সংযুক্ত হলে সেবা চালু হবে।','Available after approved biller and payment integration.')},
    {id:'mobile',name:b('মোবাইল রিচার্জ','Mobile recharge'),detail:b('মোবাইল রিচার্জের পরিকল্পিত সুবিধা।','Planned mobile recharge facilities.'),terms:b('অপারেটর সংযোগ ও চার্জের তথ্য চালুর পরে প্রকাশ করা হবে।','Operator integration and fees will be published at launch.')},
    {id:'history',name:b('লেনদেনের ইতিহাস','Transaction history'),detail:b('জমা, উত্তোলন ও কমিশনের রেকর্ড।','Records for funding, withdrawals and commission.'),terms:b('অ্যাপের যাচাইকৃত লেনদেনের ইতিহাস ও স্ট্যাটাস দেখানোর পরিকল্পনা।','The app is planned to display verified transaction records and statuses.')},
  ],
  methods: [
    {name:'bKash',bn:'বিকাশ',image:'/images/bkash.svg'},
    {name:'Nagad',bn:'নগদ',image:'/images/nagad.png'},
    {name:'Rocket',bn:'রকেট',image:'/images/rocket.svg'},
    {name:'Dutch-Bangla Bank',bn:'ডাচ্-বাংলা ব্যাংক',image:'/images/dbbl.svg'}
  ],
  steps:[{id:'mobile',t:b('অ্যাপ ইনস্টল','Install the app'),d:b('অফিসিয়াল অ্যাপ প্রকাশিত হলে ডাউনলোড করুন।','Download from the official store when published.')},{id:'users',t:b('অ্যাকাউন্ট তৈরি','Create an account'),d:b('অ্যাপে পরিচয় যাচাইয়ের নির্দেশনা অনুসরণ করুন।','Follow account and identity verification instructions.')},{id:'wallet',t:b('সেবা নির্বাচন','Choose a service'),d:b('সক্রিয় সেবা ও অনুমোদিত পেমেন্ট মাধ্যম যাচাই করুন।','Check available services and approved payment channels.')},{id:'history',t:b('হিসাব দেখুন','View records'),d:b('চার্জ, কমিশন ও লেনদেনের ইতিহাস দেখুন।','Review fees, eligible commissions and transaction history.')}],
  faq:[
    [b('Global Pay কী?','What is Global Pay?'),b('পরিকল্পিত ডিজিটাল ওয়ালেট ও আর্থিক সেবার তথ্যভিত্তিক প্রিভিউ।','An informational preview of a planned wallet and financial services platform.')],
    [b('সর্বনিম্ন কত টাকা ডিপোজিট?','What is the minimum deposit?'),b('প্রস্তাবিত ৳৫০, পেমেন্ট প্রতিষ্ঠানের অনুমোদিত সীমা সাপেক্ষে। প্রকৃত জমা এখন চালু নয়।','Proposed BDT 50, subject to approved provider limits. Real deposits are not available.')],
    [b('কমিশন কীভাবে পাওয়া যাবে?','How will commission work?'),b('প্রকৃত আয় ও যোগ্যতার প্রকাশিত শর্ত অনুযায়ী। কোনো নিশ্চিত মুনাফা নেই।','Based on actual earnings and published eligibility. No guaranteed returns.')],
    [b('রেফারেল কমিশন কত?','What is the referral rate?'),b('আয়ের উৎস, যোগ্যতা ও অনুমোদন নিশ্চিত হলে হার প্রকাশ করা হবে।','Rates will be published after funding, eligibility and authorization are confirmed.')],
    [b('সাপ্তাহিক ইভেন্ট চালু আছে?','Is the weekly event active?'),b('না। নিয়ম ও প্রযোজ্য অনুমোদন যাচাইয়ের আগে কোনো ডিপোজিটভিত্তিক ড্র বা পুরস্কার চালু হবে না।','No. Deposit-linked draws and rewards will remain inactive until rules and relevant authorization are verified.')],
    [b('ঋণ ও বীমা কীভাবে পাব?','How can I access loans and insurance?'),b('সংশ্লিষ্ট লাইসেন্সপ্রাপ্ত প্রতিষ্ঠানের চুক্তি ও যোগ্যতার শর্ত অনুযায়ী, সেবা চালু হলে।','Once available, subject to the relevant licensed provider’s agreement and eligibility.')],
    [b('সরকারি অনুমোদন ও পার্টনারশিপ আছে?','Is government approval or a partnership confirmed?'),b('প্রামাণিক অনুমোদন বা অংশীদারত্ব যাচাই করা হয়নি। যাচাই হলে তথ্য প্রকাশ করা হবে।','No documentary approval or partnership has been verified. Details will be published after verification.')],
    [b('অ্যাপ কোথায় পাব?','Where can I get the app?'),b('Google Play ও App Store লিংক এবং QR কোড প্রকাশিত হলে এখানে যুক্ত হবে।','Official Google Play and App Store links and the QR code will be added when available.')],
    [b('PIN বা OTP দিতে হবে?','Should I share a PIN or OTP?'),b('না। এই ওয়েবসাইটে টাকা, PIN, OTP বা ব্যক্তিগত পেমেন্ট তথ্য দেবেন না।','No. Do not submit money, PINs, OTPs or personal payment information here.')],
  ],
};
