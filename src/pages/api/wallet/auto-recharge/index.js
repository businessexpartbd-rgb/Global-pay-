import { env } from "cloudflare:workers";
import { handleWalletAutoRecharge, methodNotAllowed } from "../../../../lib/auto-recharge.js";
export const prerender = false;
export const GET = ({ request, cookies }) => handleWalletAutoRecharge({ request, cookies, env, op: "balances" });
export const ALL = () => methodNotAllowed();
