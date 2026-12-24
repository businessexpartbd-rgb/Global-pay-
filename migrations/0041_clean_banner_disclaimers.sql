-- Remove the repeated independent-beta disclaimer line from each individual promo banner's rules.
-- The single global independent-beta notice stays in gp_wallet_terms (untouched). custom_* untouched.
-- statement
UPDATE gp_home_banners SET
 terms = rtrim(replace(replace(terms, char(10) || '- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', ''), '- Global Pay একটি স্বতন্ত্র বিটা প্ল্যাটফর্ম; এটি বাংলাদেশ ব্যাংক বা bKash, Nagad, Rocket, Upay-এর অধীনস্থ, লাইসেন্সপ্রাপ্ত বা অফিসিয়াল সহযোগী নয়।', ''), char(10) || char(13) || ' '),
 terms_en = rtrim(replace(replace(terms_en, char(10) || '- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', ''), '- Global Pay is an independent Beta platform and is not under, licensed by, or officially affiliated with Bangladesh Bank or bKash, Nagad, Rocket, or Upay.', ''), char(10) || char(13) || ' ');
