"use client";
import { useEffect, useState } from "react";
import { RussianInput } from "./russian-input";
import { api } from "./shared";
export function Challenge({ day, today, name, onUnlock }) {
  const [task, setTask] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api("challenge", { day })
      .then((v) => {
        if (active) setTask(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [day, today]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const answer = new FormData(e.currentTarget).get("answer");
    try {
      await api("challenge-unlock", {
        day,
        method: "POST",
        body: JSON.stringify({ answer }),
      });
      await onUnlock();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="login challenge-form" onSubmit={submit}>
      <h2>{name}</h2>
      {!task && !error && <p>Загружаем задание…</p>}
      {task && (
        <>
          <p>{task.opensOn ? "Задание появится " + task.opensOn + " декабря." : task.text || "Введи пароль этой улочки."}</p>
          {task.image && <img src={task.image} alt="Иллюстрация к заданию" />}
          <RussianInput
            label="Пароль улочки"
            name="answer"
            maxLength={200}
            autoComplete="off"
          />
          <button disabled={busy} className="red">
            Открыть улочку
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
