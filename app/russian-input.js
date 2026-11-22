"use client";
import { useId, useRef, useState } from "react";

export function RussianInput({ label, ...props }) {
  const [open, setOpen] = useState(false);
  const [upper, setUpper] = useState(false);
  const input = useRef(null);
  const panel = useId();
  function insert(letter) {
    const el = input.current;
    let start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    if (letter === null && start === end) start = Math.max(0, start - 1);
    const value = letter ?? "";
    if (
      el.maxLength >= 0 &&
      el.value.length - (end - start) + value.length > el.maxLength
    )
      return;
    el.setRangeText(value, start, end, "end");
    el.focus({ preventScroll: true });
  }
  return (
    <>
      <label>
        {label}
        <input
          ref={input}
          required
          {...props}
          lang="ru"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode={open ? "none" : "text"}
        />
      </label>
      <button
        type="button"
        className="keyboard-toggle"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => {
          input.current.blur();
          setOpen(!open);
        }}
      >
        {open ? "Скрыть клавиатуру" : "Русская клавиатура"}
      </button>
      <div
        id={panel}
        hidden={!open}
        className="ru-keys"
        role="group"
        aria-label="Русская клавиатура"
      >
        {Array.from("абвгдеёжзийклмнопрстуфхцчшщъыьэюя", (ch) => {
          const letter = upper ? ch.toUpperCase() : ch;
          return (
            <button key={ch} type="button" onClick={() => insert(letter)}>
              {letter}
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Заглавные буквы"
          aria-pressed={upper}
          onClick={() => setUpper(!upper)}
        >
          ⇧
        </button>
        <button
          type="button"
          aria-label="Удалить букву"
          onClick={() => insert(null)}
        >
          ⌫
        </button>
        <button type="button" className="space-key" onClick={() => insert(" ")}>
          Пробел
        </button>
      </div>
    </>
  );
}
