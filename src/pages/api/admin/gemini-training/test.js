import { env } from "cloudflare:workers";
import { handleGeminiTrainingAdmin, methodNotAllowed } from "../../../../lib/gemini-training-admin.js";

export const prerender = false;

export const POST = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "test" });
export const ALL = () => methodNotAllowed();
