"use client";
import { useEffect, useRef, useState } from "react";
import { Eye, Gift, Save } from "lucide-react";
import { api, Brand, Dialog, Login, Postcard } from "../shared";

async function prepare(file) {
  if (!file.type.startsWith("image/")) throw new Error("Выберите изображение.");
  if (file.size <= 4 * 1024 * 1024) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob || blob.size > 4 * 1024 * 1024)
    throw new Error("Выберите фотографию меньшего размера.");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
export default function Editor() {
  const [auth, setAuth] = useState(false),
    [busy, setBusy] = useState(false),
    [day, setDay] = useState(1),
    [days, setDays] = useState([]),
    [text, setText] = useState(""),
    [image, setImage] = useState(""),
    [file, setFile] = useState(null),
    [remove, setRemove] = useState(false),
    [preview, setPreview] = useState(false),
    [note, setNote] = useState(""),
    [dirty, setDirty] = useState(false),
    [loaded, setLoaded] = useState(false);
  const local = useRef(""),
    upload = useRef(null);
  async function load(d) {
    setLoaded(false);
    const card = await api("card", { editor: true, day: d });
    setDay(d);
    setText(card.text);
    setImage(card.image);
    setFile(null);
    setRemove(false);
    setDirty(false);
    setLoaded(true);
    if (upload.current) upload.current.value = "";
    URL.revokeObjectURL(local.current);
    local.current = "";
  }
  async function start() {
    const data = await api("status", { editor: true });
    setDays(data.days);
    await load(1);
    setAuth(true);
  }
  useEffect(() => {
    start().catch((e) => {
      if (e.status !== 401) setNote(e.message);
    });
    return () => URL.revokeObjectURL(local.current);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function switchDay(d) {
    if (dirty && !window.confirm("Перейти к другому дню без сохранения?"))
      return;
    setBusy(true);
    setNote("");
    try {
      await load(d);
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function photo(e) {
    const selected = e.target.files[0];
    if (!selected) return;
    setBusy(true);
    setNote("");
    try {
      const f = await prepare(selected);
      URL.revokeObjectURL(local.current);
      local.current = URL.createObjectURL(f);
      setFile(f);
      setImage(local.current);
      setRemove(false);
      setDirty(true);
    } catch (err) {
      setNote(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(published) {
    setBusy(true);
    setNote("");
    try {
      const form = new FormData();
      form.set("text", text);
      form.set("published", published ? "1" : "0");
      form.set("remove", remove ? "1" : "0");
      if (file) form.set("file", file);
      await api("save", { editor: true, day, method: "POST", body: form });
      await load(day);
      const data = await api("status", { editor: true });
      setDays(data.days);
      setNote(
        published
          ? "Открытка опубликована. Она доступна с " + day + " декабря."
          : "Черновик сохранён.",
      );
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="editor-head">
        <Brand />
      </header>
      <main className="editor">
        {!auth ? (
          <Login editor onSuccess={start} />
        ) : (
          <div className="workbench">
            <h1>Мастерская открыток</h1>
            <label>
              День календаря
              <select
                value={day}
                disabled={busy}
                onChange={(e) => switchDay(Number(e.target.value))}
              >
                {days.map((s, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} декабря ·{" "}
                    {s === "ready"
                      ? "опубликовано"
                      : s === "draft"
                        ? "черновик"
                        : "пусто"}
                  </option>
                ))}
              </select>
            </label>
            <fieldset disabled={busy || !loaded}>
              <label>
                Текст открытки
                <textarea
                  rows={6}
                  maxLength={12000}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              <label>
                Фотография
                <input
                  ref={upload}
                  type="file"
                  accept="image/*"
                  onChange={photo}
                />
              </label>
              {image && (
                <>
                  <img
                    className="editor-photo"
                    src={image}
                    alt="Фото открытки"
                  />
                  <button
                    className="secondary"
                    onClick={() => {
                      setImage("");
                      setFile(null);
                      setRemove(true);
                      setDirty(true);
                      upload.current.value = "";
                    }}
                  >
                    Убрать фото
                  </button>
                </>
              )}
              <div className="actions">
                <button className="secondary" onClick={() => setPreview(true)}>
                  <Eye size={16} /> Предпросмотр
                </button>
                <button className="secondary" onClick={() => save(false)}>
                  <Save size={16} /> В черновики
                </button>
                <button className="red" onClick={() => save(true)}>
                  <Gift size={16} /> Опубликовать
                </button>
              </div>
            </fieldset>
          </div>
        )}
        {note && <p role="status">{note}</p>}
        {preview && (
          <Dialog label="Предпросмотр" onClose={() => setPreview(false)}>
            <Postcard day={day} card={{ text, image }} />
          </Dialog>
        )}
      </main>
    </>
  );
}
