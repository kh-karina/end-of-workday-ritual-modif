import { getRitualUserId } from "./ritual-context.js";
import { localDateInputValue } from "./date-utils.js";

import { dom } from "./dom.js";

function getSatisfactionStored() {
    const satisfactionStored = localStorage.getItem("satisfactionStored");
    if (!satisfactionStored) {
        return null;
    }
    return Number(satisfactionStored);
}

export async function sendSatisfactionToApi() {
    const satisfactionStored = getSatisfactionStored();
    if (!satisfactionStored) {
      return;
    }
    try {
      const res = await fetch("/api/satisfaction", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: getRitualUserId(),
          dateSatisfaction: localDateInputValue(),
          satisfaction: satisfactionStored,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
        console.error("Не удалось отправить уровень удовлетворенности:", err);
    }
}

let started = false;

export function initSatisfactionScale() {
  const root = document.getElementById("scale-container");
  if (!root || started) {
    return;
  }
  started = true;

  root.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn || !root.contains(btn)) {
      return;
    }

    root.querySelectorAll("button").forEach((b) => {
      b.classList.remove("is-selected");
      b.setAttribute("aria-pressed", "false");
    });

    btn.classList.add("is-selected");
    btn.setAttribute("aria-pressed", "true");
    localStorage.setItem("satisfactionStored", btn.textContent.trim());
    dom.confirmSatisfactionBtn.disabled = false;
  });

}