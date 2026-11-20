import "./style.css";
export const metadata = {
  title: "Декабрь для тебя · Адвент-календарь",
  description: "Тридцать окошек нашей рождественской улочки",
  robots: { index: false, follow: false },
};
export default function Layout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
