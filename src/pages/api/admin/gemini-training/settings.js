import { env } from "cloudflare:workers";
import { handleGeminiTrainingAdmin, methodNotAllowed } from "../../../../lib/gemini-training-admin.js";

export const prerender = false;

export const PUT = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "settings" });
export const ALL = () => methodNotAllowed();
