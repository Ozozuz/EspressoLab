import { ranges, recommend, starts, favorite } from "./engine.js";
import { rangeChart, sensations } from "./guide.js";
import { formatNumber as n, tastes } from "./it.js";
import { esc, icon } from "./ui.js";

function startingTemperature(roast) {
  const [, , min, max] = ranges[roast];
  return min == null ? 92 : Math.round((min + max) / 2);
}

export function temperatureEffect(roast, degrees) {
  const [, , min, max] = ranges[roast];
  const start = startingTemperature(roast);
  const reference = min == null
    ? "Tostatura sconosciuta. Parti da 92 °C come prova."
    : `Fascia indicativa per la tostatura ${roast.toLowerCase()} · ${min}–${max} °C.`;
  if (degrees < start)
    return `${reference} Rispetto a ${start} °C, l’acqua più fresca può attenuare l’amaro. Se il sorso diventa aspro, risali di 1 °C.`;
  if (degrees > start)
    return `${reference} Rispetto a ${start} °C, l’acqua più calda può attenuare l’asprezza. Se l’amaro copre la dolcezza, scendi di 1 °C.`;
  return `${reference} Se il caffè è equilibrato, resta qui. Troppo amaro? Prova ${start - 1} °C. Troppo aspro? Prova ${start + 1} °C.`;
}

function recipes(dose, roast) {
  return `<table>
    <thead><tr><th>Tostatura</th><th>Rapporto</th><th>Partenza</th><th>Acqua</th></tr></thead>
    <tbody>${["Scura", "Media", "Chiara"]
      .map((type) => {
        const [low, high, t1, t2] = ranges[type];
        return `<tr class="${type === roast ? "current" : ""}"><th>${icon("coffee")}${type}</th><td>1:${n(low)}–${n(high)}</td><td><b>${n(dose * starts[type])} g</b><br>1:${n(starts[type])}</td><td>${t1}–${t2}°C</td></tr>`;
      })
      .join("")}</tbody>
  </table>`;
}

function compass() {
  return `<section id="tools-compass">
    <h2>Bussola del gusto</h2>
    <p>Assaggia un sorso tiepido. Tocca la sensazione più vicina a quella che riconosci.</p>
    <div class="wheel">
      <svg viewBox="0 0 300 300" aria-hidden="true">
        <circle cx="150" cy="150" r="141" fill="none" stroke="var(--line)" stroke-dasharray="1 6.38" stroke-width="9"/>
        <circle cx="150" cy="150" r="134" fill="var(--surface)" stroke="var(--line)"/>
        ${tastes.map((_, i) => `<path d="M150 150V16" stroke="var(--line)" transform="rotate(${i * 60 + 30} 150 150)"/>`).join("")}
        <g id="needle">
          <circle cx="150" cy="150" r="36" fill="var(--bg)" stroke="var(--line)"/>
          <path d="M150 112l8 38h-16Z" fill="var(--rust)"/>
          <path d="M150 188l8-38h-16Z" fill="var(--muted)"/>
          <circle cx="150" cy="150" r="4" fill="var(--bg)"/>
        </g>
      </svg>
      ${tastes.map(([name, ico], i) => `<button data-taste="${name}" style="left:${50 + 27 * Math.sin((i * Math.PI) / 3)}%;top:${50 - 27 * Math.cos((i * Math.PI) / 3)}%">${icon(ico)}${name}</button>`).join("")}
    </div>
    <div class="tools-answer" aria-live="polite"></div>
  </section>`;
}
const roastNotes = {
  Chiara:
    "Con una tostatura chiara, più acqua e una temperatura più alta possono attenuare il gusto aspro.",
  Media:
    "Con una tostatura media, parti da circa il doppio del peso della dose. Poi assaggia prima di allungare.",
  Scura:
    "Con una tostatura scura, una tazza più corta e acqua meno calda possono contenere l’amaro.",
  Sconosciuta:
    "Se non conosci la tostatura, parti da 1:2. Confronta la tua tazza con la fascia generica.",
};
const grindNotes = [
  "Macinando più fine, il flusso rallenta e il gusto può diventare meno aspro. Se esageri, l’acqua può passare solo in alcuni punti.",
  "Tieni fissa la macinatura per capire cosa cambia quando raccogli più o meno caffè.",
  "Macinando più grosso, l’acqua tende a scorrere più velocemente. A pari peso in tazza il sorso può risultare più aspro.",
];

export function renderTools(root, state) {
  const coffee = state.coffees.find((c) => c.id === state.activeId);
  const shots = state.shots.filter((s) => s.coffeeId === coffee.id);
  const last = shots.at(-1);
  const dose = last?.dose ?? coffee.recipe?.dose ?? state.settings.basket;
  const roast = coffee.roast;
  const startingOut = last ? last.out : coffee.recipe?.out;
  const initialRatio = startingOut
    ? startingOut / dose
    : starts[roast];
  root.innerHTML = `<section class="tools-page">
    <nav class="tool-links" aria-label="Strumenti">
      <a href="#tools-recipes">Ricette</a>
      <a href="#tools-calculator">Simulatore</a>
      <a href="#tools-compass">Bussola</a>
    </nav>
    <div class="columns">
      <div>
        <section id="tools-recipes">
          <h1>Ricette per tostatura</h1>
          <p>${esc(coffee.name)} · <b>${n(dose)} g nel filtro</b></p>
          ${recipes(dose, roast)}
          <p>Le temperature si riferiscono all’acqua durante l’erogazione. <a href="#water">Come cambia il gusto?</a></p>
        </section>
        <section class="tools-last">
          <h2>${last ? "Ultima estrazione" : "La tua fascia di partenza"}</h2>
          ${last ? `<p><b>${esc(last.taste)}</b> · ${n(last.time)} s · ${n(dose)} g nel filtro</p>` : ""}
          ${rangeChart(roast, dose, last?.out, false, favorite(shots))}
          <p>La cornice indica l’intervallo consigliato${roast === "Sconosciuta" ? " quando la tostatura è sconosciuta" : " per la tostatura " + roast.toLowerCase()}. La scala confronta i pesi, non misura quanto caffè si è sciolto.</p>
        </section>
        <section id="tools-extraction">
          <h2>Durante l’erogazione</h2>
          <div class="flavours">
            <div class="ends"><span>Acidità</span><span>Dolcezza</span><span>Amarezza</span></div>
            <div class="track"></div>
            <div class="ends"><span>Prime gocce</span><i></i><span>Fine</span></div>
          </div>
          <p>Le prime gocce possono sembrare aspre. Con più acqua può emergere la dolcezza, poi l’amaro. I sapori si sovrappongono e il momento cambia da caffè a caffè.</p>
        </section>
      </div>
      <div>
        <section id="tools-calculator">
          <h2>Simula una ricetta</h2>
          <p>Modifica un valore alla volta. Il diario resta invariato.</p>
          <label class="row">Tostatura<select id="tool-roast2">${Object.keys(
            ranges,
          )
            .map(
              (r) => `<option ${r === roast ? "selected" : ""}>${r}</option>`,
            )
            .join("")}</select></label>
          <p id="roast-effect"></p>
          <label>Dose nel filtro <b id="dose-value"></b><input type="range" id="tool-dose" min="${Math.min(dose, 8)}" max="${Math.max(dose, 25)}" step="0.1" value="${dose}"></label>
          <label>Rapporto dose / tazza <b id="ratio-value"></b><input type="range" id="tool-ratio" min="1" max="3.5" step="0.05" value="${initialRatio}"></label>
          <div class="tools-ratio" aria-live="polite"></div>
          <p id="yield-effect" aria-live="polite"></p>
          <label>Macinatura <b id="grind-value"></b><input type="range" id="tool-grind" min="0" max="2" step="1" value="1"></label>
          <p id="grind-effect"></p>
          <div id="water">
            <h3>Temperatura dell’acqua</h3>
            <p>Il calore può cambiare la velocità con cui le sostanze del caffè si sciolgono nell’acqua. Una tostatura chiara tende a cedere meno facilmente i suoi aromi, perciò spesso si parte con acqua più calda.</p>
            <label>Acqua in erogazione <b id="temp-value"></b><input type="range" id="tool-temp" min="85" max="98" step="1"></label>
            <p id="temp-effect" aria-live="polite"></p>
            <p>Prima trova il peso in tazza che preferisci. Poi cambia solo la temperatura, lasciando invariati dose, macinatura e peso in tazza. Se la macchina non è regolabile, lavora sul peso in tazza.</p>
          </div>
        </section>
        ${compass()}
      </div>
    </div>
  </section>`;
  const el = (id) => root.querySelector("#" + id);
  function update(event) {
    const d = +el("tool-dose").value,
      r = +el("tool-ratio").value,
      g = +el("tool-grind").value;
    const type = el("tool-roast2").value;
    if (!event || event.target === el("tool-roast2"))
      el("tool-temp").value = startingTemperature(type);
    const degrees = +el("tool-temp").value;
    el("temp-value").textContent = degrees + " °C";
    el("temp-effect").textContent = temperatureEffect(type, degrees);
    el("roast-effect").textContent = roastNotes[type];
    el("dose-value").textContent = n(d) + " g";
    el("ratio-value").textContent = "1:" + n(r);
    el("grind-value").textContent = ["Più fine", "Invariata", "Più grossa"][g];
    el("grind-effect").textContent = grindNotes[g];
    root.querySelector(".tools-ratio").innerHTML = rangeChart(
      type,
      d,
      d * r,
      true,
      type === roast ? favorite(shots) : null,
    );
    const [low, high] = ranges[type];
    el("yield-effect").textContent =
      r > high
        ? `La tazza tende a essere più diluita. Se senti amaro, fermati prima, a ${n(high * d)} g.`
        : r < low
          ? `Il sorso tende a essere più intenso. Se senti aspro, lascia scendere il caffè fino a ${n(low * d)} g.`
          : "Sei nella fascia di partenza. Sposta il rapporto a destra per raccogliere più caffè. L’acqua può estrarre più aromi e il sorso diventa più diluito.";
    for (const id of ["grind", "dose", "ratio", "temp"])
      el("tool-" + id).setAttribute(
        "aria-valuetext",
        el(id + "-value").textContent,
      );
  }
  root
    .querySelectorAll("input,select")
    .forEach((field) => (field.oninput = update));
  update();
  const buttons = root.querySelectorAll("[data-taste]");
  function choose(button, i) {
    buttons.forEach((b) => b.setAttribute("aria-pressed", b === button));
    const name = button.dataset.taste;
    const [example, description, action] = sensations[name];
    const suggestion =
      last?.taste === name ? recommend(last, coffee, shots.slice(0, -1)) : null;
    el("needle").setAttribute("transform", `rotate(${i * 60} 150 150)`);
    root.querySelector(".tools-answer").innerHTML =
      `<h3>${name} <i>· ${example}</i></h3><p>${description}</p><p>${suggestion ? `<b>Per la tua tazza</b> · ${esc(suggestion.title)}. ${name === "Astringente" ? action : ""}` : `<b>Prossima prova</b> · ${action}`}</p>`;
  }
  buttons.forEach((b, i) => (b.onclick = () => choose(b, i)));
  const index = Math.max(
    0,
    tastes.findIndex(([name]) => name === last?.taste),
  );
  choose(buttons[index], index);
}
