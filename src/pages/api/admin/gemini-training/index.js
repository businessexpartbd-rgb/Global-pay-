import { env } from "cloudflare:workers";
import { handleGeminiTrainingAdmin, methodNotAllowed } from "../../../../lib/gemini-training-admin.js";

export const prerender = false;

export const GET = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "get" });
export const ALL = () => methodNotAllowed();
