export const tabs = [
  ["brew", "Brew"],
  ["history", "History"],
  ["coffee", "Coffee"],
  ["tools", "Tools"],
];
export const tastes = [
  ["Acido", "sour"],
  ["Amaro", "bitter"],
  ["Equilibrato", "balanced"],
  ["Acquoso", "watery"],
  ["Astringente", "astringent"],
  ["Perfetto", "perfect"],
];
export const formatNumber = (value) =>
  new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 }).format(value);
