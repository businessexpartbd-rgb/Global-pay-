-- Gemini Q&A training for the Global Pay support assistant (Admin tab "Gemini প্রশ্ন").
-- office_address_bn / office_address_en are intentionally seeded EMPTY. The admin may enter a real address later.
-- statement
CREATE TABLE IF NOT EXISTS gp_gemini_settings (
 id INTEGER PRIMARY KEY CHECK(id = 1),
 general_instructions_bn TEXT NOT NULL DEFAULT '',
 general_instructions_en TEXT NOT NULL DEFAULT '',
 global_dont_say_bn TEXT NOT NULL DEFAULT '',
 global_dont_say_en TEXT NOT NULL DEFAULT '',
 office_address_bn TEXT NOT NULL DEFAULT '',
 office_address_en TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT ''
);
-- statement
INSERT OR IGNORE INTO gp_gemini_settings(id, general_instructions_bn, general_instructions_en, global_dont_say_bn, global_dont_say_en, office_address_bn, office_address_en, updated_at)
VALUES (1, '', '', '', '', '', '', '');
-- statement
CREATE TABLE IF NOT EXISTS gp_gemini_qa (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 topic TEXT NOT NULL DEFAULT '',
 match_keywords TEXT NOT NULL DEFAULT '',
 question_bn TEXT NOT NULL DEFAULT '',
 question_en TEXT NOT NULL DEFAULT '',
 answer_bn TEXT NOT NULL DEFAULT '',
 answer_en TEXT NOT NULL DEFAULT '',
 dont_say_bn TEXT NOT NULL DEFAULT '',
 dont_say_en TEXT NOT NULL DEFAULT '',
 priority INTEGER NOT NULL DEFAULT 10,
 enabled INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT ''
);
-- statement
CREATE INDEX IF NOT EXISTS gp_gemini_qa_order ON gp_gemini_qa(enabled, priority ASC, id ASC);
-- statement
-- One honest, non-deceptive starter rule: point benefit questions to the LIVE offers below in the prompt.
INSERT INTO gp_gemini_qa(topic, match_keywords, question_bn, question_en, answer_bn, answer_en, dont_say_bn, dont_say_en, priority, enabled, created_at, updated_at)
SELECT 'offers', 'লাভ, অফার, বোনাস, সুবিধা, benefit, offer, bonus',
 'টাকা রাখলে লাভ কী?', 'What are the benefits of keeping money in Global Pay?',
 'বর্তমানে চালু Global Pay অফার ও বোনাসগুলো নিচের "LIVE GLOBAL PAY OFFERS" তালিকা থেকে সহজ ভাষায় জানান। তালিকায় না থাকা কোনো পরিমাণ বা শতাংশ নিজে থেকে বলবেন না।',
 'Describe the currently active Global Pay offers and bonuses from the "LIVE GLOBAL PAY OFFERS" list below in simple words. Do not invent any amount or percentage that is not in that list.',
 'নিশ্চিত লাভ বা নির্দিষ্ট মুনাফার প্রতিশ্রুতি দেবেন না।', 'Do not promise guaranteed profit or fixed returns.',
 10, 1, '2026-12-24T00:00:00Z', '2026-12-24T00:00:00Z'
WHERE NOT EXISTS (SELECT 1 FROM gp_gemini_qa);
