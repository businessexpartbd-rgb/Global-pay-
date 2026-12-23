import { env } from "cloudflare:workers";
import { handleGeminiTrainingAdmin, methodNotAllowed } from "../../../../../lib/gemini-training-admin.js";

export const prerender = false;

export const PUT = ({ request, cookies, params }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "qa-update", id: params.id });
export const DELETE = ({ request, cookies, params }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "qa-delete", id: params.id });
export const ALL = () => methodNotAllowed();
