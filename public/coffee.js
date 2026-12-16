import { esc } from "./ui.js";
import { favorite, recommend } from "./engine.js";
import { exportJSON, importJSON, exportCSV, importCSV } from "./store.js";
import { available, requestAI, selectedModel } from "./ai.js";

const roasts = ["Sconosciuta", "Chiara", "Media", "Scura"];
const options = (values, selected) =>
  values
    .map(
      (v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const uid = () => crypto.randomUUID();
async function compressed(file) {
  if (!file.type.startsWith("image/"))
    throw new Error("Seleziona un’immagine.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    bitmap.close();
  }
}
async function ai(payload) {
  const model = selectedModel(payload.type);
  const result = await requestAI(model ? { ...payload, model } : payload);
  if (typeof result.text !== "string" || !result.text)
    throw new Error("Risposta AI vuota.");
  return result.text;
}
function save(actions, next) {
  try {
    actions.save(next);
    return true;
  } catch (e) {
    actions.toast(e.message || "Salvataggio non riuscito.");
  }
}
export function renderCoffee(root, state, actions) {
  const coffee = state.coffees.find((c) => c.id === state.activeId);
  const shots = state.shots.filter((s) => s.coffeeId === coffee.id);
  const recentShots = shots.slice(-10);
  const best = favorite(shots);
  const recommendation = shots.length ? recommend(shots.at(-1), coffee, shots.slice(0, -1)) : null;
  root.innerHTML = `<section class="coffee-page"><div class="columns"><div class="stack"><div class="row"><h1>Caffè</h1><button class="secondary" id="coffee-add">+ Nuovo caffè</button></div><label>Caffè attivo<select id="coffee-select">${state.coffees.map((c) => `<option value="${esc(c.id)}" ${c.id === coffee.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label><form id="coffee-form" class="panel stack"><h2>Scheda del caffè</h2>${coffee.photo ? `<img class="coffee-photo" src="${esc(coffee.photo)}" alt="Foto del caffè">` : ""}<label>Nome<input name="name" required maxlength="100" value="${esc(coffee.name)}"></label><label>Tostatura<select name="roast">${options(roasts, coffee.roast)}</select></label><details><summary>Ricetta iniziale</summary><div class="row"><label>Dose (g)<input name="recipeDose" type="number" min="0.1" step="0.1" value="${esc(coffee.recipe?.dose ?? "")}"></label><label>In tazza (g)<input name="recipeOut" type="number" min="0.1" step="0.1" value="${esc(coffee.recipe?.out ?? "")}"></label></div></details><label>Foto facoltativa<input name="photo" type="file" accept="image/*"></label>${coffee.photo ? '<label><input type="checkbox" name="removePhoto"> Rimuovi foto</label>' : ""}<button class="primary">Salva caffè</button>${state.coffees.length > 1 ? '<button type="button" id="coffee-delete">Elimina caffè</button>' : ""}</form></div><div><div class="panel preferred"><h2>Ricetta preferita</h2>${best ? `<p>${esc(best.dose)} g → ${esc(best.out ?? "—")} g · ${esc(best.time)} s · ${esc(best.taste)}</p>` : '<p class="muted">Qui ritrovi l’ultima tazza perfetta o, in alternativa, equilibrata.</p>'}</div><div id="ai-gate" class="panel ai-gate" aria-live="polite"><p>Verifica del collegamento ChatGPT…</p></div><div id="ai-features" class="stack" hidden><details class="panel"><summary>Stima la tostatura con AI</summary><p class="muted">Fotografa la scala di tostatura sulla confezione oppure i chicchi in luce naturale, senza flash. Puoi correggere la stima prima di salvare.</p><form id="recognize" class="stack"><label>Foto<input type="file" name="image" accept="image/*" required></label><label><input type="checkbox" name="consent" required> Acconsento a inviare foto e testo a OpenAI.</label><button class="secondary">Analizza foto</button></form><div id="recognition-result" aria-live="polite"></div></details><details class="panel"><summary>Espresso Coach AI</summary><p class="muted">Puoi fare domande di seguito. La chat si azzera quando cambi scheda, cambi caffè o salvi la scheda del caffè.</p>
<details><summary>Dati inviati a ogni domanda</summary>
<p>${esc(coffee.name)} · tostatura ${esc(coffee.roast.toLowerCase())} · filtro ${state.settings.diameter} mm · cestello ${state.settings.basket} g.</p>
<p>${recentShots.length ? `Estrazioni recenti di questo caffè (${recentShots.length} su ${shots.length}), con note e ultimo consiglio.` : "Nessuna estrazione registrata."} ${best ? "È inclusa la ricetta preferita." : ""} ${coffee.recipe ? "È inclusa la ricetta iniziale." : ""}</p>
<p>Invio anche gli ultimi 5 scambi di questa chat. Foto, altri caffè e conversazioni personali di ChatGPT restano esclusi.</p></details>
<button type="button" id="reset-chat" hidden>Nuova conversazione</button><p class="muted" id="chat-state">Prima domanda</p><div id="coach-log" aria-live="polite"></div><form id="coach-form" class="stack"><label>La tua domanda<textarea name="question" required></textarea></label><label><input type="checkbox" name="consent" required> Acconsento all’invio dei dati indicati a OpenAI.</label><button class="secondary">Chiedi al coach</button></form></details></div></div></div></section>`;
  const gate = root.querySelector("#ai-gate"),
    features = root.querySelector("#ai-features");
  const locked = (message) => {
    if (!gate.isConnected) return;
    gate.innerHTML = `<h2>ChatGPT</h2><p>${esc(message)}</p><button class="secondary" type="button">Apri impostazioni</button>`;
    gate.querySelector("button").onclick = () => {
      actions.go("settings");
      requestAnimationFrame(() =>
        document
          .querySelector("#ai-settings")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    };
  };
  if (!available())
    locked(
      "Le funzioni AI sono disponibili nell’app Android. Il resto dell’app funziona anche offline.",
    );
  else
    requestAI({ type: "status" }, 10000)
      .then((status) => {
        if (!gate.isConnected) return;
        if (status.connected && status.authorized && !status.pending) {
          gate.hidden = true;
          features.hidden = false;
        } else
          locked(
            "Collega il tuo account ChatGPT nelle impostazioni per usare il coach e il riconoscimento delle foto.",
          );
      })
      .catch((error) => locked(error.message));
  root.querySelector("#coffee-select").onchange = (e) =>
    save(actions, { ...state, activeId: e.target.value });
  root.querySelector("#coffee-add").onclick = () => {
    const c = { id: uid(), name: "Nuovo caffè", roast: "Sconosciuta" };
    save(actions, { ...state, coffees: [...state.coffees, c], activeId: c.id });
  };
  const del = root.querySelector("#coffee-delete");
  if (del)
    del.onclick = () => {
      if (confirm("Eliminare questo caffè e tutte le sue estrazioni?")) {
        const coffees = state.coffees.filter((c) => c.id !== coffee.id);
        save(actions, {
          ...state,
          coffees,
          activeId: coffees[0].id,
          shots: state.shots.filter((s) => s.coffeeId !== coffee.id),
        });
      }
    };
  root.querySelector("#coffee-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    try {
      const photo = f.photo.files[0]
        ? await compressed(f.photo.files[0])
        : f.removePhoto?.checked
          ? undefined
          : coffee.photo;
      if (!f.isConnected) return;
      const updated = {
        ...coffee,
        name: f.elements.namedItem("name").value.trim(),
        roast: f.roast.value,
      };
      if (!updated.name) throw new Error("Inserisci un nome.");
      if (f.recipeDose.value || f.recipeOut.value) {
        if (!Number(f.recipeDose.value) || !Number(f.recipeOut.value))
          throw new Error("Completa entrambi i valori della ricetta.");
        updated.recipe = {
          dose: Number(f.recipeDose.value),
          out: Number(f.recipeOut.value),
        };
      } else delete updated.recipe;
      if (photo) updated.photo = photo;
      else delete updated.photo;
      if (
        save(actions, {
          ...state,
          coffees: state.coffees.map((c) => (c.id === coffee.id ? updated : c)),
        })
      )
        actions.toast("Caffè salvato.");
    } catch (error) {
      actions.toast(error.message);
    }
  };
  root.querySelector("#recognize").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget,
      button = form.querySelector("button");
    button.disabled = true;
    try {
      root.querySelector("#recognition-result").replaceChildren();
      const image = await compressed(form.image.files[0]);
      if (!form.isConnected) return;
      const text = await ai({
        type: "recognition",
        context: `Determina soprattutto la tostatura. Cestello da ${state.settings.basket} g.`,
        image,
      });
      const data = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      if (!form.isConnected) return;
      const result = root.querySelector("#recognition-result");
      if (!result) return;
      const roast = roasts.find((value) => value.toLowerCase() === String(data.roast).trim().toLowerCase());
      const known = roast && roast !== "Sconosciuta";
      const recipe = Number(data.dose) > 0 && Number(data.out) > 0;
      const name = typeof data.name === "string" ? data.name.trim().slice(0, 100) : "";
      result.innerHTML = `<h3>${known ? (data.source === "etichetta" ? "Tostatura dichiarata" : "Tostatura stimata") + " · " + roast : "Tostatura incerta"}</h3>
        <p>${esc(data.why || "")}</p>
        ${!known ? "<p>Prova una foto ravvicinata dei chicchi su carta bianca, in luce naturale.</p>" : ""}
        ${data.label ? `<p>${esc(data.label)}</p>` : ""}
        ${recipe ? `<p>Ricetta indicativa · ${esc(data.dose)} g → ${esc(data.out)} g</p>` : ""}
        ${name ? `<label><input type="checkbox" id="use-name"> Usa il nome ${esc(name)}</label>` : ""}
        ${recipe ? '<label><input type="checkbox" id="use-recipe"> Usa la ricetta</label>' : ""}
        <button class="secondary" type="button">Applica alla scheda</button>`;
      result.querySelector("button").onclick = () => {
        const f = root.querySelector("#coffee-form");
        if (result.querySelector("#use-name")?.checked)
          f.elements.namedItem("name").value = name;
        if (known) f.roast.value = roast;
        if (result.querySelector("#use-recipe")?.checked) {
          f.recipeDose.value = data.dose;
          f.recipeOut.value = data.out;
          f.querySelector("details").open = true;
        }
        f.scrollIntoView({ behavior: "smooth" });
      };
    } catch (error) {
      actions.toast(error.message || "Analisi non riuscita.");
    } finally {
      button.disabled = false;
    }
  };
  const conversation = [];
  const reset = root.querySelector("#reset-chat");
  const chatState = root.querySelector("#chat-state");
  reset.onclick = () => {
    conversation.length = 0;
    root.querySelector("#coach-log").replaceChildren();
    chatState.textContent = "Prima domanda";
    reset.hidden = true;
  };
  root.querySelector("#coach-form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget,
      button = form.querySelector("button"),
      question = form.question.value.trim();
    if (!question) return;
    button.disabled = true;
    try {
      reset.disabled = true;
      const { diameter, basket } = state.settings;
      const context = JSON.stringify({
        coffee: { name: coffee.name, roast: coffee.roast, recipe: coffee.recipe },
        equipment: { diameter, basket },
        recentShots,
        best,
        recommendation,
        conversation: conversation.slice(-5),
        question,
      });
      if (context.length > 30000) throw new Error("Contesto troppo lungo. Accorcia la domanda o avvia una nuova conversazione.");
      const answer = await ai({ type: "coach", context });
      if (!form.isConnected) return;
      conversation.push({ question, answer });
      reset.hidden = false;
      chatState.textContent = conversation.length === 1 ? "Chat in corso · 1 scambio in memoria" : `Chat in corso · ${Math.min(5, conversation.length)} scambi in memoria su ${conversation.length}`;
      root.querySelector("#coach-log").innerHTML = conversation
        .map(
          (turn) =>
            `<p><strong>Tu:</strong> ${esc(turn.question)}</p><p><strong>Coach:</strong> ${esc(turn.answer)}</p>`,
        )
        .join("");
      form.question.value = "";
    } catch (error) {
      actions.toast(error.message || "Coach non disponibile.");
    } finally {
      reset.disabled = false;
      button.disabled = false;
    }
  };
}
function download(name, text, type) {
  if (window.AndroidExport?.save) return window.AndroidExport.save(name, text);
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function renderSettings(root, state, actions) {
  root.innerHTML = `<section class="coffee-page stack"><div class="row"><h1>Impostazioni</h1><button class="secondary" id="settings-back">Indietro</button></div><div class="columns"><div><form id="settings-form" class="panel stack"><h2>Attrezzatura e tema</h2><label>Diametro portafiltro (mm)<input type="number" name="diameter" min="1" step="0.1" required value="${esc(state.settings.diameter)}"></label><label>Cestello (g)<input type="number" name="basket" min="1" step="0.1" required value="${esc(state.settings.basket)}"></label><label>Tema<select name="theme"><option value="system">Sistema</option><option value="light">Chiaro</option><option value="dark">Scuro</option></select></label><button class="primary">Salva impostazioni</button></form><div class="panel stack"><h2>I tuoi dati</h2><p class="muted">Esporta un backup completo o importa un backup precedente.</p><div class="row"><button class="secondary" id="export-json">Esporta JSON</button><button class="secondary" id="export-csv">Esporta CSV</button></div><label>Importa JSON o CSV<input id="import-file" type="file" accept=".json,.csv,application/json,text/csv"></label></div></div><div id="ai-settings" class="panel stack ai-settings"><div><h2>ChatGPT</h2><p class="muted">Collega ChatGPT per usare il coach e riconoscere il caffè dalle foto.</p></div><p class="muted">L’accesso si completa nel browser. L’uso dipende dal piano, dai limiti e dagli eventuali crediti del tuo account. Foto e conversazioni sono inviate a OpenAI con il tuo consenso.</p><div id="ai-status" class="ai-status" role="status">Verifica del collegamento…</div><div id="ai-controls" class="row"></div><div id="ai-models" class="stack"></div></div></div></section>`;
  setupAISettings(root, actions);
  root.querySelector("#settings-back").onclick = () => actions.go("coffee");
  const form = root.querySelector("#settings-form");
  form.theme.value = state.settings.theme;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (
      save(actions, {
        ...state,
        settings: {
          ...state.settings,
          diameter: Number(form.diameter.value),
          basket: Number(form.basket.value),
          theme: form.theme.value,
        },
      })
    )
      actions.toast("Impostazioni salvate.");
  };
  root.querySelector("#export-json").onclick = () => {
    try {
      download("espresso-lab.json", exportJSON(state), "application/json");
    } catch (e) {
      actions.toast(e.message);
    }
  };
  root.querySelector("#export-csv").onclick = () => {
    try {
      download("espresso-lab.csv", exportCSV(state), "text/csv;charset=utf-8");
    } catch (e) {
      actions.toast(e.message);
    }
  };
  root.querySelector("#import-file").onchange = async (e) => {
    const input = e.currentTarget,
      file = input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!input.isConnected) return;
      const next = file.name.toLowerCase().endsWith(".csv")
        ? importCSV(text)
        : importJSON(text);
      if (
        confirm(
          "Sostituire tutti i dati attuali con il backup? Esporta prima i dati che vuoi conservare.",
        )
      ) {
        if (save(actions, next)) actions.toast("Backup importato.");
      }
    } catch (error) {
      actions.toast("Importazione non riuscita: " + error.message);
    } finally {
      input.value = "";
    }
  };
}

function setupAISettings(root, actions) {
  const statusEl = root.querySelector("#ai-status"),
    controls = root.querySelector("#ai-controls"),
    modelsEl = root.querySelector("#ai-models");
  let sequence = 0,
    attempt = 0,
    poll;
  const button = (label, action) => {
    const el = document.createElement("button");
    el.className = label === "Continua con ChatGPT" ? "primary" : "secondary";
    el.type = "button";
    el.textContent = label;
    el.onclick = action;
    controls.append(el);
  };
  const update = async (type = "status", extra = {}) => {
    const current = ++sequence;
    clearTimeout(poll);
    controls.innerHTML = "";
    modelsEl.innerHTML = "";
    if (type === "cancel" || type === "disconnect" || type === "select")
      attempt++;
    if (type === "select" || (type === "connect" && extra.newAccount)) {
      localStorage.removeItem("espresso-ai-coach-model");
      localStorage.removeItem("espresso-ai-recognition-model");
    }
    if (type === "connect") {
      const login = ++attempt;
      statusEl.textContent =
        "Completa l’accesso nel browser entro due minuti. Se necessario, tocca “Torna a Espresso Lab”.";
      modelsEl.innerHTML = "";
      button("Aggiorna stato", () => update());
      button("Annulla collegamento", () => update("cancel"));
      requestAI({ type, ...extra }, 630000)
        .then(() => {
          if (statusEl.isConnected && login === attempt) update();
        })
        .catch((error) => {
          if (statusEl.isConnected && login === attempt) {
            clearTimeout(poll);
            statusEl.textContent = error.message;
            controls.innerHTML = "";
            button("Riprova", () => update());
          }
        });
      poll = setTimeout(() => {
        if (statusEl.isConnected) update();
      }, 3000);
      return;
    }
    statusEl.textContent = "Verifica del collegamento…";
    try {
      const status = await requestAI(
        { type, ...extra },
        type === "disconnect" ? 60000 : 15000,
      );
      if (!statusEl.isConnected || current !== sequence) return;
      const connected =
        status.connected && status.authorized && !status.pending;
      statusEl.textContent = status.pending
        ? "Completa l’accesso nel browser entro due minuti. Se necessario, tocca “Torna a Espresso Lab”."
        : connected
          ? `Collegato${status.email ? ` · ${status.email}` : ""}`
          : status.connected
            ? "Account collegato, ma piano non autorizzato. Riprova l’accesso o usa un altro account."
            : "Non collegato";
      if (status.revoked === false)
        statusEl.textContent +=
          " La revoca remota non è riuscita; controlla le sessioni del tuo account ChatGPT.";
      if (
        !status.pending &&
        Array.isArray(status.accounts) &&
        status.accounts.length > 1
      ) {
        const label = document.createElement("label"),
          select = document.createElement("select");
        label.textContent = "Account ChatGPT";
        status.accounts.forEach((account) => {
          if (
            typeof account.id === "string" &&
            typeof account.label === "string"
          )
            select.add(new Option(account.label, account.id));
        });
        select.value = status.activeId || "";
        select.onchange = () => update("select", { accountId: select.value });
        label.append(select);
        controls.append(label);
      }
      if (status.pending) {
        button("Aggiorna stato", () => update());
        button("Annulla collegamento", () => update("cancel"));
        poll = setTimeout(() => {
          if (statusEl.isConnected) update();
        }, 3000);
      } else if (connected) {
        if (!localStorage.getItem("espresso-ai-welcome")) {
          const welcome = document.createElement("p");
          welcome.textContent =
            "ChatGPT è collegato. Ora puoi usare il coach e il riconoscimento delle foto nella sezione Caffè.";
          const dismiss = document.createElement("button");
          dismiss.className = "secondary";
          dismiss.textContent = "Ho capito";
          dismiss.onclick = () => {
            localStorage.setItem("espresso-ai-welcome", "1");
            welcome.remove();
            dismiss.remove();
          };
          controls.append(welcome, dismiss);
        }
        button("Aggiorna stato", () => update());
        button("Cambia account", () => update("connect", { newAccount: true }));
        button("Disconnetti", () => update("disconnect"));
        loadModels(current);
      } else {
        modelsEl.innerHTML = "";
        button(
          status.connected || status.activeId
            ? "Ricollega"
            : "Continua con ChatGPT",
          () => update("connect", { newAccount: false }),
        );
        if (status.connected || status.accounts?.length) {
          button("Altro account", () =>
            update("connect", { newAccount: true }),
          );
        }
        if (status.connected) {
          button("Disconnetti", () => update("disconnect"));
        }
        button("Aggiorna stato", () => update());
      }
    } catch (error) {
      if (!statusEl.isConnected || current !== sequence) return;
      statusEl.textContent = error.message || "Collegamento non disponibile.";
      button("Riprova", () => update());
      button("Ricollega", () => update("connect", { newAccount: false }));
      button("Altro account", () => update("connect", { newAccount: true }));
    }
  };
  const loadModels = async (current) => {
    try {
      const result = await requestAI({ type: "models" }, 40000);
      if (!modelsEl.isConnected || current !== sequence) return;
      const models = Array.isArray(result.models)
        ? result.models.filter((m) => typeof m === "string" && m)
        : [];
      modelsEl.innerHTML = `<p class="muted">Modelli disponibili per il tuo account. Automatico lascia scegliere all’app.</p>${[
        ["coach", "Modello Espresso Coach"],
        ["recognition", "Modello riconoscimento foto"],
      ]
        .map(
          ([type, label]) =>
            `<label>${label}<select data-model="${type}"><option value="">Automatico</option>${models.map((model) => `<option value="${esc(model)}">${esc(result.modelNames?.[model] || model)}</option>`).join("")}</select></label>`,
        )
        .join("")}`;
      modelsEl.querySelectorAll("select").forEach((select) => {
        const selected = selectedModel(select.dataset.model);
        if (selected && !models.includes(selected))
          select.add(new Option(`${selected} (non disponibile)`, selected));
        select.value = selected;
        select.onchange = () => {
          try {
            localStorage.setItem(
              `espresso-ai-${select.dataset.model}-model`,
              select.value,
            );
            actions.toast("Modello salvato.");
          } catch {
            actions.toast("Impossibile salvare il modello.");
          }
        };
      });
    } catch (error) {
      if (modelsEl.isConnected && current === sequence) {
        modelsEl.textContent = `Modelli non disponibili: ${error.message}`;
        const reconnect = document.createElement("button");
        reconnect.type = "button";
        reconnect.className = "secondary";
        reconnect.textContent = "Ricollega";
        reconnect.onclick = () => update("connect", { newAccount: false });
        modelsEl.append(reconnect);
      }
    }
  };
  if (!available()) {
    statusEl.textContent =
      "Disponibile solo nell’app Android. La versione web funziona offline senza AI.";
    return;
  }
  update();
}
