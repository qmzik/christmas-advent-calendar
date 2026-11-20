import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { read, save, record } from "../../../lib/store";
import { calendarDay } from "../../../lib/calendar";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers });
const same = (a, b) =>
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
const password = (role) =>
  process.env[role === "editor" ? "EDITOR_PASSWORD" : "READER_PASSWORD"];
function sign(role, expiry) {
  return createHmac("sha256", process.env.SESSION_SECRET)
    .update([role, expiry, password(role)].join("|"))
    .digest("hex");
}
function signedIn(req, role) {
  if (!password(role) || !process.env.SESSION_SECRET) return false;
  const [expiry, sig] = (req.cookies.get("advent_" + role)?.value || "").split(
    ".",
  );
  return Number(expiry) > Date.now() && !!sig && same(sig, sign(role, expiry));
}
const key = (day) => "days/" + day + ".json";
const opened = (day) => "opened/" + day + ".json";
async function storePhoto(file) {
  if (file.size > 4 * 1024 * 1024)
    return json({ error: "Выберите фото до 4 МБ." }, 400);
  let bytes;
  try {
    bytes = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 45000000,
    })
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return json({ error: "Не удалось прочитать изображение." }, 400);
  }
  const image =
    "images/" + createHash("sha256").update(bytes).digest("hex") + ".webp";
  await save(image, bytes, "image/webp");
  return image;
}
function publicCard(card, day, admin) {
  return {
    ...(day === 31
      ? {
          gifts: (card?.gifts || []).map(({ id, text, image }) => ({
            id,
            text,
            image: image
              ? "/api/advent?action=image&day=31&gift=" +
                id +
                (admin ? "&editor=1" : "")
              : "",
            ...(admin ? { photoKey: image } : {}),
          })),
        }
      : {}),
    text: card?.text || "",
    image: card?.image
      ? "/api/advent?action=image&day=" +
        day +
        (admin ? "&editor=1" : "") +
        "&v=" +
        card.image.slice(7, 19)
      : "",
    published: !!card?.published,
  };
}
async function handle(req, post) {
  const p = req.nextUrl.searchParams,
    action = p.get("action"),
    day = Number(p.get("day"));
  const editor = p.get("editor") === "1",
    role = editor ? "editor" : "reader";
  if (
    post &&
    req.headers.get("origin") &&
    new URL(req.headers.get("origin")).host !== req.headers.get("host")
  )
    return json({}, 403);
  if (action === "login" && post) {
    if (!password(role) || !process.env.SESSION_SECRET)
      return json({ error: "Вход пока не настроен." }, 503);
    const { value } = await req.json();
    if (typeof value !== "string" || !same(value, password(role)))
      return json({ error: "Пароль не подошёл. Попробуй ещё раз." }, 401);
    const expiry = Date.now() + 60 * 86400000;
    const res = json({ ok: true });
    res.cookies.set("advent_" + role, expiry + "." + sign(role, expiry), {
      httpOnly: true,
      sameSite: "strict",
      secure: !!process.env.VERCEL || req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 86400,
    });
    return res;
  }
  if (!signedIn(req, role)) return json({ error: "Введите пароль." }, 401);
  const today = calendarDay();
  if (action === "status" && !post) {
    const days = await Promise.all(
      Array.from({ length: 31 }, async (_, i) => {
        const d = i + 1;
        if (!editor && d > today) return "locked";
        const card = await record(key(d));
        if (!card?.published) return editor && card ? "draft" : "waiting";
        return !editor && (await record(opened(d))) ? "opened" : "ready";
      }),
    );
    return json({ today, days });
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) return json({}, 400);
  if (!editor && day > today) return json({}, 404);
  const card = await record(key(day));
  if (editor && day === 31 && post && action === "upload") {
    const file = (await req.formData()).get("file");
    if (!file || typeof file === "string" || !file.size)
      return json({ error: "Выберите фото." }, 400);
    const image = await storePhoto(file);
    return typeof image === "string" ? json({ image }) : image;
  }
  if (editor && day === 31 && post && action === "save") {
    const { gifts, published } = await req.json();
    if (!Array.isArray(gifts) || typeof published !== "boolean")
      return json({}, 400);
    const ids = new Set();
    for (const gift of gifts) {
      if (
        !gift ||
        typeof gift.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(gift.id) ||
        ids.has(gift.id) ||
        typeof gift.text !== "string" ||
        gift.text.length > 12000 ||
        !(
          gift.image === null ||
          (typeof gift.image === "string" &&
            /^images\/[a-f0-9]{64}\.webp$/.test(gift.image))
        )
      )
        return json({ error: "Проверьте данные подарка." }, 400);
      ids.add(gift.id);
    }
    if (
      published &&
      (!gifts.length || gifts.some((g) => !g.text.trim() && !g.image))
    )
      return json({ error: "Добавьте текст или фото в каждый подарок." }, 400);
    await save(
      key(day),
      JSON.stringify({
        published,
        gifts: gifts.map(({ id, text, image }) => ({
          id,
          text: text.trim(),
          image,
        })),
      }),
    );
    return json({ ok: true });
  }
  if (editor && action === "save" && post) {
    const form = await req.formData();
    const text = String(form.get("text") || "").trim(),
      published = form.get("published") === "1";
    if (text.length > 12000)
      return json({ error: "Максимум 12 000 символов." }, 400);
    let image = form.get("remove") === "1" ? null : card?.image || null;
    const file = form.get("file");
    if (file && typeof file !== "string" && file.size) {
      image = await storePhoto(file);
      if (typeof image !== "string") return image;
    }
    if (published && !text && !image)
      return json({ error: "Добавьте текст или фотографию." }, 400);
    await save(key(day), JSON.stringify({ text, image, published }));
    return json({ ok: true });
  }
  if (!editor && !card?.published) return json({}, 404);
  if (action === "image" && !post) {
    const photo =
      day === 31
        ? card?.gifts?.find((g) => g.id === p.get("gift"))?.image
        : card?.image;
    if (!photo) return json({}, 404);
    const data = await read(photo);
    return data
      ? new Response(data, {
          headers: { ...headers, "Content-Type": "image/webp" },
        })
      : json({}, 404);
  }
  if (action === "card" && (editor ? !post : post)) {
    if (!editor) await save(opened(day), "true");
    return json(publicCard(card, day, editor));
  }
  return json({}, 404);
}
async function serve(req, post) {
  try {
    return await handle(req, post);
  } catch {
    return json(
      { error: "Не удалось загрузить данные. Попробуйте ещё раз." },
      503,
    );
  }
}
export const GET = (req) => serve(req, false);
export const POST = (req) => serve(req, true);
