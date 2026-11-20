export function calendarDay(now = new Date()) {
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Yekaterinburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  if (date < "2026-12-01") return 0;
  if (date > "2026-12-31") return 31;
  return Number(date.slice(-2));
}
