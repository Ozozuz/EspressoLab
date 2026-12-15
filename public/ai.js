const pending = new Map();

export function available() {
  return typeof window.AndroidAI?.ask === "function";
}

export function requestAI(payload, timeout = 120000) {
  if (!available())
    return Promise.reject(
      new Error("ChatGPT è disponibile solo nell’app Android."),
    );
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("La richiesta ha impiegato troppo tempo. Riprova."));
    }, timeout);
    pending.set(id, (value) => {
      clearTimeout(timer);
      try {
        const result = JSON.parse(value);
        if (!result || typeof result !== "object") throw new Error();
        if (result.error) reject(new Error(result.error));
        else resolve(result);
      } catch {
        reject(new Error("Risposta AI non valida."));
      }
    });
    try {
      window.AndroidAI.ask(id, JSON.stringify(payload));
    } catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      reject(error);
    }
  });
}

if (typeof window !== "undefined")
  window.androidAIResult = (id, value) => {
    const callback = pending.get(id);
    if (callback) {
      pending.delete(id);
      callback(value);
    }
  };

export function selectedModel(type) {
  return localStorage.getItem(`espresso-ai-${type}-model`) || "";
}
