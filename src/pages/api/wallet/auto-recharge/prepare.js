import { env } from "cloudflare:workers";
import { handleWalletAutoRecharge, methodNotAllowed } from "../../../../lib/auto-recharge.js";
export const prerender = false;
export const POST = ({ request, cookies }) => handleWalletAutoRecharge({ request, cookies, env, op: "prepare" });
export const ALL = () => methodNotAllowed();
