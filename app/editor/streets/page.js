"use client";
import { useEffect, useRef, useState } from "react";
import { calendarBase, api, Brand, Login } from "../../shared";
import { sections } from "../../../lib/streets";
import { prepare } from "../../../lib/prepare-photo";
export default function StreetEditor() {
  const [day, setDay] = useState(1),
    [auth, setAuth] = useState(false),
    [task, setTask] = useState(null),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [changed, setChanged] = useState(false),
    [preview, setPreview] = useState("");
  const formRef = useRef(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (!changed) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);
  async function load(d) {
    const data = await api("challenge", { editor: true, day: d });
    setTask({ ...data, loadId: crypto.randomUUID() });
    setDay(d);
    setAuth(true);
    setChanged(false);
    setPreview("");
  }
  useEffect(() => {
    load(1).catch((e) => {
      if (e.status !== 401) setNote(e.message);
    });
  }, []);
  async function select(d) {
    if (changed && !window.confirm("Перейти без сохранения задания?")) return;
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
  async function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setNote("");
    try {
      const file = form.get("file");
      if (file?.size) form.set("file", await prepare(file));
      await api("challenge-save", {
        editor: true,
        day,
        method: "POST",
        body: form,
      });
      formRef.current.reset();
      await load(day);
      setNote("Задание и настройки пароля сохранены.");
    } catch (err) {
      setNote(err.message);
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
          <Login editor onSuccess={() => load(1)} />
        ) : (
          <div className="workbench">
            <a
              href={calendarBase+"/editor/"}
              className="challenge-link"
              onClick={(e) => {
                if (
                  changed &&
                  !window.confirm("Перейти без сохранения задания?")
                )
                  e.preventDefault();
              }}
            >
              ← К открыткам
            </a>
            <h1>Пароли и задания улочек</h1>
            <label>
              Улочка
              <select
                value={day}
                disabled={busy}
                onChange={(e) => select(Number(e.target.value))}
              >
                {sections.map((name, i) => (
                  <option key={name} value={i * 6 + 1}>
                    {name} · {i === 5 ? "31" : i * 6 + 1 + "–" + (i * 6 + 6)}{" "}
                    декабря
                  </option>
                ))}
              </select>
            </label>
            <form
              key={task.loadId}
              ref={formRef}
              onSubmit={save}
              onChange={() => setChanged(true)}
            >
              <fieldset disabled={busy}>
                <label>
                  <input
                    name="enabled"
                    type="checkbox"
                    value="1"
                    defaultChecked={task.enabled}
                  />{" "}
                  Запрашивать пароль улочки
                </label>
                <label>
                  {task.enabled ? "Новый пароль" : "Пароль улочки"}
                  <input
                    className="answer-input"
                    name="answer"
                    maxLength={200}
                    autoComplete="off"
                    placeholder={
                      task.enabled
                        ? "Оставьте пустым, чтобы сохранить текущий пароль"
                        : ""
                    }
                  />
                </label>
                <label>
                  Задание для получения пароля
                  <textarea
                    name="text"
                    defaultValue={task.text}
                    maxLength={12000}
                    rows={5}
                  />
                </label>
                <label>
                  Картинка к заданию
                  <input
                    name="file"
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setPreview(
                        e.target.files[0]
                          ? URL.createObjectURL(e.target.files[0])
                          : "",
                      )
                    }
                  />
                </label>
                {(preview || task.image) && (
                  <img
                    className="editor-photo"
                    src={preview || task.image}
                    alt="Картинка к заданию"
                  />
                )}
                {task.image && !preview && (
                  <label>
                    <input type="checkbox" name="remove" value="1" /> Убрать
                    картинку
                  </label>
                )}
                <div className="actions">
                  <button className="red">Сохранить задание</button>
                </div>
              </fieldset>
            </form>
          </div>
        )}
        {note && <p role="status">{note}</p>}
      </main>
    </>
  );
}
