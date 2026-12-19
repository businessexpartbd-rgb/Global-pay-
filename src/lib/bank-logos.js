// Real official bank logos bundled locally under /images/banks/ (served directly from globalpay-agency, zero external hotlinks).
export const BANK_COUNTRIES = [
 { code: 'BD', name: 'Bangladesh', bn: 'বাংলাদেশ', flag: '🇧🇩', currency: 'BDT', unitBn: 'টাকা', ibanRequired: false },
 { code: 'MY', name: 'Malaysia', bn: 'মালয়েশিয়া', flag: '🇲🇾', currency: 'MYR', unitBn: 'রিঙ্গিত', ibanRequired: false },
 { code: 'SA', name: 'Saudi Arabia', bn: 'সৌদি আরব', flag: '🇸🇦', currency: 'SAR', unitBn: 'সৌদি রিয়াল', ibanRequired: true },
 { code: 'AE', name: 'UAE / Dubai', bn: 'সংযুক্ত আরব আমিরাত', flag: '🇦🇪', currency: 'AED', unitBn: 'দিরহাম', ibanRequired: true },
 { code: 'OM', name: 'Oman', bn: 'ওমান', flag: '🇴🇲', currency: 'OMR', unitBn: 'ওমানি রিয়াল', ibanRequired: true },
 { code: 'QA', name: 'Qatar', bn: 'কাতার', flag: '🇶🇦', currency: 'QAR', unitBn: 'কাতারি রিয়াল', ibanRequired: true },
 { code: 'KW', name: 'Kuwait', bn: 'কুয়েত', flag: '🇰🇼', currency: 'KWD', unitBn: 'কুয়েতি দিনার', ibanRequired: true },
];

export const BANK_CURRENCIES = Object.fromEntries(BANK_COUNTRIES.map(c => [c.code, c.currency]));

export const BANK_LOGOS = [
 // Bangladesh Commercial & State Banks (25 verified real official logos)
 { key: 'islami-bank', name: 'Islami Bank Bangladesh (IBBL)', bn: 'ইসলামী ব্যাংক', cat: 'bd', abbr: 'IBBL', src: '/images/banks/islami-bank.svg', aliases: ['islami', 'ibbl', 'islamic bank', 'ইসলামী'] },
 { key: 'dbbl', name: 'Dutch-Bangla Bank (DBBL)', bn: 'ডাচ-বাংলা ব্যাংক', cat: 'bd', abbr: 'DBBL', src: '/images/banks/dbbl.svg', aliases: ['dutch', 'dbbl', 'dutch bangla', 'ডাচ', 'ডাচ-বাংলা'] },
 { key: 'brac-bank', name: 'BRAC Bank', bn: 'ব্র্যাক ব্যাংক', cat: 'bd', abbr: 'BRAC', src: '/images/banks/brac-bank.svg', aliases: ['brac', 'ব্র্যাক'] },
 { key: 'city-bank', name: 'The City Bank', bn: 'সিটি ব্যাংক', cat: 'bd', abbr: 'CITY', src: '/images/banks/city-bank.svg', aliases: ['city', 'citybank', 'সিটি'] },
 { key: 'sonali-bank', name: 'Sonali Bank', bn: 'সোনালী ব্যাংক', cat: 'bd', abbr: 'SBL', src: '/images/banks/sonali-bank.svg', aliases: ['sonali', 'সোনালী'] },
 { key: 'agrani-bank', name: 'Agrani Bank', bn: 'অগ্রণী ব্যাংক', cat: 'bd', abbr: 'ABL', src: '/images/banks/agrani-bank.svg', aliases: ['agrani', 'অগ্রণী'] },
 { key: 'rupali-bank', name: 'Rupali Bank', bn: 'রূপালী ব্যাংক', cat: 'bd', abbr: 'RBL', src: '/images/banks/rupali-bank.svg', aliases: ['rupali', 'রূপালী'] },
 { key: 'janata-bank', name: 'Janata Bank', bn: 'জনতা ব্যাংক', cat: 'bd', abbr: 'JBL', src: '/images/banks/janata-bank.svg', aliases: ['janata', 'জনতা'] },
 { key: 'pubali-bank', name: 'Pubali Bank', bn: 'পূবালী ব্যাংক', cat: 'bd', abbr: 'PBL', src: '/images/banks/pubali-bank.svg', aliases: ['pubali', 'পূবালী'] },
 { key: 'prime-bank', name: 'Prime Bank', bn: 'প্রাইম ব্যাংক', cat: 'bd', abbr: 'PRIME', src: '/images/banks/prime-bank.svg', aliases: ['prime', 'প্রাইম'] },
 { key: 'ebl', name: 'Eastern Bank (EBL)', bn: 'ইস্টার্ন ব্যাংক', cat: 'bd', abbr: 'EBL', src: '/images/banks/ebl.svg', aliases: ['eastern', 'ebl', 'ইস্টার্ন'] },
 { key: 'ucbl', name: 'United Commercial Bank (UCB)', bn: 'ইউসিবি ব্যাংক', cat: 'bd', abbr: 'UCB', src: '/images/banks/ucbl.png', aliases: ['ucb', 'ucbl', 'united commercial', 'ইউসিবি'] },
 { key: 'ab-bank', name: 'AB Bank', bn: 'এবি ব্যাংক', cat: 'bd', abbr: 'AB', src: '/images/banks/ab-bank.svg', aliases: ['ab bank', 'arab bangladesh', 'এবি'] },
 { key: 'bank-asia', name: 'Bank Asia', bn: 'ব্যাংক এশিয়া', cat: 'bd', abbr: 'ASIA', src: '/images/banks/bank-asia.svg', aliases: ['bank asia', 'asia', 'এশিয়া'] },
 { key: 'mtb', name: 'Mutual Trust Bank (MTB)', bn: 'মিউচুয়াল ট্রাস্ট ব্যাংক', cat: 'bd', abbr: 'MTB', src: '/images/banks/mtb.png', aliases: ['mutual trust', 'mtb', 'মিউচুয়াল'] },
 { key: 'jamuna-bank', name: 'Jamuna Bank', bn: 'যমুনা ব্যাংক', cat: 'bd', abbr: 'JMB', src: '/images/banks/jamuna-bank.svg', aliases: ['jamuna', 'যমুনা'] },
 { key: 'trust-bank', name: 'Trust Bank', bn: 'ট্রাস্ট ব্যাংক', cat: 'bd', abbr: 'TBL', src: '/images/banks/trust-bank.svg', aliases: ['trust bank', 'trust', 'ট্রাস্ট'] },
 { key: 'scb', name: 'Standard Chartered', bn: 'স্ট্যান্ডার্ড চার্টার্ড', cat: 'bd', abbr: 'SCB', src: '/images/banks/scb.svg', aliases: ['standard chartered', 'scb', 'স্ট্যান্ডার্ড'] },
 { key: 'hsbc', name: 'HSBC Bank', bn: 'এইচএসবিসি ব্যাংক', cat: 'bd', abbr: 'HSBC', src: '/images/banks/hsbc.svg', aliases: ['hsbc', 'এইচএসবিসি'] },
 { key: 'ncc-bank', name: 'NCC Bank', bn: 'এনসিসি ব্যাংক', cat: 'bd', abbr: 'NCC', src: '/images/banks/ncc-bank.png', aliases: ['ncc', 'এনসিসি'] },
 { key: 'mercantile-bank', name: 'Mercantile Bank', bn: 'মার্কেন্টাইল ব্যাংক', cat: 'bd', abbr: 'MBL', src: '/images/banks/mercantile-bank.png', aliases: ['mercantile', 'মার্কেন্টাইল'] },
 { key: 'fsibl', name: 'First Security Islami Bank', bn: 'ফার্স্ট সিকিউরিটি ইসলামী', cat: 'bd', abbr: 'FSIB', src: '/images/banks/fsibl.svg', aliases: ['first security', 'fsibl', 'ফার্স্ট সিকিউরিটি'] },
 { key: 'aibl', name: 'Al-Arafah Islami Bank', bn: 'আল-আরাফাহ ইসলামী ব্যাংক', cat: 'bd', abbr: 'AIBL', src: '/images/banks/aibl.png', aliases: ['al-arafah', 'al arafah', 'aibl', 'আরাফাহ'] },
 { key: 'exim-bank', name: 'EXIM Bank', bn: 'এক্সিম ব্যাংক', cat: 'bd', abbr: 'EXIM', src: '/images/banks/exim-bank.png', aliases: ['exim', 'এক্সিম'] },
 { key: 'ific-bank', name: 'IFIC Bank', bn: 'আইএফআইসি ব্যাংক', cat: 'bd', abbr: 'IFIC', src: '/images/banks/ific-bank.svg', aliases: ['ific', 'আইএফআইসি'] },
 // Bangladesh MFS (4 verified real official logos)
 { key: 'bkash', name: 'bKash', bn: 'বিকাশ', cat: 'mfs', abbr: 'bKash', src: '/images/banks/bkash.svg', aliases: ['bkash', 'b-kash', 'বিকাশ'] },
 { key: 'nagad', name: 'Nagad', bn: 'নগদ', cat: 'mfs', abbr: 'Nagad', src: '/images/banks/nagad.png', aliases: ['nagad', 'নগদ'] },
 { key: 'rocket', name: 'Rocket (DBBL)', bn: 'রকেট', cat: 'mfs', abbr: 'RKT', src: '/images/banks/rocket.svg', aliases: ['rocket', 'রকেট'] },
 { key: 'upay', name: 'Upay', bn: 'উপায়', cat: 'mfs', abbr: 'upay', src: '/images/banks/upay.png', aliases: ['upay', 'উপায়'] },
 // Gulf & International Banks (16 verified real official logos)
 { key: 'al-rajhi', name: 'Al Rajhi Bank', bn: 'আল রাজি ব্যাংক', cat: 'intl', abbr: 'RAJHI', src: '/images/banks/al-rajhi.svg', aliases: ['rajhi', 'alrajhi', 'al rajhi', 'রাজি'] },
 { key: 'snb', name: 'Saudi National Bank (SNB / AlAhli)', bn: 'সৌদি ন্যাশনাল ব্যাংক', cat: 'intl', abbr: 'SNB', src: '/images/banks/snb.svg', aliases: ['snb', 'saudi national', 'alahli', 'ncb'] },
 { key: 'riyad-bank', name: 'Riyad Bank', bn: 'রিয়াদ ব্যাংক', cat: 'intl', abbr: 'RIYAD', src: '/images/banks/riyad-bank.svg', aliases: ['riyad', 'riyadh'] },
 { key: 'alinma', name: 'Alinma Bank', bn: 'আলিনমা ব্যাংক', cat: 'intl', abbr: 'INMA', src: '/images/banks/alinma.svg', aliases: ['alinma', 'inma'] },
 { key: 'emirates-nbd', name: 'Emirates NBD', bn: 'এমিরেটস এনবিডি', cat: 'intl', abbr: 'ENBD', src: '/images/banks/emirates-nbd.png', aliases: ['emirates', 'enbd', 'nbd'] },
 { key: 'fab', name: 'First Abu Dhabi Bank (FAB)', bn: 'ফার্স্ট আবুধাবি ব্যাংক', cat: 'intl', abbr: 'FAB', src: '/images/banks/fab.svg', aliases: ['fab', 'first abu dhabi', 'abu dhabi'] },
 { key: 'adcb', name: 'ADCB Bank', bn: 'এডিসিবি ব্যাংক', cat: 'intl', abbr: 'ADCB', src: '/images/banks/adcb.svg', aliases: ['adcb', 'abu dhabi commercial'] },
 { key: 'qnb', name: 'Qatar National Bank (QNB)', bn: 'কাতার ন্যাশনাল ব্যাংক', cat: 'intl', abbr: 'QNB', src: '/images/banks/qnb.svg', aliases: ['qnb', 'qatar national'] },
 { key: 'cbq', name: 'Commercial Bank of Qatar', bn: 'কমার্শিয়াল ব্যাংক কাতার', cat: 'intl', abbr: 'CBQ', src: '/images/banks/cbq.png', aliases: ['cbq', 'commercial bank of qatar'] },
 { key: 'nbk', name: 'National Bank of Kuwait (NBK)', bn: 'ন্যাশনাল ব্যাংক অব কুয়েত', cat: 'intl', abbr: 'NBK', src: '/images/banks/nbk.svg', aliases: ['nbk', 'kuwait'] },
 { key: 'kfh', name: 'Kuwait Finance House (KFH)', bn: 'কুয়েত ফিন্যান্স হাউস', cat: 'intl', abbr: 'KFH', src: '/images/banks/kfh.svg', aliases: ['kfh', 'kuwait finance'] },
 { key: 'bank-muscat', name: 'Bank Muscat', bn: 'ব্যাংক মাস্কাট', cat: 'intl', abbr: 'BM', src: '/images/banks/bank-muscat.svg', aliases: ['muscat', 'bank muscat'] },
 { key: 'nbo', name: 'National Bank of Oman (NBO)', bn: 'ন্যাশনাল ব্যাংক অব ওমান', cat: 'intl', abbr: 'NBO', src: '/images/banks/nbo.png', aliases: ['nbo', 'oman'] },
 { key: 'maybank', name: 'Maybank', bn: 'মেব্যাংক', cat: 'intl', abbr: 'MBB', src: '/images/banks/maybank.svg', aliases: ['maybank', 'malayan banking', 'mbb'] },
 { key: 'cimb', name: 'CIMB Bank', bn: 'সিআইএমবি ব্যাংক', cat: 'intl', abbr: 'CIMB', src: '/images/banks/cimb.svg', aliases: ['cimb'] },
 { key: 'public-bank', name: 'Public Bank', bn: 'পাবলিক ব্যাংক', cat: 'intl', abbr: 'PBB', src: '/images/banks/public-bank.svg', aliases: ['public bank', 'pbb'] },
 // Fallback icon (clean bank pillars icon, never a letter monogram)
 { key: 'generic-bank', name: 'General Bank', bn: 'সাধারণ ব্যাংক', cat: 'bd', abbr: 'BANK', src: '/images/banks/generic-bank.svg', aliases: ['bank', 'generic'] },
];

export const BANK_LOGO_MAP = new Map(BANK_LOGOS.map(b => [b.key, b]));

export function isValidLogoKey(key) {
 return typeof key === 'string' && BANK_LOGO_MAP.has(key);
}

export function matchBankLogoKey(bankName = '') {
 const norm = String(bankName || '').trim().toLowerCase();
 if (!norm) return 'generic-bank';
 for (const item of BANK_LOGOS) {
  if (item.key === 'generic-bank') continue;
  if (norm.includes(item.name.toLowerCase()) || norm.includes(item.bn.toLowerCase())) return item.key;
  if (item.aliases.some(a => norm.includes(a))) return item.key;
 }
 return 'generic-bank';
}

export function bankLogoSvgDataUri(key) {
 const item = BANK_LOGO_MAP.get(key) || BANK_LOGO_MAP.get('generic-bank');
 return item.src;
}

export function resolveBankLogoSrc(bank) {
 if (!bank) return '/images/banks/generic-bank.svg';
 if (typeof bank.logo_data === 'string' && bank.logo_data.startsWith('data:image/')) return bank.logo_data;
 if (typeof bank.logoData === 'string' && bank.logoData.startsWith('data:image/')) return bank.logoData;
 const key = bank.logo_key || bank.logoKey || '';
 if (key && BANK_LOGO_MAP.has(key)) return BANK_LOGO_MAP.get(key).src;
 const url = bank.logo_url || bank.logoUrl || '';
 if (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url)) return url;
 return (BANK_LOGO_MAP.get(matchBankLogoKey(bank.bank_name || bank.bankName || '')) || BANK_LOGO_MAP.get('generic-bank')).src;
}
