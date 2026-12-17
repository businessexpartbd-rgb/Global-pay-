// globalpay-wallet proxies same-origin requests to the main Astro Worker.
export function walletOrigin(request) {
  const target = new URL(request.url).origin;
  const source = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  return source === target || (
    target === "https://globalpay.agency" &&
    source === "https://wallet.globalpay.agency"
  );
}
