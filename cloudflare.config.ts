import { defineConfig, bindings } from "@cloudflare/config";

export default defineConfig({
  worker: {
    name: "globalpay-agency",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["globalpay.agency", "www.globalpay.agency"],
    env: {
      DB: bindings.d1({
        name: "globalpay_db",
        id: "9684a26e-c0f6-4d1e-801f-5a032f9a09d3",
      }),
    },
  },
});
