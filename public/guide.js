import { ranges, starts } from "./engine.js";
import { formatNumber as n } from "./it.js";

export function rangeChart(roast, dose, out, preview = false, best) {
  const start = starts[roast];
  const personal = best?.out > 0 ? best.out / best.dose : null;
  const [low, high] = ranges[roast];
  const ratio = out > 0 ? out / dose : null;
  const position = (value) => Math.max(0, Math.min(100, (value - 1) * 40));
  const short = ratio + 1e-10 < low;
  const long = ratio - 1e-10 > high;
  const status = short ? "Più corto" : long ? "Più lungo" : "In fascia";
  return `<div class="range-chart">
    ${ratio ? `<div class="reading"><strong>${n(dose)} → ${n(out)} g</strong><span>1:${n(ratio)} · ${status}</span></div>` : ""}
    <div class="scale">
      <div class="ends"><span aria-label="Troppo acido? Prova a estrarre qualche grammo in più.">Troppo acido? →</span><span aria-label="Troppo amaro? Prova a fermarti prima.">← Troppo amaro?</span></div>
      <div class="track" aria-hidden="true"><div class="band" style="left:${position(low)}%;width:${(high - low) * 40}%"></div>
        <i class="reference" style="left:${position(start)}%">▼</i>
        ${personal >= 1 && personal <= 3.5 ? `<i class="reference personal" style="left:${position(personal)}%">★</i>` : ""}
        ${ratio ? `<i class="marker${preview ? " preview" : ""}" style="left:${position(ratio)}%"></i>` : ""}
      </div>
      <div class="ends ticks" aria-hidden="true">${[1, 1.5, 2, 2.5, 3, 3.5].map((x) => `<span>1:${n(x)}</span>`).join("")}</div>
    </div>
    <div class="legend"><i></i><b>${n(low * dose)}–${n(high * dose)} g</b> · 1:${n(low)}–1:${n(high)} <span>${roast === "Sconosciuta" ? "Generica" : roast}</span></div>
    <p>▼ Partenza 1:${n(start)} · ${n(start * dose)} g${personal ? `<br>★ Preferita 1:${n(personal)} · ${n(personal * dose)} g con questa dose${personal < 1 || personal > 3.5 ? " (fuori scala)" : ""}` : ""}</p>
    ${ratio && (short || long) ? `<p>${n(Math.abs((short ? low : high) * dose - out))} g ${short ? "sotto" : "oltre"} la fascia di partenza.</p>` : ""}
    ${!ratio && !preview ? "<p>Resa non registrata per questa estrazione.</p>" : ""}
    ${ratio && (ratio < 1 || ratio > 3.5) ? "<p>Rapporto fuori scala. Il punto indica il limite del grafico.</p>" : ""}
  </div>`;
}

export const sensations = {
  Acido: [
    "Limone acerbo",
    "Una punta aspra che fa salivare. Se copre la dolcezza e sparisce subito, può mancare estrazione.",
    "Aumenta la resa di 2 g, a parità di dose e macinatura.",
  ],
  Amaro: [
    "Cacao amaro",
    "Un gusto scuro e persistente, come la parte bianca del pompelmo. Se invece senti attrito sulla lingua, cerca “Astringente”.",
    "Ferma l’erogazione 2 g prima, con la stessa dose e macinatura.",
  ],
  Acquoso: [
    "Tè molto diluito",
    "Scivola via come acqua, senza lasciare corpo o aroma. Anche un caffè poco amaro può essere ricco.",
    "Raccogli 2 g in meno per rendere il sorso più intenso.",
  ],
  Astringente: [
    "Tè nero in infusione troppo a lungo",
    "Passa la lingua sul palato. Senti la bocca asciutta e ruvida come dopo un caco acerbo? È una sensazione tattile, anche senza gusto amaro.",
    "Distribuisci il macinato in modo uniforme nel filtro prima di pressare. Ripeti la stessa ricetta.",
  ],
  Equilibrato: [
    "Frutta matura",
    "Freschezza e dolcezza si sostengono. Il finale è pulito e nessun sapore copre gli altri.",
    "Ripeti gli stessi pesi e la stessa macinatura per vedere se ritrovi l’equilibrio.",
  ],
  Perfetto: [
    "Il tuo riferimento",
    "Ritrovi il corpo e gli aromi che cerchi anche quando la tazza si raffredda un po’.",
    "Segna cosa ti è piaciuto nelle note e ripeti la ricetta.",
  ],
};
