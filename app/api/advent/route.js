import {
  randomUUID,
  createHmac,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { read, save, record } from "../../../lib/store";
import { calendarDay } from "../../../lib/calendar";

import { sections, sectionOf, firstDayOfSection } from "../../../lib/streets";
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
// Set this only after the destination Pages account has been verified.
function fromPages(req) {
  return !!process.env.CALENDAR_PAGES_ORIGIN && req.headers.get("origin") === process.env.CALENDAR_PAGES_ORIGIN;
}
function signedIn(req, role) {
  if (!password(role) || !process.env.SESSION_SECRET) return false;
  const ticket = fromPages(req) ? req.headers.get("authorization")?.replace(/^Bearer /,"") : req.cookies.get("advent_" + role)?.value;
  const [expiry, sig] = (ticket || "").split(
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
const gateKey = (index) => "street-gates/" + index + ".json";
function mac(...parts) {
  return createHmac("sha256", process.env.SESSION_SECRET)
    .update(JSON.stringify(parts))
    .digest("hex");
}
const normalizeAnswer = (value) =>
  value.normalize("NFC").trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
function needsAnswer(req, index, gate) {
  let grant = req.cookies.get("street_" + index)?.value;
  if (fromPages(req)) {
    const grants = req.headers.get("x-street-grants");
    grant = grants ? JSON.parse(grants)?.[index] : req.headers.get("x-street-grant");
  }
  return (
    !!gate?.digest &&
    !same(
      typeof grant === "string" ? grant : "",
      mac("grant", index, gate.digest),
    )
  );
}
async function challengeRequest(req, action, post, editor, day, gate) {
  const index = sectionOf(day);
  const photoUrl = gate?.image
    ? "/api/advent?action=challenge-image&day=" +
      day +
      (editor ? "&editor=1" : "") +
      "&v=" +
      gate.image.slice(7, 19)
    : "";
  if (action === "challenge" && !post)
    return json({
      text: gate?.text || "",
      image: photoUrl,
      enabled: !!gate?.digest,
    });
  if (action === "challenge-image" && !post && gate?.image) {
    const bytes = await read(gate.image);
    return bytes
      ? new Response(bytes, {
          headers: { ...headers, "Content-Type": "image/webp" },
        })
      : json({}, 404);
  }
  if (action === "challenge-save" && editor && post) {
    const form = await req.formData(),
      answer = String(form.get("answer") || "").trim(),
      text = String(form.get("text") || "").trim();
    const enabled = form.get("enabled") === "1";
    if (
      text.length > 12000 ||
      answer.length > 200 ||
      (enabled && !gate?.digest && !answer)
    )
      return json(
        {
          error: "Укажите пароль до 200 символов и задание до 12 000 символов.",
        },
        400,
      );
    let image = form.get("remove") === "1" ? null : gate?.image || null;
    const file = form.get("file");
    if (file && typeof file !== "string" && file.size) {
      image = await storePhoto(file);
      if (typeof image !== "string") return image;
    }
    const salt = answer ? randomUUID() : gate?.salt || null;
    const digest = enabled
      ? answer
        ? mac("answer", index, salt, normalizeAnswer(answer))
        : gate.digest
      : null;
    await save(gateKey(index), JSON.stringify({ text, image, salt, digest }));
    return json({ ok: true });
  }
  if (action === "challenge-unlock" && post && !editor) {
    const { answer } = await req.json();
    if (!gate?.digest) return json({ ok: true });
    if (
      typeof answer !== "string" ||
      answer.length > 200 ||
      !same(
        mac("answer", index, gate.salt, normalizeAnswer(answer)),
        gate.digest,
      )
    )
      return json({ error: "Пароль не подошёл. Попробуй ещё раз." }, 403);
    const res = json(fromPages(req) ? {ok:true,grant:mac("grant",index,gate.digest)} : {ok:true});
    res.cookies.set("street_" + index, mac("grant", index, gate.digest), {
      httpOnly: true,
      sameSite: "strict",
      secure: !!process.env.VERCEL || req.nextUrl.protocol === "https:",
      maxAge: 60 * 86400,
      path: "/",
    });
    return res;
  }
  return json({}, 404);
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
    !fromPages(req) &&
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
    const res = json(fromPages(req) ? {ok:true,ticket:expiry+"."+sign(role,expiry)} : {ok:true});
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
    const gates = editor
      ? []
      : await Promise.all(
          sections.map(async (_, index) =>
            needsAnswer(req, index, await record(gateKey(index))),
          ),
        );
    const days = await Promise.all(
      Array.from({ length: 31 }, async (_, i) => {
        const d = i + 1;
        if (!editor && d > today) return "locked";
        if (!editor && gates[sectionOf(d)]) return "challenge";
        const card = await record(key(d));
        if (!card?.published) return editor && card ? "draft" : "waiting";
        return !editor && (await record(opened(d))) ? "opened" : "ready";
      }),
    );
    return json({ today, days, gates });
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) return json({}, 400);
  const index = sectionOf(day);
  if (action?.startsWith("challenge")) {
    const opensOn = firstDayOfSection(index);
    if (!editor && today < opensOn && !post) {
      if (action === "challenge") return json({ opensOn });
      if (action === "challenge-image") return json({}, 404);
    }
    return challengeRequest(
      req,
      action,
      post,
      editor,
      day,
      await record(gateKey(index)),
    );
  }
  if (!editor && needsAnswer(req, index, await record(gateKey(index))))
    return json({ error: "Введите пароль улочки." }, 403);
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
export const GET = async (req) => cors(req,await serve(req,false));
export const POST = async (req) => cors(req,await serve(req,true));

function cors(req,response) {
  if(fromPages(req)) {
    response.headers.set("Access-Control-Allow-Origin",process.env.CALENDAR_PAGES_ORIGIN);
    response.headers.set("Vary","Origin");
    response.headers.set("Access-Control-Allow-Methods","GET, POST, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers","Authorization, Content-Type, X-Street-Grant, X-Street-Grants");
  }
  return response;
}
export function OPTIONS(req) {return cors(req,new Response(null,{status:fromPages(req)?204:403}));}
