import { esc, icon } from "./ui.js";
import { rangeChart } from "./guide.js";
import { recommend, favorite, starts } from "./engine.js";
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
    if (!draft.grind) draft.grind = state.shots.at(-1)?.grind ?? "";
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
    <button id="recent"></button>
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
    <div class="row"><h2>Prossima estrazione</h2>${last ? `<button id="see-history" aria-label="Vedi storico">${icon("history")}</button>` : ""}</div>
    <p id="adjustment" aria-live="polite"></p>
    <div id="brew-chart"></div>
    <div id="plan">
      <label for="target">Obiettivo sulla bilancia · <b id="target-weight"></b></label>
      <input id="target" type="range" step="0.1">
      <p id="comparison" aria-live="polite"></p>
      <button id="apply-advice" class="secondary"></button>
    </div>
    ${last ? `<p><b>Ultima salvata · ${esc(last.taste)}</b><br>${formatNumber(last.dose)} g → ${last.out == null ? "—" : formatNumber(last.out) + " g"} · ${formatNumber(last.time)} s · Macinatura ${esc(last.grind)}</p>` : ""}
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
  const target = root.querySelector("#target");
  const apply = root.querySelector("#apply-advice");
  function preview() {
    const grams = +target.value, diff = grams - Number(draft.out);
    const weight = formatNumber(grams) + " g";
    root.querySelector("#recent").innerHTML = `<span>Obiettivo · ${weight}</span>Regola ${icon("down")}`;
    root.querySelector("#target-weight").textContent = weight;
    target.setAttribute("aria-valuetext", weight);
    const marker = root.querySelector("#goal");
    marker.style.left = Math.max(0, Math.min(100, (grams / draft.dose - 1) * 40)) + "%";
    const change = !(draft.out > 0) ? "Ferma l’erogazione al peso indicato."
      : Math.abs(diff) < 0.05 ? "Hai già impostato questo peso."
      : diff < 0 ? `Fermati ${formatNumber(-diff)} g prima. Può ridurre l’amaro e dare più corpo.`
      : `Estrai ${formatNumber(diff)} g in più. Può attenuare l’asprezza e ridurre il corpo.`;
    root.querySelector("#comparison").textContent = `Rapporto 1:${formatNumber(grams / draft.dose)} · ${change}`;
    apply.textContent = "Inserisci " + weight + " nel modulo";
    apply.disabled = Math.abs(diff) < 0.05;
  }
  target.oninput = () => {
    draft.goal = +target.value;
    preview();
  };
  function updateWeights() {
    const dose = +draft.dose;
    root.querySelector("#ratio").textContent = ratio(draft);
    const chart = root.querySelector("#brew-chart");
    chart.innerHTML = brewChart(coffee.roast, dose, Number(draft.out), fav);
    root.querySelector("#plan").hidden = !(dose > 0);
    const help = root.querySelector("#adjustment");
    help.textContent = "";
    if (!(dose > 0)) {
      root.querySelector("#recent").textContent = "Inserisci la dose";
      return;
    }
    const tip = draft.taste ? recommend(draft, coffee, shots)
      : last && dose === +last.dose && +draft.out === +last.out && draft.grind === last.grind ? result : null;
    help.textContent = tip ? "Consiglio · " + tip.title + ". " + tip.reason
      : "Sposta il cursore per provare una resa diversa. Il peso nel modulo resta invariato.";
    const goal = tip?.out ?? (draft.out > 0 ? +draft.out :
      fav?.out ? dose * fav.out / fav.dose : dose * starts[coffee.roast]);
    target.min = Math.min(dose, goal);
    target.max = Math.max(dose * 3.5, goal);
    target.value = draft.goal ?? goal;
    chart.querySelector(".track").insertAdjacentHTML("beforeend", '<i id="goal"></i>');
    preview();
  }
  updateWeights();
  root.querySelectorAll("input[name]").forEach(
    (el) =>
      (el.oninput = () => {
        draft[el.name] = el.value;
        if (el.name === "dose" || el.name === "out") delete draft.goal;
        if (el.name !== "time" || draft.taste) updateWeights();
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
          step = key === "grind" ? 0.5 : key === "time" ? 1 : 0.1;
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
        delete draft.goal;
        updateWeights();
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
      if (draft.taste) updateWeights();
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
    draft.out = +target.value;
    delete draft.goal;
    root.querySelector("[name=out]").value = draft.out;
    updateWeights();
    root.querySelector("[name=out]").scrollIntoView({ block: "center" });
    actions.toast("Peso in tazza aggiornato");
  });
  root
    .querySelector("#see-history")
    ?.addEventListener("click", () => actions.go("history"));
  root.querySelector("#use-favorite")?.addEventListener("click", () => {
    delete draft.goal;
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
    draft = initial(coffee, [shot]);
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
  return `<p>${basis} · ${out > 0 ? "● Resa inserita · " : ""}◆ Obiettivo</p>
    ${rangeChart(roast, dose, out, true, fav)}`;
}
