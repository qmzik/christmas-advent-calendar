"use client";
import { useEffect, useRef, useState } from "react";
import { RussianInput } from "./russian-input";
import { X, KeyRound, ArrowRight } from "lucide-react";

export const calendarBase = process.env.NEXT_PUBLIC_CALENDAR_BASE || "";
const apiOrigin = process.env.NEXT_PUBLIC_CALENDAR_API || "";

async function inlinePhoto(item, headers) {
  if (!item?.image?.startsWith("/api/advent?")) return;
  const response = await fetch(apiOrigin + item.image, {headers, credentials:"omit",cache:"no-store"});
  if (!response.ok) throw new Error("Не удалось загрузить фотографию.");
  const blob = await response.blob();
  item.image = await new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
export async function api(
  action,
  { editor = false, day, method = "GET", body } = {},
) {
  const q = new URLSearchParams({ action });
  if (editor) q.set("editor", "1");
  if (day) q.set("day", day);
  const role = editor ? "editor" : "reader";
  const storageKey = "advent:"+calendarBase+":"+role;
  const headers = {};
  if(apiOrigin) {
    const ticket = sessionStorage.getItem(storageKey);
    if(ticket) headers.Authorization = "Bearer "+ticket;
    if(day && !editor) {
      const grant=sessionStorage.getItem(storageKey+":street:"+Math.floor((day-1)/6));
      if(grant) headers["X-Street-Grant"]=grant;
    }
    if(!editor && action==="status") headers["X-Street-Grants"]=JSON.stringify(Array.from({length:6},(_,i)=>sessionStorage.getItem(storageKey+":street:"+i)));
  }
  const r = await fetch(apiOrigin + "/api/advent?" + q, {
    credentials: apiOrigin ? "omit" : "same-origin",
    method,
    body,
    cache: "no-store",
    headers: {...headers,...(typeof body === "string" ? { "Content-Type": "application/json" } : {})},
  });
  const result = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(
      new Error(result.error || "Не удалось выполнить запрос."),
      { status: r.status },
    );
  if(apiOrigin) {
    if(result.ticket) sessionStorage.setItem(storageKey,result.ticket);
    if(result.grant) sessionStorage.setItem(storageKey+":street:"+Math.floor((day-1)/6),result.grant);
    if(action==="card" || action==="challenge") await Promise.all([result,...(result.gifts||[])].map(item=>inlinePhoto(item,headers)));
  }
  return result;
}
export function Monogram() {
  return <span className="alena-seal" aria-hidden="true">А</span>;
}
export function Brand() {
  return (
    <a className="brand" href={calendarBase+"/"}>
      <Monogram />
      Декабрь для Алёны
    </a>
  );
}
export function Dialog({ children, onClose, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <button className="cross" onClick={onClose} aria-label="Закрыть">
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function Login({ editor = false, onSuccess }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const value = new FormData(e.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      await api("login", {
        editor,
        method: "POST",
        body: JSON.stringify({ value }),
      });
      await onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="login" onSubmit={submit}>
      <span className="ornament">
        <KeyRound />
      </span>
      <h2>{editor ? "Мастерская открыток" : "Ключ от улочки"}</h2>
      <p>
        {editor
          ? "Введите пароль редактора."
          : "Алёна, введи пароль — и добро пожаловать на твою рождественскую улочку."}
      </p>
      {editor ? (
      <label>
        Пароль
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
        />
      </label>
      ) : <RussianInput label="Пароль" name="password" type="password" autoComplete="current-password"/>}
      {error && <p role="alert">{error}</p>}
      <button className="red" disabled={busy}>
        Войти <ArrowRight size={16} />
      </button>
    </form>
  );
}
export function Postcard({ day, card }) {
  return (
    <article className="postcard">
      <div className="sparkles" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i
            key={i}
            style={{
              "--x": Math.cos((i * Math.PI) / 6) * 115 + "px",
              "--y": Math.sin((i * Math.PI) / 6) * 85 + "px",
            }}
          />
        ))}
      </div>
      <Monogram />
      <small>{day === 31 ? "ПОД НОВОГОДНЕЙ ЁЛКОЙ" : "ОТКРЫТКА ДЛЯ АЛЁНЫ"}</small>
      <h2>{day} декабря</h2>
      {card.image && (
        <img src={card.image} alt={"Фото к открытке за " + day + " декабря"} />
      )}
      <p>{card.text}</p>
      {day === 31 &&
        card.gifts?.map((gift, i) => (
          <section className="final-gift" key={gift.id}>
            <h3>Подарок {i + 1}</h3>
            {gift.image && (
              <img src={gift.image} alt={"Фото подарка " + (i + 1)} />
            )}
            <p>{gift.text}</p>
          </section>
        ))}
    </article>
  );
}
