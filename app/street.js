"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDown,
  CalendarDays,
  ChevronRight,
  Gift,
  Heart,
  House,
  LockKeyhole,
  Snowflake,
  Sparkles,
  Star,
  TreePine,
  Check,
} from "lucide-react";
import { api, Brand, Monogram, Dialog, Login, Postcard } from "./shared";
import { homes, sections, sectionOf, firstDayOfSection } from "../lib/streets";
import { Challenge } from "./challenge";
const charms = [TreePine, Star, Gift, Snowflake, Heart, Sparkles];
const locked = Array(31).fill("locked");
function FrostedStreet({
  sealed,
  name,
  day,
  onEnter,
  finale = false,
  children,
}) {
  return (
    <div
      className={
        "frost-frame" +
        (sealed ? " is-frosted" : "") +
        (finale ? " frost-finale" : "")
      }
    >
      <div
        className="frost-scene"
        inert={sealed}
        aria-hidden={sealed || undefined}
      >
        {children}
      </div>
      {sealed && (
        <button
          className="frost-gate"
          onClick={onEnter}
          aria-label={name + " — ввести пароль"}
          id={"gate-" + sectionOf(day)}
        >
          <span className="frost-medallion">
            <LockKeyhole size={20} />
          </span>
          <span className="frost-name">{name}</span>
          <span className="frost-action">
            Ввести пароль <ChevronRight size={14} />
          </span>
        </button>
      )}
    </div>
  );
}
export default function Street() {
  const [status, setStatus] = useState({ days: locked, today: 0 }),
    [auth, setAuth] = useState(false),
    [modal, setModal] = useState(""),
    [day, setDay] = useState(1),
    [card, setCard] = useState(null),
    [filter, setFilter] = useState("all"),
    [motion, setMotion] = useState(true),
    [error, setError] = useState("");
  const busy = useRef(false);
  const enterAfterLogin = useRef(false);
  useEffect(() => {
    if(auth && !modal && enterAfterLogin.current) {
      enterAfterLogin.current=false;
      const street=document.getElementById("street");
      street.focus({preventScroll:true});
      street.scrollIntoView();
    }
  }, [auth,modal]);
  async function refresh() {
    try {
      const data = await api("status");
      setStatus(data);
      setAuth(true);
      return data;
    } catch (e) {
      if (e.status !== 401) throw e;
      setAuth(false);
      setCard(null);
      setModal(current => current === "login" ? current : "");
      setStatus({ days: locked, today: 0 });
      return false;
    }
  }
  useEffect(() => {
    setMotion(localStorage.getItem("snow") !== "off");
    const check = () => refresh().catch((e) => setError(e.message));
    // Recheck on return and at the calendar's midnight, rather than every minute.
    let timer;
    function scheduleMidnight() {
      clearTimeout(timer);
      const clock = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Yekaterinburg", hourCycle: "h23",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).format(new Date()).split(":").map(Number);
      const secondsLeft = 86400 - clock[0] * 3600 - clock[1] * 60 - clock[2];
      timer = setTimeout(() => {
        if (!document.hidden) check();
        scheduleMidnight();
      }, secondsLeft * 1000 + 100);
    }
    function onVisible() {
      if (!document.hidden) {
        check();
        scheduleMidnight();
      }
    }
    check();
    scheduleMidnight();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  async function choose(d, s) {
    if (busy.current) return;
    setDay(d);
    setCard(null);
    busy.current = true;
    try {
      // An editor can publish a waiting card while this tab stays open.
      const current = s === "waiting" ? await refresh() : status;
      if (!current) { setModal("login"); return; }
      if (current.gates?.[sectionOf(d)]) { setModal("challenge"); return; }
      const state = current.days[d - 1];
      if (!["ready", "opened"].includes(state)) { setModal(state); return; }
      setCard(await api("card", { day: d, method: "POST" }));
      setModal("card");
      setStatus(previous => ({
        ...previous, days: previous.days.map((value, i) => i === d - 1 ? "opened" : value),
      }));
    } catch (e) {
      setError(e.message);
    } finally {
      busy.current = false;
    }
  }
  function jump() {
    if(!auth){setModal("login");return;}
    document.getElementById("street").scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    if (auth && status.today) {
      setFilter("all");
      setTimeout(
        () =>
          document
            .getElementById(
              status.gates?.[sectionOf(status.today)]
                ? "gate-" + sectionOf(status.today)
                : "day-" + status.today,
            )
            ?.focus({ preventScroll: false }),
        350,
      );
    }
  }
  const opened = status.days.filter((s) => s === "opened").length;
  return (
    <main className={motion ? "" : "quiet"}>
      <div className="night">
        <div className="night-art" />
        <div className="snow" aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 101) + "%",
                animationDelay: -(i % 13) + "s",
                animationDuration: 8 + (i % 9) + "s",
              }}
            />
          ))}
        </div>
        <header>
          <Brand />
          <nav>
            {auth && <><a href="#street">Календарь</a><span /></>}
            <button
              className="snow-switch"
              onClick={() => {
                localStorage.setItem("snow", motion ? "off" : "on");
                setMotion(!motion);
              }}
              aria-pressed={motion}
              aria-label="Анимация снега"
            >
              <Snowflake size={17} />
              <span>Снег {motion ? "вкл." : "выкл."}</span>
            </button>
          </nav>
        </header>
        <div className="lights" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i
              key={i}
              style={{
                animationDelay: (i % 4) * -0.6 + "s",
                marginTop: Math.sin((i / 13) * Math.PI) * 24 + "px",
              }}
            />
          ))}
        </div>
        <section className="hero">
          <div className="dedication">
            <div className="letter-head"><span>ДЕКАБРЬ · 2026</span><Monogram /></div>
            <h1>Моя любимая<br/><em>Алёна,</em></h1>
            <p>Я приготовил для тебя 31 сюрприз.<br/>Открывай по одному каждый день.</p>
          <button className="red" onClick={jump}>
            <Gift size={18} />
            {!auth ? "Открыть календарь" : status.today ? "К сегодняшнему окошку" : "К окошкам"}
            <ArrowDown size={16} />
          </button>
          </div>
        </section>
      </div>
      {auth && <section id="street" className="street" tabIndex={-1} aria-label="Рождественская улочка">
        <div className="street-title">
          <div>
            <div className="eyebrow green">
              <span /> 1 — 31 ДЕКАБРЯ
            </div>
            <h2>Рождественская улочка</h2>
          </div>
          <div className="progress">
            <Gift size={21} />
            <div>
              Открыто <strong>{opened} из 31</strong>
              <div className="track">
                <i style={{ width: (opened / 31) * 100 + "%" }} />
              </div>
            </div>
          </div>
        </div>
        <div className="filters" aria-label="Фильтр окошек">
          {[
            ["all", "Все окошки", CalendarDays],
            ["ready", "Доступные", Sparkles],
            ["opened", "Открытые", Heart],
          ].map(([k, label, Icon]) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={filter === k ? "active" : ""}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() =>
                refresh()
                  .then(() => setError(""))
                  .catch((e) => setError(e.message))
              }
            >
              Повторить
            </button>
          </p>
        )}
        {homes.map((home, h) => {
          const row = status.days.slice(h * 6, h * 6 + 6);
          if (filter !== "all" && !row.includes(filter)) return null;
          return (
            <section key={home} className="house-group">
              <div className="house-label">
                <House size={15} />
                {home}
              </div>
              <FrostedStreet
                sealed={!auth || !!status.gates?.[h]}
                name={home}
                day={firstDayOfSection(h)}
                onEnter={() => choose(firstDayOfSection(h), "challenge")}
              >
                <div className="windows">
                  {row.map((s, j) => {
                    const i = h * 6 + j;
                    if (filter !== "all" && filter !== s) return null;
                    const Icon = charms[i % 6];
                    return (
                      <button
                        className={
                          "window tint" +
                          ((i + h) % 6) +
                          " " +
                          s +
                          (auth && i + 1 === status.today ? " today" : "")
                        }
                        id={"day-" + (i + 1)}
                        key={i}
                        onClick={() => choose(i + 1, s)}
                        aria-label={
                          i +
                          1 +
                          " декабря, " +
                          homes[Math.floor(i / 6)] +
                          ", " +
                          {
                            challenge: "нужен пароль улочки",
                            locked: "закрыто",
                            opened: "открыто",
                            ready: "доступно",
                            waiting: "сюрприз готовится",
                          }[s]
                        }
                      >
                        <div className="window-border" />
                        <div className="trim" aria-hidden="true">
                          ✧ ─ ❄ ─ ✧
                        </div>
                        <div className="pane">
                          <Icon className="charm" size={20} />
                          <strong>{String(i + 1).padStart(2, "0")}</strong>
                          <small>ДЕКАБРЯ</small>
                        </div>
                        <div className="sill">
                          {s === "opened" ? (
                            <Check size={13} />
                          ) : s === "ready" ? (
                            <Gift size={13} />
                          ) : (
                            <LockKeyhole size={12} />
                          )}
                        </div>
                        {s === "waiting" && (
                          <span className="waiting-note">
                            Сюрприз готовится
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </FrostedStreet>
            </section>
          );
        })}
        {(filter === "all" || status.days[30] === filter) && (
          <FrostedStreet
            sealed={!auth || !!status.gates?.[5]}
            name={sections[5]}
            day={31}
            finale
            onEnter={() => choose(31, status.days[30])}
          >
            <button
              id="day-31"
              className={"final-window " + status.days[30]}
              onClick={() => choose(31, status.days[30])}
            >
              <span className="final-date">
                31<small>ДЕКАБРЯ</small>
              </span>
              <span className="final-title">
                Под новогодней ёлкой
                <small>
                  {
                    {
                      challenge: "Задание на пароль",
                      locked: status.gates?.[5]
                        ? "Задание на пароль"
                        : "Откроется 31 декабря",
                      waiting: "Сюрпризы готовятся",
                      ready: "Открыть подарки",
                      opened: "Посмотреть подарки",
                    }[status.days[30]]
                  }
                </small>
              </span>
              <Gift className="final-present" aria-hidden="true" />
            </button>
          </FrostedStreet>
        )}
        {filter !== "all" && !status.days.includes(filter) && (
          <p className="empty">
            {filter === "opened"
              ? "Здесь появятся твои открытые окошки."
              : "Пока нет новых окошек."}
          </p>
        )}
      </section>}
      <footer>
        <Brand />
        <span>
          1–31 декабря 2026 <Star size={12} />
        </span>
      </footer>
      {modal && (
        <Dialog
          label={modal === "login" ? "Вход" : "Окошко дня"}
          onClose={() => setModal("")}
        >
          {modal === "login" ? (
            <Login
              onSuccess={async () => {
                if(await refresh()){
                  enterAfterLogin.current=true;
                  setModal("");
                }
              }}
            />
          ) : modal === "challenge" ? (
            <Challenge
              today={status.today}
              day={day}
              name={sections[sectionOf(day)]}
              onUnlock={async () => {
                const data = await api("status");
                setStatus(data);
                setModal("");
                requestAnimationFrame(() =>
                  document
                    .getElementById("day-" + day)
                    ?.focus({ preventScroll: true }),
                );
              }}
            />
          ) : modal === "card" && card ? (
            <Postcard day={day} card={card} />
          ) : (
            <div className="notice">
              <span className="ornament">
                {modal === "locked" ? <LockKeyhole /> : <House />}
              </span>
              <h2>{day} декабря</h2>
              <p>
                {modal === "locked"
                  ? "Это окошко откроется " + day + " декабря."
                  : "Сюрприз готовится. Загляни чуть позже."}
              </p>
              <button className="red" onClick={() => setModal("")}>
                На улочку <ChevronRight size={16} />
              </button>
            </div>
          )}
        </Dialog>
      )}
    </main>
  );
}
