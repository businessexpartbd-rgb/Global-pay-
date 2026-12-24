import { env } from "cloudflare:workers";
import { handleAdminAutoRecharge, methodNotAllowed } from "../../../../lib/auto-recharge.js";
export const prerender = false;
export const GET = ({ request, cookies }) => handleAdminAutoRecharge({ request, cookies, env, op: "list" });
export const ALL = () => methodNotAllowed();
