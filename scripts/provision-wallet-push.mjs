// Explicit initial provisioning only. Never print private key material.
import { spawnSync } from "node:child_process";
if (process.argv[2] !== "--initial-provision")
  throw Error("Requires --initial-provision. Do not rotate existing keys.");
const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const secrets = {
  GP_VAPID_JWK: JSON.stringify(
    await crypto.subtle.exportKey("jwk", pair.privateKey),
  ),
  GP_VAPID_PUBLIC: Buffer.from(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  ).toString("base64url"),
};
const result = spawnSync(
  "npx",
  ["--no-install", "wrangler", "secret", "bulk", "--name", "globalpay-agency"],
  { input: JSON.stringify(secrets), stdio: ["pipe", "inherit", "inherit"] },
);
process.exitCode = result.status ?? 1;
