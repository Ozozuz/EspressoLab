import { formatNumber as n } from "./it.js";
export const starts = { Scura: 1.5, Media: 2, Chiara: 2.5, Sconosciuta: 2 };
export const ranges = {
  Scura: [1.25, 2, 87, 91],
  Media: [1.75, 2.5, 90, 94],
  Chiara: [2, 3, 93, 96],
  Sconosciuta: [1.8, 2.5, null, null],
};

export function favorite(shots) {
  return (
    [...shots].reverse().find((s) => s.taste === "Perfetto") ||
    [...shots].reverse().find((s) => s.taste === "Equilibrato") ||
    null
  );
}

export function recommend(shot, coffee, prior = []) {
  const dose = Number(shot.dose),
    out = Number(shot.out),
    time = Number(shot.time);
  const range = ranges[coffee?.roast] || ranges.Sconosciuta;

  if (shot.taste === "Perfetto" || shot.taste === "Equilibrato")
    return {
      title: "Ripeti questa ricetta",
      reason:
        "Il gusto viene prima del cronometro: conserva dose, resa e macinatura e verifica la ripetibilità.",
      out: Number.isFinite(out) && out > 0 ? out : null,
    };
  if (
    !Number.isFinite(dose) ||
    dose <= 0 ||
    !Number.isFinite(out) ||
    out <= 0
  ) {
    const advice =
      shot.taste === "Acido"
        ? "Prova una macinatura più fine"
        : shot.taste === "Amaro" || shot.taste === "Astringente"
          ? "Prova una macinatura più grossa"
          : "Pesa il caffè in tazza";
    return {
      title: advice,
      reason:
        "Registra il peso in tazza per calcolare il rapporto. La direzione dei numeri dipende dal macinino.",
      out: null,
    };
  }
  if (shot.taste === "Astringente")
    return {
      title: "Controlla la preparazione del filtro",
      reason:
        "Se il macinato è distribuito male, l’acqua può scavare piccoli canali e lasciare la bocca asciutta. Ripeti la ricetta curando la preparazione prima di cambiare altri parametri.",
      out: null,
    };
  let target;
  if (shot.taste === "Amaro")
    target = Math.round(
      out / dose > range[1] ? dose * (starts[coffee?.roast] ?? 2) : out * 0.9,
    );
  else if (shot.taste === "Acido")
    target = Math.round(
      out / dose < range[0] ? dose * (starts[coffee?.roast] ?? 2) : out * 1.1,
    );
  else if (shot.taste === "Acquoso") target = Math.round(out * 0.9);
  else
    return {
      title: "Ripeti e annota il gusto",
      reason: "Una valutazione del gusto aiuta a scegliere una sola modifica.",
      out: null,
    };
  const liked = favorite(
    prior.filter(
      (s) =>
        Number(s.dose) === dose &&
        String(s.grind) === String(shot.grind) &&
        Number(s.out) > 0,
    ),
  );
  if (
    liked &&
    ((target < out && liked.out < out) || (target > out && liked.out > out))
  )
    target = Math.round(liked.out);
  // Keep suggestions within a practical range; stop instead of pushing beyond it.
  if ((target < out && out / dose <= 1) || (target > out && out / dose >= 3.5))
    return {
      title: "Controlla la preparazione e ripeti",
      reason:
        "Il rapporto è già al limite indicativo 1:1–1:3,5. Controlla il caffè nel filtro e il flusso prima di modificare ancora la resa.",
      out: null,
    };
  target = Math.max(
    Math.ceil(dose),
    Math.min(Math.floor(dose * 3.5), 120, target),
  );
  if (target === out)
    return {
      title: "Controlla la preparazione e ripeti",
      reason:
        "La resa è al limite suggeribile. Verifica distribuzione e regolarità del flusso.",
      out: null,
    };

  const fast =
    Number.isFinite(time) && time > 0 && time < 20
      ? " Se il flusso è irregolare, controlla che il macinato sia distribuito in modo uniforme."
      : "";
  const mechanism =
    shot.taste === "Acido"
      ? "Allungando la tazza puoi attenuare l’acidità."
      : shot.taste === "Amaro"
        ? "Accorciando la tazza puoi ridurre l’amaro."
        : "Accorciando la tazza puoi dare più corpo al caffè.";
  return {
    title: `Fermati a ${target} g in tazza`,
    reason: `${mechanism} Il rapporto passa da 1:${n(out / dose)} a 1:${n(target / dose)}.${liked && target === Math.round(liked.out) ? " Resa già apprezzata con stessa dose e macinatura." : ""} Lascia invariate dose e macinatura.${fast}`,
    out: target,
  };
}

export function insights(shots) {
  if (!shots.length) return [];
  const result = [];
  const best = favorite(shots);
  if (best)
    result.push(
      `Ricetta preferita · ${best.taste} · ${n(best.dose)} g nel filtro${best.out ? `, ${n(best.out)} g in tazza` : ""}, macinatura ${best.grind}, ${n(best.time)} s.`,
    );
  const counts = {};
  for (const s of shots) counts[s.taste] = (counts[s.taste] || 0) + 1;
  for (const t of ["Acido", "Amaro", "Acquoso", "Astringente"])
    if (counts[t] >= 2)
      result.push(
        `${t} ricorre in ${counts[t]} assaggi: prova una modifica per volta.`,
      );
  const liked = shots.filter(
    (s) =>
      ["Perfetto", "Equilibrato"].includes(s.taste) &&
      Number(s.dose) > 0 &&
      Number(s.out) > 0,
  );
  if (liked.length >= 2)
    result.push(
      `Nei ${liked.length} assaggi riusciti il rapporto medio è 1:${(liked.reduce((sum, s) => sum + s.out / s.dose, 0) / liked.length).toFixed(2)}.`,
    );
  const comparisons = [];
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1],
      b = shots[i];
    if (
      a.grind !== b.grind &&
      a.dose === b.dose &&
      a.out != null &&
      a.out === b.out &&
      a.time > 0 &&
      b.time > 0
    )
      comparisons.push([a, b]);
  }
  const patterns = {};
  for (const [a, b] of comparisons) {
    if (a.time === b.time) continue;
    const key = `${a.grind}→${b.grind}:${b.time > a.time ? "più lungo" : "più breve"}`;
    patterns[key] = (patterns[key] || 0) + 1;
  }
  for (const [key, count] of Object.entries(patterns))
    if (count >= 2) {
      const [change, direction] = key.split(":");
      result.push(
        `In ${count} confronti a dose e resa costanti, passando da ${change.replace("→", " a ")} il tempo è stato ${direction}. La scala dipende dal tuo macinino.`,
      );
    }
  return result;
}
