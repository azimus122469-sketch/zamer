// «Реалистичность»: кадр 3D из «Замера» → фото комнаты от ИИ (OpenAI, правка изображения).
// Приложение шлёт FormData: image (jpeg-кадр), size ("ШxВ"), facts (что на потолке, по-английски), pass (пароль замерщика).
// Ответ: картинка image/jpeg; ошибка — JSON { error } с кодом 400/401/413/429/502.
// Секреты функции (Supabase → Edge Functions → Secrets):
//   OPENAI_API_KEY — ключ OpenAI (обязательно);
//   AI_PASS        — пароль замерщиков, можно несколько через запятую (обязательно);
//   OPENAI_IMAGE_MODEL — модель, по умолчанию gpt-image-1;
//   AI_QUALITY     — low | medium | high, по умолчанию medium.
// Разворачивается без проверки JWT (verify_jwt = false): приложение ключ Supabase сюда не шлёт, защищает пароль.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const MAX_IMG = 6 * 1024 * 1024;

function env(k: string) { return (globalThis as any).Deno?.env?.get(k) ?? ""; }
function fail(code: number, error: string) {
  return new Response(JSON.stringify({ error }), { status: code, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
}
/* сравнение пароля без раннего выхода */
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
/* размер, который понимает модель: ближайший по форме кадра */
export function pickSize(size: string) {
  const m = /^(\d+)x(\d+)$/.exec(size || "");
  const r = m ? Number(m[1]) / Number(m[2]) : 1;
  return r > 1.2 ? "1536x1024" : r < 0.83 ? "1024x1536" : "1024x1024";
}
export function buildPrompt(facts: string) {
  return [
    "Turn this 3D render of a room into a realistic professional interior photograph of the same room.",
    "Keep exactly the same camera position, angle and lens, the same room shape, wall positions, doors and windows.",
    "The ceiling is a stretch ceiling: keep its outline, levels, colour and finish, and every light fixture exactly where it is in the render, with the same count and type.",
    "Do not add, move or remove anything on the ceiling. Add tasteful furniture and decor on the floor only, consistent with the room type.",
    "Photorealistic materials and light, natural shadows, no text, no watermark, no people.",
    "Facts about this room: " + facts.slice(0, 3000),
  ].join(" ");
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return fail(405, "Нужен POST");
  const key = env("OPENAI_API_KEY"), passes = env("AI_PASS").split(",").map((s: string) => s.trim()).filter(Boolean);
  if (!key || !passes.length) return fail(503, "ИИ на сервере не настроен: нет ключа или пароля");
  let fd: FormData;
  try { fd = await req.formData(); } catch { return fail(400, "Неверный запрос"); }
  const pass = String(fd.get("pass") ?? "");
  if (!passes.some((p: string) => same(p, pass))) return fail(401, "Неверный пароль");
  const img = fd.get("image");
  if (!(img instanceof Blob) || !img.size) return fail(400, "Нет кадра");
  if (img.size > MAX_IMG) return fail(413, "Кадр слишком большой");
  const facts = String(fd.get("facts") ?? "");

  const out = new FormData();
  out.append("model", env("OPENAI_IMAGE_MODEL") || "gpt-image-1");
  out.append("image", new File([img], "room.jpg", { type: img.type || "image/jpeg" }));
  out.append("prompt", buildPrompt(facts));
  out.append("size", pickSize(String(fd.get("size") ?? "")));
  out.append("quality", env("AI_QUALITY") || "medium");
  out.append("output_format", "jpeg");
  out.append("n", "1");

  let r: Response;
  try {
    r = await fetch(env("OPENAI_BASE_URL") || "https://api.openai.com/v1/images/edits", {
      method: "POST", headers: { Authorization: "Bearer " + key }, body: out,
    });
  } catch { return fail(502, "ИИ не ответил, попробуй ещё раз"); }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("openai", r.status, JSON.stringify(j).slice(0, 500));
    if (r.status === 429) return fail(429, "ИИ занят или закончились деньги на счёте OpenAI");
    if (r.status === 401) return fail(502, "Ключ OpenAI на сервере не подходит");
    if (r.status === 400 && /safety|moderation/i.test(JSON.stringify(j))) return fail(400, "ИИ отказался делать этот кадр — поверни камеру");
    return fail(502, "ИИ ответил ошибкой " + r.status);
  }
  const b64 = j?.data?.[0]?.b64_json;
  if (!b64) return fail(502, "ИИ не прислал фото");
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(bin, { status: 200, headers: { ...CORS, "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handler);
