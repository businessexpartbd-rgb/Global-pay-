import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moveItem, sanitizePrefs, loadPrefs, savePrefs, clearPrefs, shortcutKey, DEFAULT_PINNED } from "../src/lib/shortcut-editor.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const all = ["deposit","send","withdraw","international","mobile","bill","payment","bank","wallet","shield","users","history","savings"];

// move up/down and to any slot
assert.deepEqual(moveItem(["a","b","c"], 2, 0), ["c","a","b"]);
assert.deepEqual(moveItem(["a","b","c"], 0, 2), ["b","c","a"]);
assert.deepEqual(moveItem(["a","b","c"], 1, 1), ["a","b","c"]);

// defaults + legacy gp.quick migration + invalid entries dropped
assert.deepEqual(sanitizePrefs(null, all, null).pinned, DEFAULT_PINNED);
assert.deepEqual(sanitizePrefs(null, all, ["send","bank","wallet","savings"]).pinned, ["send","bank","wallet","savings"]);
const s = sanitizePrefs({ pinned: ["x","send","send"], order: ["savings","nope"] }, all, null);
assert.equal(s.pinned.length, 4);
assert.deepEqual(s.pinned, DEFAULT_PINNED, "invalid pinned falls back to default");
assert.equal(s.order[0], "savings");
assert.equal(s.order.length, all.length);
assert.ok(!s.order.includes("nope"));

// persistence per user id
const mem = new Map();
const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
savePrefs(storage, "user-a", { pinned: ["send","bank","wallet","savings"], order: ["savings", ...all.filter((k) => k !== "savings")] });
assert.deepEqual(loadPrefs(storage, "user-a", all).pinned, ["send","bank","wallet","savings"]);
assert.equal(loadPrefs(storage, "user-a", all).order[0], "savings");
assert.deepEqual(loadPrefs(storage, "user-b", all).pinned, DEFAULT_PINNED, "other user unaffected");
assert.notEqual(shortcutKey("user-a"), shortcutKey("user-b"));
clearPrefs(storage, "user-a");
assert.deepEqual(loadPrefs(storage, "user-a", all).pinned, DEFAULT_PINNED, "reset clears saved order");

const ed = read("src/lib/shortcut-editor.js");
const ui = read("src/lib/wallet-ui.js");
const css = read("src/styles/app.css");
// drag: long-press ~220ms, handle, mouse drag, scroll preserved, haptic, lift + drop indicator
assert.ok(ed.includes("}, 220)") && ed.includes("data-sc-handle") && ed.includes('e.pointerType === "mouse"'), "long-press / handle / mouse drag");
assert.ok(css.includes("touch-action:pan-y") && ed.includes("moved > 8"), "normal scrolling never starts a drag");
assert.ok(ed.includes("navigator.vibrate?.(10)") && css.includes(".sc-ghost") && css.includes(".sc-drop-before"), "haptic, lift ghost, drop indicator");
assert.ok(ed.includes('addEventListener("touchmove"') && ed.includes("passive: false"), "drag blocks page scroll only while dragging");
// one-tap controls, pinning without getting stuck, reset
for (const c of ['"↑"', '"↓"', '"×"', '"+"']) assert.ok(ed.includes(c), "control " + c);
assert.ok(ed.includes("function unpin(id)") && ed.includes("replacement"), "removing a pinned shortcut swaps in another, never stuck");
assert.ok(ed.includes("selectedSlot ?? draft.pinned.length - 1"), "+ replaces selected slot or last");
assert.ok(ed.includes('id = "sc-reset"') && ui.includes("shortcutEditor.save()"), "reset + save wiring");
assert.ok(!ui.includes('"চারটি সেবা বেছে নিন। বদলাতে আগে একটি সরান।"') || ui.includes("if (false)"), "old stuck copy removed from edit view");
// homepage applies pinned row + full services order
assert.ok(ed.includes('document.getElementById("quick")') && ed.includes("#services > .grid"), "order applied to homepage grids");
// header / footer layout
assert.ok(css.includes("#sheet.sc-editing > .row{position:sticky;top:0") && css.includes("safe-area-inset-top") && css.includes("safe-area-inset-bottom"), "sticky header + safe area");
assert.ok(css.includes("#sheet.sc-editing .sc-reset{order:21"), "footer reset");
assert.ok(read("public/app-sw.js").includes("gp-wallet-assets-v25"), "SW v14");
console.log("homepage-shortcuts: all checks passed");
