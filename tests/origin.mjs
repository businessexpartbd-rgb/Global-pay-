import assert from "node:assert/strict";
import { walletOrigin } from "../src/lib/wallet-origin.js";
const apex = "https://globalpay.agency";
const wallet = "https://wallet.globalpay.agency";
for(const [source,site,ok] of [
  [wallet,"same-origin",true],[apex,"same-origin",true],
  [wallet,"same-site",false],[wallet,"cross-site",false],
  [wallet+".example.org","same-origin",false],["null","same-origin",false],
  ["http://wallet.globalpay.agency","same-origin",false]
]) {
  assert.equal(walletOrigin(new Request(apex + "/app/control", {
    headers: {origin:source,"sec-fetch-site":site}
  })),ok);
}
console.log("Origin checks passed");
