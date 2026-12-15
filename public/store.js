const KEY = "espresso-lab-v1";
const roasts = ["Chiara", "Media", "Scura", "Sconosciuta"];
const tastes = [
  "Acido",
  "Amaro",
  "Equilibrato",
  "Acquoso",
  "Astringente",
  "Perfetto",
];
export const initialState = () => ({
  coffees: [
    { id: crypto.randomUUID(), name: "Il mio caffè", roast: "Sconosciuta" },
  ],
  activeId: null,
  shots: [],
  settings: { diameter: 58, basket: 18, theme: "system" },
});
export function validate(state) {
  const fail = () => {
    throw new Error("Dati non validi: nessuna modifica salvata.");
  };
  if (
    !state ||
    !Array.isArray(state.coffees) ||
    !state.coffees.length ||
    !Array.isArray(state.shots) ||
    !state.settings
  )
    fail();
  const ids = new Set();
  for (const c of state.coffees) {
    if (
      !c ||
      typeof c.id !== "string" ||
      !c.id ||
      ids.has(c.id) ||
      typeof c.name !== "string" ||
      !c.name.trim() ||
      !roasts.includes(c.roast)
    )
      fail();
    if (
      c.photo !== undefined &&
      (typeof c.photo !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,/.test(c.photo))
    )
      fail();
    if (
      c.recipe !== undefined &&
      (!c.recipe ||
        !Number.isFinite(c.recipe.dose) ||
        c.recipe.dose <= 0 ||
        !Number.isFinite(c.recipe.out) ||
        c.recipe.out <= 0)
    )
      fail();
    ids.add(c.id);
  }
  if (!ids.has(state.activeId)) fail();
  const shotIds = new Set();
  for (const s of state.shots) {
    if (
      !s ||
      typeof s.id !== "string" ||
      !s.id ||
      shotIds.has(s.id) ||
      !ids.has(s.coffeeId) ||
      typeof s.date !== "string" ||
      !Number.isFinite(Date.parse(s.date)) ||
      typeof s.grind !== "string" ||
      !s.grind.trim() ||
      !Number.isFinite(s.time) ||
      s.time <= 0 ||
      !Number.isFinite(s.dose) ||
      s.dose <= 0 ||
      !(s.out === null || (Number.isFinite(s.out) && s.out > 0)) ||
      !tastes.includes(s.taste) ||
      typeof s.note !== "string"
    )
      fail();
    shotIds.add(s.id);
  }
  const { diameter, basket, theme } = state.settings;
  if (
    !Number.isFinite(diameter) ||
    diameter <= 0 ||
    !Number.isFinite(basket) ||
    basket <= 0 ||
    !["system", "light", "dark"].includes(theme)
  )
    fail();
  return state;
}
export function load() {
  const raw = localStorage.getItem(KEY);
  if (raw === null) {
    const state = initialState();
    state.activeId = state.coffees[0].id;
    return state;
  }
  try {
    return validate(JSON.parse(raw));
  } catch (error) {
    throw new Error(
      "Impossibile leggere i dati salvati. I dati originali sono conservati.",
      { cause: error },
    );
  }
}
export function persist(state) {
  validate(state);
  localStorage.setItem(KEY, JSON.stringify(state));
}
export function exportJSON(state) {
  return JSON.stringify(validate(state), null, 2);
}
export function importJSON(text) {
  return validate(JSON.parse(text));
}
const columns = [
  "tipo",
  "id",
  "nome",
  "tostatura",
  "foto",
  "ricetta_dose",
  "ricetta_out",
  "attivo",
  "diametro",
  "cestello",
  "tema",
  "caffe_id",
  "data",
  "macinatura",
  "tempo",
  "dose",
  "bevanda",
  "gusto",
  "nota",
];
const safeCell = (value) => {
  const s = String(value ?? "");
  return /^[\s]*[=+@\-']/.test(s) || /^[\t\r]/.test(s) ? "'" + s : s;
};
const unsafeCell = (s) =>
  s.startsWith("'") &&
  (/^[\s]*[=+@\-']/.test(s.slice(1)) || /^[\t\r]/.test(s.slice(1)))
    ? s.slice(1)
    : s;
export function exportCSV(state) {
  validate(state);
  const rows = [
    columns,
    [
      "impostazioni",
      "",
      "",
      "",
      "",
      "",
      "",
      state.activeId,
      state.settings.diameter,
      state.settings.basket,
      state.settings.theme,
    ],
    ...state.coffees.map((c) => [
      "caffe",
      c.id,
      c.name,
      c.roast,
      c.photo ?? "",
      c.recipe?.dose ?? "",
      c.recipe?.out ?? "",
    ]),
    ...state.shots.map((s) => [
      "estrazione",
      s.id,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      s.coffeeId,
      s.date,
      s.grind,
      s.time,
      s.dose,
      s.out ?? "",
      s.taste,
      s.note,
    ]),
  ];
  return rows
    .map((row, i) =>
      columns
        .map(
          (_, n) =>
            `"${(i ? safeCell(row[n]) : row[n]).replaceAll('"', '""')}"`,
        )
        .join(","),
    )
    .join("\r\n");
}
export function importCSV(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else field += ch;
    } else if (ch === '"' && field === "" && !closed) quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
      closed = false;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      closed = false;
      if (ch === "\r" && text[i + 1] === "\n") i++;
    } else if (closed || ch === '"') throw new Error("CSV non valido");
    else field += ch;
  }
  if (quoted) throw new Error("CSV non valido");
  if (row.length || field || closed) {
    row.push(field);
    rows.push(row);
  }
  if (rows.shift()?.join(",") !== columns.join(","))
    throw new Error("Intestazione CSV non valida");
  const state = { coffees: [], shots: [] };
  let metadata = false;
  for (const raw of rows) {
    if (raw.length !== columns.length) throw new Error("Riga CSV non valida");
    const r = raw.map(unsafeCell);
    if (r[0] === "impostazioni" && !metadata) {
      state.activeId = r[7];
      state.settings = {
        diameter: Number(r[8]),
        basket: Number(r[9]),
        theme: r[10],
      };
      metadata = true;
    } else if (r[0] === "caffe") {
      const c = { id: r[1], name: r[2], roast: r[3] };
      if (r[4]) c.photo = r[4];
      if (r[5] || r[6]) c.recipe = { dose: Number(r[5]), out: Number(r[6]) };
      state.coffees.push(c);
    } else if (r[0] === "estrazione")
      state.shots.push({
        id: r[1],
        coffeeId: r[11],
        date: r[12],
        grind: r[13],
        time: Number(r[14]),
        dose: Number(r[15]),
        out: r[16] === "" ? null : Number(r[16]),
        taste: r[17],
        note: r[18],
      });
    else throw new Error("Riga CSV non riconosciuta");
  }
  return validate(state);
}
