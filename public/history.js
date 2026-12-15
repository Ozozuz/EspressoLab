import { rangeChart } from "./guide.js";
import { formatNumber as n } from "./it.js";
import { esc } from "./ui.js";
import { favorite, insights } from "./engine.js";

const date = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "Data non disponibile"
    : d.toLocaleString("it-IT", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
};
const ratio = (s) => (s.out > 0 && s.dose > 0 ? `1:${n(s.out / s.dose)}` : "—");
const detail = (s) =>
  `${n(s.dose)} g nel filtro · ${s.out ? `${n(s.out)} g in tazza` : "resa non registrata"} · ${n(s.time)} s · Macinatura ${esc(s.grind)}`;
function chart(shots, mode, point) {
  const categorical = mode === "quality" || mode === "ratio";
  const categories = ["Da regolare", "Equilibrato", "Perfetto"];
  const grinds = [...new Set(shots.map((s) => String(s.grind)))];
  const points = shots
    .map((s, i) => {
      const x =
        mode === "time"
          ? grinds.indexOf(String(s.grind))
          : mode === "ratio"
            ? s.out && s.dose
              ? s.out / s.dose
              : null
            : i;
      const v = categorical
        ? Math.max(0, categories.indexOf(s.taste))
        : mode === "time"
          ? Number(s.time)
          : (shots.slice(0, i + 1).filter((a) => a.taste === "Perfetto")
              .length /
              (i + 1)) *
            100;
      return { s, i, x, v };
    })
    .filter(
      (p) =>
        p.x != null &&
        p.v != null &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.v),
    );
  if (!points.length)
    return '<p class="muted">Non ci sono ancora dati per questo grafico.</p>';
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.v),
    xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = 0,
    ymax = categorical ? 2 : mode === "progress" ? 100 : Math.max(...ys, 1);
  const left = categorical ? 95 : 50;
  const xy = (p) => [
    left + (xmax === xmin ? 0.5 : (p.x - xmin) / (xmax - xmin)) * (320 - left),
    108 - ((p.v - ymin) / (ymax - ymin || 1)) * 78,
  ];
  const line = points.map((p) => xy(p).join(",")).join(" ");
  const xlabel =
    mode === "time"
      ? `Macinatura: ${grinds.join(" · ")}`
      : mode === "ratio"
        ? `Rapporto 1:${n(xmin)} – 1:${n(xmax)}`
        : mode === "progress"
          ? "Quota di assaggi perfetti fino a ciascuna tazza"
          : "Assaggi dal più vecchio al più recente";
  const axis = categorical
    ? categories
    : [
        mode === "time" ? "0 s" : "0%",
        mode === "time" ? n(ymax) + " s" : "100%",
      ];
  const labels = axis
    .map((label, i) => {
      const y = 108 - (78 * i) / (axis.length - 1);
      return `<path d="M${left} ${y}H320" stroke="var(--line)"/><text x="0" y="${y + 4}" fill="var(--muted)" font-size="12">${label}</text>`;
    })
    .join("");
  return `<svg class="history-chart" viewBox="0 0 340 135" role="img" aria-label="Grafico ${esc(mode)}">${labels}${mode === "quality" || mode === "progress" ? `<polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>` : ""}${points
    .map((p) => {
      const [x, y] = xy(p);
      return `<circle cx="${x}" cy="${y}" r="${point === p.i ? 7 : 5}" fill="var(--${point === p.i ? "rust" : "accent"})" stroke="var(--surface)" data-point="${p.i}"/>`;
    })
    .join("")}</svg><p class="history-chart-caption">${esc(xlabel)}</p>`;
}
export function renderHistory(root, state, actions) {
  const coffees = state.coffees || [];
  let coffeeId = state.activeId || coffees[0]?.id;
  let mode = "quality";
  let selected = [];
  let point = null;
  function draw() {
    const shots = (state.shots || []).filter((s) => s.coffeeId === coffeeId);
    if (shots.length) point ??= shots.length - 1;
    const best = favorite(shots),
      notes = insights(shots);
    root.innerHTML = `<section class="history-page"><div class="history-heading"><h1>Storico</h1><span class="history-count">${shots.length}<small> ${shots.length === 1 ? "tazza" : "tazze"}</small></span></div>${coffees.length ? `<label class="history-label"><select aria-label="Caffè" id="history-coffee">${coffees.map((c) => `<option value="${esc(c.id)}" ${c.id === coffeeId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : '<p class="panel">Aggiungi un caffè per iniziare il tuo diario.</p>'}${
      shots.length
        ? `<div class="columns"><div><div class="history-section"><div class="history-title"><h2>Andamento</h2></div><div class="history-tabs" role="group" aria-label="Tipo di grafico">${[
            ["quality", "Gusto"],
            ["time", "Tempo"],
            ["ratio", "Rapporto"],
            ["progress", "Perfetti"],
          ]
            .map(
              ([id, label]) =>
                `<button type="button" data-mode="${id}" class="${mode === id ? "selected" : ""}" aria-pressed="${mode === id}">${label}</button>`,
            )
            .join(
              "",
            )}</div>${chart(shots, mode, point)}<p class="history-chart-caption">Tocca un numero per rivedere la tazza.</p><div class="history-points">${shots.map((s, i) => `<button type="button" data-point="${i}" aria-pressed="${point === i}" aria-label="Dettagli assaggio ${i + 1}">${i + 1}</button>`).join("")}</div>${point !== null && shots[point] ? `<p class="history-chart-caption"><b>#${point + 1} · ${esc(date(shots[point].date))}</b> · ${detail(shots[point])} · ${esc(shots[point].taste)}</p>${rangeChart(coffees.find((c) => c.id === coffeeId).roast, shots[point].dose, shots[point].out, false, best)}` : ""}</div>${notes.length ? `<div class="history-insights"><h2>Dal diario</h2>${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</div>` : ""}</div><div><div class="history-title"><h2>Estrazioni</h2><span>Più recenti prima</span></div><p class="history-chart-caption">Seleziona due assaggi per confrontarli.</p>${
            selected.length === 2
              ? `<div class="history-overview"><strong>Confronto</strong><table><tr><th>Tazza</th>${selected.map((i) => `<th>#${i + 1}</th>`).join("")}</tr>${[
                  ["dose", "Dose", "g"],
                  ["out", "Resa", "g"],
                  ["time", "Tempo", "s"],
                  ["grind", "Macinatura", ""],
                  ["taste", "Gusto", ""],
                ]
                  .map(
                    ([key, label, unit]) =>
                      `<tr><th>${label}</th>${selected.map((i) => `<td>${esc(shots[i][key] ?? "—")} ${unit}</td>`).join("")}</tr>`,
                  )
                  .join("")}</table></div>`
              : ""
          }<div class="history-list">${[...shots]
            .reverse()
            .map((s) => {
              const index = shots.indexOf(s),
                previous = shots[index - 1];
              const changes = previous
                ? [
                    ["dose", "dose"],
                    ["out", "resa"],
                    ["time", "tempo"],
                    ["grind", "macinatura"],
                    ["taste", "gusto"],
                  ]
                    .filter(([key]) => s[key] !== previous[key])
                    .map(([, label]) => label)
                    .join(", ")
                : "";
              return `<article class="history-shot"><label class="history-compare"><input type="checkbox" data-compare="${index}" ${selected.includes(index) ? "checked" : ""}> Confronta</label><div class="history-shot-top"><span>#${index + 1} · ${esc(date(s.date))}</span><b>${esc(s.taste || "Non valutato")}</b></div><strong>${detail(s)}</strong><p>Rapporto ${esc(ratio(s))}${s === best ? " · ★ Preferito" : ""}</p>${previous ? `<p class="history-diff">${changes ? `Rispetto alla precedente: ${esc(changes)}.` : "Stessa ricetta e gusto della precedente."}</p>` : ""}${s.note ? `<p class="history-note">${esc(s.note)}</p>` : ""}</article>`;
            })
            .join("")}</div></div></div>`
        : coffees.length
          ? '<div class="history-empty panel"><h2>Nessuna estrazione</h2><p>Salva un caffè in Brew per confrontare macinatura, tempo e gusto.</p><button class="secondary" id="history-brew">Vai a Brew</button></div>'
          : ""
    }</section>`;
    root.querySelector("#history-coffee")?.addEventListener("change", (e) => {
      coffeeId = e.target.value;
      selected = [];
      point = null;
      draw();
    });
    root.querySelectorAll("[data-mode]").forEach((button) =>
      button.addEventListener("click", () => {
        mode = button.dataset.mode;
        draw();
      }),
    );
    root.querySelectorAll("[data-point]").forEach((button) =>
      button.addEventListener("click", () => {
        point = +button.dataset.point;
        const scroll = root.querySelector(".history-points").scrollLeft;
        draw();
        root.querySelector(".history-points").scrollLeft = scroll;
      }),
    );
    root.querySelectorAll("[data-compare]").forEach((box) =>
      box.addEventListener("change", () => {
        const i = +box.dataset.compare;
        selected = box.checked
          ? [...selected, i].slice(-2)
          : selected.filter((n) => n !== i);
        draw();
      }),
    );
    root
      .querySelector("#history-brew")
      ?.addEventListener("click", () => actions.go("brew"));
  }
  draw();
}
