import { esc, icon } from "./ui.js";
import { rangeChart } from "./guide.js";
import { recommend, favorite } from "./engine.js";
let draft = null,
  draftCoffee = null,
  result = null,
  running = null;
import { tastes, formatNumber } from "./it.js";
export function stopTimer() {
  if (running) clearInterval(running.id);
  running = null;
}
export function resetBrew() {
  draft = null;
  draftCoffee = null;
  result = null;
  if (running) clearInterval(running.id);
  running = null;
}
function initial(coffee, shots) {
  const last = shots.at(-1);
  return {
    grind: last?.grind ?? "",
    time: last?.time ?? "",
    dose: last?.dose ?? coffee.recipe?.dose ?? "",
    out: last ? (last.out ?? "") : (coffee.recipe?.out ?? ""),
    taste: "",
    note: "",
  };
}
export function renderBrew(root, state, actions) {
  const coffee =
    state.coffees.find((c) => c.id === state.activeId) || state.coffees[0];
  if (!coffee) {
    root.innerHTML =
      '<section class="panel"><h1>Il tuo primo caffè</h1><p>Aggiungi un caffè per iniziare.</p><button class="primary" id="add-coffee">Aggiungi caffè</button></section>';
    root.querySelector("#add-coffee").onclick = () => actions.go("coffee");
    return;
  }
  const shots = state.shots.filter((s) => s.coffeeId === coffee.id),
    last = shots.at(-1),
    fav = favorite(shots);
  if (running) {
    clearInterval(running.id);
    running = null;
  }
  if (draftCoffee !== coffee.id) {
    draft = initial(coffee, shots);
    if (!draft.dose) draft.dose = state.settings?.basket || "";
    draftCoffee = coffee.id;
    result = null;
  }
  if (!result && last) result = recommend(last, coffee, shots.slice(0, -1));
  const field = (key, label, unit, ico, step) =>
    `<div class="measure"><div class="measure-label">${icon(ico)}<span>${label}</span></div><div class="measure-control"><button type="button" class="step" data-step="${key}" data-delta="-1" aria-label="Diminuisci ${label}">${icon("minus")}</button><div class="measure-input"><input aria-label="${label}" name="${key}" type="${key === "grind" ? "text" : "number"}" ${key === "grind" ? 'inputmode="text"' : `inputmode="decimal" min="0" step="${step}"`} value="${esc(draft[key])}" placeholder="—"><span>${unit}</span></div><button type="button" class="step" data-step="${key}" data-delta="1" aria-label="Aumenta ${label}">${icon("plus")}</button></div></div>`;
  root.innerHTML = `<div class="brew-layout"><div class="brew-main">
    <div class="brew-heading">
      <div><h1>${esc(coffee.name)}</h1>
      <button id="choose-coffee">${coffee.roast === "Sconosciuta" ? "Cambia caffè" : "Tostatura " + coffee.roast.toLowerCase()} ${icon("chevron")}</button></div>
      <img src="./espresso.svg" alt="">
    </div>
    ${last ? `<button id="recent">${result.out != null ? "Prova " + formatNumber(result.out) + " g in tazza" : "Rivedi l’ultima estrazione"} ${icon("down")}</button>` : ""}
    <div class="measure-grid">
      ${field("grind", "Macinatura", "", "grinder", 1)}
      ${field("time", "Tempo", "s", "clock", 1)}
      ${field("dose", "Dose", "g", "scale", 0.1)}
      ${field("out", "In tazza", "g", "cup", 0.1)}
    </div>
    <div class="brew-meta"><span id="ratio">${ratio(draft)}</span><button id="stopwatch">${icon("clock")} <span>Avvia cronometro</span></button></div>
    <div class="row taste-heading"><h2>Assaggio</h2><button id="guide">Guida al gusto ${icon("arrow")}</button></div>
    <div class="taste-grid">${tastes.map(([name, ico]) => `<button data-taste="${name}" class="taste" aria-pressed="${draft.taste === name}">${icon(ico)}<span>${name}</span></button>`).join("")}</div>
    <details ${draft.note ? "open" : ""}><summary class="note-label">${icon("note")} Note</summary>
      <textarea id="note" rows="2" placeholder="Profumi, corpo, retrogusto…">${esc(draft.note)}</textarea></details>
    <button class="primary save-shot" id="save-shot">Salva estrazione ${icon("arrow")}</button>
  </div>
  <aside class="brew-aside">
    <div class="row"><h2>La tua tazza</h2>${last ? `<button id="see-history" aria-label="Vedi storico">${icon("history")}</button>` : ""}</div>
    <div id="brew-chart" aria-live="polite"></div>
    ${last ? `<p><b>Ultima salvata · ${esc(last.taste)}</b><br>${formatNumber(last.dose)} g → ${last.out == null ? "—" : formatNumber(last.out) + " g"} · ${formatNumber(last.time)} s · Macinatura ${esc(last.grind)}</p>` : ""}
    ${result ? `<section class="advice-card"><h2>${esc(result.title)}</h2><p>${esc(result.reason)}</p>${result.out != null ? `<button class="secondary" id="apply-advice">Usa ${formatNumber(result.out)} g</button>` : ""}</section>` : ""}
    ${fav ? `<section class="aside-favorite"><h2>${icon("star")} Preferita</h2><p>${formatNumber(fav.dose)} g → ${fav.out == null ? "—" : formatNumber(fav.out) + " g"} · ${formatNumber(fav.time)} s</p><button id="use-favorite">Usa questa ricetta ${icon("arrow")}</button></section>` : ""}
    <button id="recipes">Ricette per tostatura ${icon("arrow")}</button>
  </aside></div>`;
  root
    .querySelector("#recent")
    ?.addEventListener("click", () =>
      root.querySelector(".brew-aside").scrollIntoView(),
    );
  root.querySelector("#recipes").onclick = () => actions.go("tools");
  root.querySelector("#guide").onclick = () => {
    actions.go("tools");
    document.querySelector("#tools-compass").scrollIntoView();
  };
  root.querySelector("#choose-coffee").onclick = () => actions.go("coffee");
  function updateWeights() {
    root.querySelector("#ratio").textContent = ratio(draft);
    root.querySelector("#brew-chart").innerHTML =
      brewChart(coffee.roast, Number(draft.dose), Number(draft.out), fav);
  }
  updateWeights();
  root.querySelectorAll("input[name]").forEach(
    (el) =>
      (el.oninput = () => {
        draft[el.name] = el.value;
        if (el.name === "dose" || el.name === "out") updateWeights();
      }),
  );
  root.querySelector("#note").oninput = (e) => (draft.note = e.target.value);
  root.querySelectorAll("[data-step]").forEach(
    (b) =>
      (b.onclick = () => {
        const key = b.dataset.step,
          el = root.querySelector(`[name="${key}"]`),
          value = el.value.trim(),
          delta = Number(b.dataset.delta),
          step = key === "dose" || key === "out" ? 0.1 : 1;
        if (
          key === "grind" &&
          value !== "" &&
          !/^-?\d+(?:[.,]\d+)?$/.test(value)
        ) {
          actions.toast("Inserisci un valore numerico per usare + e −");
          return;
        }
        el.value = String(
          Math.max(
            0,
            Math.round(
              ((Number(value.replace(",", ".")) || 0) + delta * step) * 10,
            ) / 10,
          ),
        );
        el.dispatchEvent(new Event("input"));
      }),
  );
  root.querySelectorAll("[data-taste]").forEach(
    (b) =>
      (b.onclick = () => {
        draft.taste = b.dataset.taste;
        root.querySelectorAll("[data-taste]").forEach((x) => {
          x.classList.toggle("selected", x === b);
          x.setAttribute("aria-pressed", String(x === b));
        });
      }),
  );
  root.querySelector("#stopwatch").onclick = (e) => {
    const b = e.currentTarget;
    if (running) {
      clearInterval(running.id);
      draft.time = Math.max(1, Math.round((Date.now() - running.start) / 1000));
      running = null;
      root.querySelector('[name="time"]').value = draft.time;
      b.querySelector("span").textContent = "Avvia cronometro";
    } else {
      const start = Date.now();
      running = {
        start,
        id: setInterval(() => {
          b.querySelector("span").textContent =
            `Ferma · ${Math.floor((Date.now() - start) / 1000)} sec`;
        }, 250),
      };
      b.querySelector("span").textContent = "Ferma · 0 sec";
    }
  };
  root.querySelector("#apply-advice")?.addEventListener("click", () => {
    draft.out = result.out;
    root.querySelector("[name=out]").value = result.out;
    updateWeights();
    root.querySelector("[name=out]").scrollIntoView({ block: "center" });
    actions.toast("Peso in tazza aggiornato");
  });
  root
    .querySelector("#see-history")
    ?.addEventListener("click", () => actions.go("history"));
  root.querySelector("#use-favorite")?.addEventListener("click", () => {
    Object.assign(draft, {
      grind: fav.grind,
      time: fav.time,
      dose: fav.dose,
      out: fav.out ?? "",
    });
    renderBrew(root, state, actions);
    window.scrollTo(0, 0);
    actions.toast("Ricetta preferita caricata");
  });
  root.querySelector("#save-shot").onclick = () => {
    const time = Number(draft.time),
      dose = Number(draft.dose),
      out = draft.out === "" ? null : Number(draft.out);
    if (!String(draft.grind).trim()) {
      actions.toast("Inserisci la macinatura");
      return;
    }
    if (!(time > 0 && dose > 0) || (out !== null && !(out > 0))) {
      actions.toast(
        "Inserisci tempo e dose positivi; anche il peso in tazza, se presente, deve essere positivo.",
      );
      return;
    }
    if (!draft.taste) {
      actions.toast("Scegli il gusto della tua estrazione");
      return;
    }
    const shot = {
      id: crypto.randomUUID(),
      coffeeId: coffee.id,
      date: new Date().toISOString(),
      grind: String(draft.grind),
      time,
      dose,
      out,
      taste: draft.taste,
      note: draft.note.trim(),
    };
    result = recommend(shot, coffee, shots);
    draft = { ...draft, taste: "", note: "" };
    try {
      actions.save({ ...state, shots: [...state.shots, shot] });
      actions.toast("Estrazione salvata");
      root.querySelector(".brew-aside").scrollIntoView({ block: "start" });
    } catch {
      actions.toast("Salvataggio non riuscito. Riprova.");
    }
  };
}
function ratio(d) {
  const dose = Number(d.dose),
    out = Number(d.out);
  return dose > 0 && out > 0
    ? `Rapporto  1 : ${formatNumber(out / dose)}`
    : "Rapporto  —";
}
export function brewChart(roast, dose, out, fav) {
  if (!(dose > 0)) return "<p>Inserisci la dose per vedere la fascia consigliata.</p>";
  const basis = roast === "Sconosciuta"
    ? "Tostatura sconosciuta · fascia generica"
    : "Tostatura " + roast.toLowerCase();
  const hint = out > 0
    ? "Il punto indica il peso che hai inserito."
    : "Inserisci il peso in tazza per vedere il punto.";
  return `<p>${basis} · la cornice indica la fascia orientativa per ${formatNumber(dose)} g di macinato. ${hint}</p>
    ${rangeChart(roast, dose, out, true, fav)}
    <p>Troppo aspro? Prova a raccogliere più caffè. Troppo amaro? Fermati prima. Mantieni dose e macinatura.</p>`;
}
