import { env } from "cloudflare:workers";
import { handleAdminAutoRecharge, methodNotAllowed } from "../../../../../lib/auto-recharge.js";
export const prerender = false;
export const POST = ({ request, cookies, params, locals }) => handleAdminAutoRecharge({ request, cookies, env, op: "approve", id: params.id, waitUntil: (j) => locals.cfContext?.waitUntil(j) });
export const ALL = () => methodNotAllowed();
