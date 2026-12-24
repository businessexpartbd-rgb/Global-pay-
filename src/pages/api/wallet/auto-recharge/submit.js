import { env } from "cloudflare:workers";
import { handleWalletAutoRecharge, methodNotAllowed } from "../../../../lib/auto-recharge.js";
export const prerender = false;
export const POST = ({ request, cookies }) => handleWalletAutoRecharge({ request, cookies, env, op: "submit" });
export const ALL = () => methodNotAllowed();
