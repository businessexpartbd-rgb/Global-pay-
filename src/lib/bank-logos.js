// Shared bank catalog, auto-matching, and crisp vector SVG emblems for Bangladesh & international banks.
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
 // Bangladesh Commercial & State Banks
 { key: 'islami-bank', name: 'Islami Bank Bangladesh (IBBL)', bn: 'ইসলামী ব্যাংক', cat: 'bd', abbr: 'IBBL', bg: '#006B3F', bg2: '#004D2C', fg: '#FFFFFF', accent: '#FACC15', aliases: ['islami', 'ibbl', 'islamic bank', 'ইসলামী'] },
 { key: 'dbbl', name: 'Dutch-Bangla Bank (DBBL)', bn: 'ডাচ-বাংলা ব্যাংক', cat: 'bd', abbr: 'DBBL', bg: '#007A33', bg2: '#0B5329', fg: '#FFFFFF', accent: '#E31837', aliases: ['dutch', 'dbbl', 'dutch bangla', 'ডাচ', 'ডাচ-বাংলা'] },
 { key: 'brac-bank', name: 'BRAC Bank', bn: 'ব্র্যাক ব্যাংক', cat: 'bd', abbr: 'BRAC', bg: '#005BAA', bg2: '#003F7F', fg: '#FFFFFF', accent: '#F7B500', aliases: ['brac', 'ব্র্যাক'] },
 { key: 'city-bank', name: 'The City Bank', bn: 'সিটি ব্যাংক', cat: 'bd', abbr: 'CITY', bg: '#C8102E', bg2: '#8B0A1F', fg: '#FFFFFF', accent: '#F8FAFC', aliases: ['city', 'citybank', 'সিটি'] },
 { key: 'sonali-bank', name: 'Sonali Bank', bn: 'সোনালী ব্যাংক', cat: 'bd', abbr: 'SBL', bg: '#0B2D5B', bg2: '#071D3D', fg: '#FACC15', accent: '#F59E0B', aliases: ['sonali', 'সোনালী'] },
 { key: 'agrani-bank', name: 'Agrani Bank', bn: 'অগ্রণী ব্যাংক', cat: 'bd', abbr: 'ABL', bg: '#006838', bg2: '#004726', fg: '#FFFFFF', accent: '#FACC15', aliases: ['agrani', 'অগ্রণী'] },
 { key: 'rupali-bank', name: 'Rupali Bank', bn: 'রূপালী ব্যাংক', cat: 'bd', abbr: 'RBL', bg: '#00529B', bg2: '#003666', fg: '#FFFFFF', accent: '#E2E8F0', aliases: ['rupali', 'রূপালী'] },
 { key: 'janata-bank', name: 'Janata Bank', bn: 'জনতা ব্যাংক', cat: 'bd', abbr: 'JBL', bg: '#00757A', bg2: '#004F52', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['janata', 'জনতা'] },
 { key: 'pubali-bank', name: 'Pubali Bank', bn: 'পূবালী ব্যাংক', cat: 'bd', abbr: 'PBL', bg: '#006A4E', bg2: '#004734', fg: '#FFFFFF', accent: '#EF4444', aliases: ['pubali', 'পূবালী'] },
 { key: 'prime-bank', name: 'Prime Bank', bn: 'প্রাইম ব্যাংক', cat: 'bd', abbr: 'PRIME', bg: '#00843D', bg2: '#003B73', fg: '#FFFFFF', accent: '#86EFAC', aliases: ['prime', 'প্রাইম'] },
 { key: 'ebl', name: 'Eastern Bank (EBL)', bn: 'ইস্টার্ন ব্যাংক', cat: 'bd', abbr: 'EBL', bg: '#006680', bg2: '#004254', fg: '#FFFFFF', accent: '#FBBF24', aliases: ['eastern', 'ebl', 'ইস্টার্ন'] },
 { key: 'ucbl', name: 'United Commercial Bank (UCB)', bn: 'ইউসিবি ব্যাংক', cat: 'bd', abbr: 'UCB', bg: '#CE1126', bg2: '#002F6C', fg: '#FFFFFF', accent: '#FDE047', aliases: ['ucb', 'ucbl', 'united commercial', 'ইউসিবি'] },
 { key: 'ab-bank', name: 'AB Bank', bn: 'এবি ব্যাংক', cat: 'bd', abbr: 'AB', bg: '#B91C1C', bg2: '#1E3A8A', fg: '#FFFFFF', accent: '#FCA5A5', aliases: ['ab bank', 'arab bangladesh', 'এবি'] },
 { key: 'bank-asia', name: 'Bank Asia', bn: 'ব্যাংক এশিয়া', cat: 'bd', abbr: 'ASIA', bg: '#0056A4', bg2: '#003A70', fg: '#FFFFFF', accent: '#38BDF8', aliases: ['bank asia', 'asia', 'এশিয়া'] },
 { key: 'mtb', name: 'Mutual Trust Bank (MTB)', bn: 'মিউচুয়াল ট্রাস্ট ব্যাংক', cat: 'bd', abbr: 'MTB', bg: '#007A3E', bg2: '#005229', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['mutual trust', 'mtb', 'মিউচুয়াল'] },
 { key: 'jamuna-bank', name: 'Jamuna Bank', bn: 'যমুনা ব্যাংক', cat: 'bd', abbr: 'JMB', bg: '#0A2E5C', bg2: '#061B38', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['jamuna', 'যমুনা'] },
 { key: 'trust-bank', name: 'Trust Bank', bn: 'ট্রাস্ট ব্যাংক', cat: 'bd', abbr: 'TBL', bg: '#1B5E20', bg2: '#0D3B12', fg: '#FFFFFF', accent: '#EAB308', aliases: ['trust bank', 'trust', 'ট্রাস্ট'] },
 { key: 'scb', name: 'Standard Chartered', bn: 'স্ট্যান্ডার্ড চার্টার্ড', cat: 'bd', abbr: 'SCB', bg: '#0473EA', bg2: '#024EA2', fg: '#FFFFFF', accent: '#38D200', aliases: ['standard chartered', 'scb', 'স্ট্যান্ডার্ড'] },
 { key: 'hsbc', name: 'HSBC Bank', bn: 'এইচএসবিসি ব্যাংক', cat: 'bd', abbr: 'HSBC', bg: '#DB0011', bg2: '#9E000C', fg: '#FFFFFF', accent: '#FFFFFF', aliases: ['hsbc', 'এইচএসবিসি'] },
 { key: 'ncc-bank', name: 'NCC Bank', bn: 'এনসিসি ব্যাংক', cat: 'bd', abbr: 'NCC', bg: '#0F3D75', bg2: '#092547', fg: '#FFFFFF', accent: '#EF4444', aliases: ['ncc', 'এনসিসি'] },
 { key: 'mercantile-bank', name: 'Mercantile Bank', bn: 'মার্কেন্টাইল ব্যাংক', cat: 'bd', abbr: 'MBL', bg: '#047857', bg2: '#064E3B', fg: '#FFFFFF', accent: '#FB923C', aliases: ['mercantile', 'মার্কেন্টাইল'] },
 { key: 'fsibl', name: 'First Security Islami Bank', bn: 'ফার্স্ট সিকিউরিটি ইসলামী', cat: 'bd', abbr: 'FSIB', bg: '#15803D', bg2: '#0D5228', fg: '#FFFFFF', accent: '#5EEAD4', aliases: ['first security', 'fsibl', 'ফার্স্ট সিকিউরিটি'] },
 { key: 'aibl', name: 'Al-Arafah Islami Bank', bn: 'আল-আরাফাহ ইসলামী ব্যাংক', cat: 'bd', abbr: 'AIBL', bg: '#065F46', bg2: '#043F2E', fg: '#FFFFFF', accent: '#FBBF24', aliases: ['al-arafah', 'al arafah', 'aibl', 'আরাফাহ'] },
 { key: 'exim-bank', name: 'EXIM Bank', bn: 'এক্সিম ব্যাংক', cat: 'bd', abbr: 'EXIM', bg: '#0F766E', bg2: '#115E59', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['exim', 'এক্সিম'] },
 { key: 'ific-bank', name: 'IFIC Bank', bn: 'আইএফআইসি ব্যাংক', cat: 'bd', abbr: 'IFIC', bg: '#991B1B', bg2: '#065F46', fg: '#FFFFFF', accent: '#FDE68A', aliases: ['ific', 'আইএফআইসি'] },
 // Bangladesh MFS
 { key: 'bkash', name: 'bKash', bn: 'বিকাশ', cat: 'mfs', abbr: 'bKash', bg: '#E2136E', bg2: '#A80B51', fg: '#FFFFFF', accent: '#FBCFE8', aliases: ['bkash', 'b-kash', 'বিকাশ'] },
 { key: 'nagad', name: 'Nagad', bn: 'নগদ', cat: 'mfs', abbr: 'Nagad', bg: '#F26522', bg2: '#C2410C', fg: '#FFFFFF', accent: '#FEF08A', aliases: ['nagad', 'নগদ'] },
 { key: 'rocket', name: 'Rocket (DBBL)', bn: 'রকেট', cat: 'mfs', abbr: 'RKT', bg: '#8C3494', bg2: '#5B1F63', fg: '#FFFFFF', accent: '#F5D0FE', aliases: ['rocket', 'রকেট'] },
 { key: 'upay', name: 'Upay', bn: 'উপায়', cat: 'mfs', abbr: 'upay', bg: '#004B93', bg2: '#003060', fg: '#FFD100', accent: '#FFD100', aliases: ['upay', 'উপায়'] },
 // Gulf & International Banks
 { key: 'al-rajhi', name: 'Al Rajhi Bank', bn: 'আল রাজি ব্যাংক', cat: 'intl', abbr: 'RAJHI', bg: '#1D4ED8', bg2: '#1E3A8A', fg: '#FFFFFF', accent: '#38BDF8', aliases: ['rajhi', 'alrajhi', 'al rajhi', 'রাজি'] },
 { key: 'snb', name: 'Saudi National Bank (SNB / AlAhli)', bn: 'সৌদি ন্যাশনাল ব্যাংক', cat: 'intl', abbr: 'SNB', bg: '#006847', bg2: '#004630', fg: '#FFFFFF', accent: '#D4AF37', aliases: ['snb', 'saudi national', 'alahli', 'ncb'] },
 { key: 'riyad-bank', name: 'Riyad Bank', bn: 'রিয়াদ ব্যাংক', cat: 'intl', abbr: 'RIYAD', bg: '#007C89', bg2: '#0B2545', fg: '#FFFFFF', accent: '#67E8F9', aliases: ['riyad', 'riyadh'] },
 { key: 'alinma', name: 'Alinma Bank', bn: 'আলিনমা ব্যাংক', cat: 'intl', abbr: 'INMA', bg: '#6B4C35', bg2: '#442E1F', fg: '#FFFFFF', accent: '#F3D5B5', aliases: ['alinma', 'inma'] },
 { key: 'emirates-nbd', name: 'Emirates NBD', bn: 'এমিরেটস এনবিডি', cat: 'intl', abbr: 'ENBD', bg: '#002664', bg2: '#001740', fg: '#FFFFFF', accent: '#F4A900', aliases: ['emirates', 'enbd', 'nbd'] },
 { key: 'fab', name: 'First Abu Dhabi Bank (FAB)', bn: 'ফার্স্ট আবুধাবি ব্যাংক', cat: 'intl', abbr: 'FAB', bg: '#00205B', bg2: '#001338', fg: '#FFFFFF', accent: '#00A3E0', aliases: ['fab', 'first abu dhabi', 'abu dhabi'] },
 { key: 'adcb', name: 'ADCB Bank', bn: 'এডিসিবি ব্যাংক', cat: 'intl', abbr: 'ADCB', bg: '#C8102E', bg2: '#7F0A1D', fg: '#FFFFFF', accent: '#FDE68A', aliases: ['adcb', 'abu dhabi commercial'] },
 { key: 'qnb', name: 'Qatar National Bank (QNB)', bn: 'কাতার ন্যাশনাল ব্যাংক', cat: 'intl', abbr: 'QNB', bg: '#6E1D3A', bg2: '#461024', fg: '#FFFFFF', accent: '#E5C158', aliases: ['qnb', 'qatar national'] },
 { key: 'cbq', name: 'Commercial Bank of Qatar', bn: 'কমার্শিয়াল ব্যাংক কাতার', cat: 'intl', abbr: 'CBQ', bg: '#003B71', bg2: '#002244', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['cbq', 'commercial bank of qatar'] },
 { key: 'nbk', name: 'National Bank of Kuwait (NBK)', bn: 'ন্যাশনাল ব্যাংক অব কুয়েত', cat: 'intl', abbr: 'NBK', bg: '#00338D', bg2: '#001F57', fg: '#FFFFFF', accent: '#38BDF8', aliases: ['nbk', 'kuwait'] },
 { key: 'kfh', name: 'Kuwait Finance House (KFH)', bn: 'কুয়েত ফিন্যান্স হাউস', cat: 'intl', abbr: 'KFH', bg: '#00843D', bg2: '#005628', fg: '#FFFFFF', accent: '#FFFFFF', aliases: ['kfh', 'kuwait finance'] },
 { key: 'bank-muscat', name: 'Bank Muscat', bn: 'ব্যাংক মাস্কাট', cat: 'intl', abbr: 'BM', bg: '#B80F2E', bg2: '#7A091E', fg: '#FFFFFF', accent: '#FBBF24', aliases: ['muscat', 'bank muscat'] },
 { key: 'nbo', name: 'National Bank of Oman (NBO)', bn: 'ন্যাশনাল ব্যাংক অব ওমান', cat: 'intl', abbr: 'NBO', bg: '#004B87', bg2: '#002E54', fg: '#FFFFFF', accent: '#F59E0B', aliases: ['nbo', 'oman'] },
 { key: 'maybank', name: 'Maybank', bn: 'মেব্যাংক', cat: 'intl', abbr: 'MBB', bg: '#FFC600', bg2: '#EAB308', fg: '#111827', accent: '#111827', aliases: ['maybank', 'malayan banking', 'mbb'] },
 { key: 'cimb', name: 'CIMB Bank', bn: 'সিআইএমবি ব্যাংক', cat: 'intl', abbr: 'CIMB', bg: '#EC1C24', bg2: '#991B1B', fg: '#FFFFFF', accent: '#FFFFFF', aliases: ['cimb'] },
 { key: 'public-bank', name: 'Public Bank', bn: 'পাবলিক ব্যাংক', cat: 'intl', abbr: 'PBB', bg: '#C41230', bg2: '#880D22', fg: '#FFFFFF', accent: '#FDE047', aliases: ['public bank', 'pbb'] },
 { key: 'generic-bank', name: 'General Bank', bn: 'সাধারণ ব্যাংক', cat: 'bd', abbr: 'BANK', bg: '#1E3A8A', bg2: '#0F172A', fg: '#FFFFFF', accent: '#60A5FA', aliases: ['bank', 'generic'] },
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
 const fontSize = item.abbr.length >= 5 ? 19 : item.abbr.length === 4 ? 22 : 26;
 const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${item.bg}"/><stop offset="100%" stop-color="${item.bg2}"/></linearGradient></defs>
  <rect x="2" y="2" width="92" height="92" rx="22" fill="url(#g)"/>
  <rect x="2" y="2" width="92" height="92" rx="22" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
  <path d="M48 16L74 28H22L48 16Z" fill="${item.accent}" opacity="0.95"/>
  <rect x="24" y="31" width="48" height="3.5" rx="1.5" fill="${item.accent}" opacity="0.85"/>
  <text x="48" y="64" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-weight="800" font-size="${fontSize}" fill="${item.fg}" letter-spacing="0.4">${item.abbr}</text>
  <rect x="26" y="75" width="44" height="4" rx="2" fill="${item.accent}" opacity="0.9"/>
 </svg>`;
 return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
}

export function resolveBankLogoSrc(bank) {
 if (!bank) return bankLogoSvgDataUri('generic-bank');
 if (typeof bank.logo_data === 'string' && bank.logo_data.startsWith('data:image/')) return bank.logo_data;
 if (typeof bank.logoData === 'string' && bank.logoData.startsWith('data:image/')) return bank.logoData;
 const key = bank.logo_key || bank.logoKey || '';
 if (key && BANK_LOGO_MAP.has(key)) return bankLogoSvgDataUri(key);
 const url = bank.logo_url || bank.logoUrl || '';
 if (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url)) return url;
 return bankLogoSvgDataUri(matchBankLogoKey(bank.bank_name || bank.bankName || ''));
}
