export const homes = [
  "Домик у ёлки",
  "Пряничная лавка",
  "Дом фонарщика",
  "Рождественская почта",
  "Звёздный дом",
];
export const sections = [...homes, "Под новогодней ёлкой"];
export const sectionOf = (day) => Math.floor((day - 1) / 6);
export const firstDayOfSection = (index) => index * 6 + 1;
