import "./style.css";
export const metadata = {
  title: "Декабрь для Алёны · Адвент-календарь",
  description: "Личный адвент-календарь для Алёны с 31 новогодним сюрпризом",
  robots: { index: false, follow: false },
};
export default function Layout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
