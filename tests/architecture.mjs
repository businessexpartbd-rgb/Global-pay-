// Architecture guard: one repo, one Worker (globalpay-agency), one D1 (globalpay_db),
// and all four custom domains declared in wrangler.jsonc. See AGENTS.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raw = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const config = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ''));

assert.equal(config.name, 'globalpay-agency', 'Worker name must stay "globalpay-agency"');
assert.equal(config.d1_databases?.length, 1, 'Exactly one D1 binding is expected');
assert.equal(config.d1_databases[0].binding, 'DB');
assert.equal(config.d1_databases[0].database_name, 'globalpay_db', 'D1 database must stay "globalpay_db"');
assert.ok(!JSON.stringify(config).includes('globalpay_wallet_db'), 'globalpay_wallet_db must not be bound');
assert.ok(!JSON.stringify(config).includes('"globalpay-wallet"'), 'No separate globalpay-wallet Worker');

const domains = (config.routes || []).filter((r) => r.custom_domain).map((r) => r.pattern).sort();
assert.deepEqual(
  domains,
  ['admin.globalpay.agency', 'globalpay.agency', 'wallet.globalpay.agency', 'www.globalpay.agency'],
  'All four custom domains must be declared on globalpay-agency',
);

const middleware = readFileSync(new URL('../src/middleware.js', import.meta.url), 'utf8');
assert.ok(middleware.includes("'wallet.globalpay.agency'"), 'src/middleware.js must route wallet.globalpay.agency');
assert.ok(middleware.includes("'admin.globalpay.agency'"), 'src/middleware.js must route admin.globalpay.agency');

console.log('Architecture guard passed: globalpay-agency serves all four globalpay.agency domains with globalpay_db');
