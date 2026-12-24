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

// Admin Live Support must be directly under the unlocked dashboard header,
 // never buried in the settings-only quick-navigation area.
const adminPage=readFileSync(new URL('../src/pages/app/console.astro',import.meta.url),'utf8');
const adminTop=adminPage.indexOf('<div class="admin-topbar">');
const support=adminPage.indexOf('<section id="admin-support-section"');
const dashboardStatus=adminPage.indexOf('<p id="status" role="status">');
const summary=adminPage.indexOf('<div id="admin-summary-strip"');
assert.ok(adminTop>=0 && adminTop<support && support<dashboardStatus && dashboardStatus<summary,
  'Admin Live Support must appear immediately after the Admin topbar, before the dashboard summary.');
assert.ok(adminPage.includes('id="admin-support-toggle"') && adminPage.includes('id="admin-support-content" hidden'),
  'Home Live Support must have an accessible, initially collapsed chat inbox.');
assert.equal((adminPage.match(/id="admin-support-section"/g)||[]).length,1,'Do not duplicate the admin support section.');

// Explicit account-specific calculator onboarding and per-recipient ID operations.
const control=readFileSync(new URL('../src/pages/app/control.js',import.meta.url),'utf8');
assert.ok(control.includes('calculatorPin')&&control.includes('confirmCalculatorPin'),
 'Five independent admin accounts must choose their own calculator PIN during signup.');
const adminClient=readFileSync(new URL('../src/lib/ledger-admin.js',import.meta.url),'utf8');
assert.ok(adminClient.includes("ledger-channel-delete',{id:c.id}")&&adminClient.includes("ledger-channel-toggle',{id:c.id"),
 'Multiple numbers must be edited/deleted/toggled by entry ID, not provider.');
const consoleJs=readFileSync(new URL('../src/lib/console.js',import.meta.url),'utf8');
assert.ok(consoleJs.includes('scheduleCalculatorLock')&&consoleJs.includes('session.unlockUntil'),'Two-minute deadline must persist across refresh.');
assert.ok(consoleJs.includes('credentials: "same-origin"')&&consoleJs.includes('cache: "no-store"'),
 'Admin API must send its own HttpOnly session cookie and bypass cached session results.');
assert.ok(control.includes('return reply(200, { state: "none" });') && control.includes('A valid session must NEVER be sent back'),
 'Valid Admin session + wrong calculator PIN may not open email/password login.');
assert.ok((consoleJs.includes('addEventListener("pagehide",relockForReentry)')||consoleJs.includes('relockForReentry();'))&&consoleJs.includes('calc-keepalive'),'Foreground lease renewal and exit lock required.');
assert.ok(control.includes('admin_enrollment_required'),'New admin accounts require an authorized enrollment code.');
console.log('Architecture guard passed: globalpay-agency serves all four globalpay.agency domains with globalpay_db');
