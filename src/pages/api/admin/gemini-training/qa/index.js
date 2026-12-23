import { env } from "cloudflare:workers";
import { handleGeminiTrainingAdmin, methodNotAllowed } from "../../../../../lib/gemini-training-admin.js";

export const prerender = false;

const qid = (url) => new URL(url).searchParams.get("id");
export const POST = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "qa-create" });
export const PUT = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "qa-update", id: qid(request.url) });
export const DELETE = ({ request, cookies }) => handleGeminiTrainingAdmin({ request, cookies, env, op: "qa-delete", id: qid(request.url) });
export const ALL = () => methodNotAllowed();
