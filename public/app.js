import { load, persist } from "./store.js";
import { renderBrew, resetBrew, stopTimer } from "./brew.js";
import { renderHistory } from "./history.js";
import { renderTools } from "./tools.js";
import { renderCoffee, renderSettings } from "./coffee.js";
import { icon } from "./ui.js";
let state,
  tab = "brew",
  toastTimer;
try {
  state = load();
} catch (error) {
  document.querySelector("#content").innerHTML =
    '<div class="panel"><h1>Impossibile leggere i dati</h1><p>I dati non sono stati modificati. Ricarica la pagina o verifica lo spazio disponibile.</p></div>';
  throw error;
}
const root = document.querySelector("#content"),
  nav = document.querySelector("#nav");
import { tabs } from "./it.js";
const actions = {
  save(next) {
    persist(next);
    if (
      next.settings.basket !== state.settings.basket ||
      next.coffees.find((c) => c.id === next.activeId) !==
        state.coffees.find((c) => c.id === state.activeId)
    )
      resetBrew();
    if (
      next.shots !== state.shots &&
      !(
        next.shots.length === state.shots.length + 1 &&
        state.shots.every((shot, i) => shot === next.shots[i])
      )
    )
      resetBrew();
    state = next;
    render();
  },
  go(next) {
    if (tab === "brew" && next !== "brew") stopTimer();
    tab = next;
    render();
    window.scrollTo(0, 0);
  },
  toast(message) {
    const el = document.querySelector("#toast");
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2800);
  },
};
const dark = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const theme = state.settings.theme;
  const isDark = theme === "system"
    ? (window.AndroidTheme?.isDark() ?? dark.matches)
    : theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  window.AndroidTheme?.apply(isDark);
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(
    document.documentElement,
  ).getPropertyValue("--bg");
}
dark.addEventListener("change", applyTheme);
function render() {
  applyTheme();
  nav.innerHTML = tabs
    .map(
      ([id, label]) =>
        `<button data-tab="${id}" class="${tab === id ? "active" : ""}" ${tab === id ? 'aria-current="page"' : ""}>${icon(id)}<span>${label}</span></button>`,
    )
    .join("");
  nav
    .querySelectorAll("button")
    .forEach(
      (button) => (button.onclick = () => actions.go(button.dataset.tab)),
    );
  (
    ({
      brew: renderBrew,
      history: renderHistory,
      coffee: renderCoffee,
      tools: renderTools,
      settings: renderSettings,
    })[tab] || renderBrew
  )(root, state, actions);
}
document.querySelector("#settings").innerHTML = icon("settings");
document.querySelector("#settings").onclick = () => actions.go("settings");
document.querySelector("#home").onclick = () => actions.go("brew");
render();
if (!window.AndroidExport && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
