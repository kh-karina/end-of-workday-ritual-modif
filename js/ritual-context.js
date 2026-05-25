import { dom } from "./dom.js";
import { BASE_DATE_STORAGE_KEY, USER_STORAGE_KEY } from "./constants.js";
import { normalizeUserId } from "./user-id.js";

function getTodayInputValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getRitualBaseDateForHint() {
  if (dom.ritualBaseDateInput?.value) {
    const parsed = new Date(`${dom.ritualBaseDateInput.value}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export function refreshPlannedDueHint() {
  if (!dom.plannedDueHint) {
    return;
  }
  const baseDate = getRitualBaseDateForHint();
  dom.plannedDueHint.textContent = `Ритуал завершения рабочего дня от ${baseDate.toLocaleDateString("ru-RU", { dateStyle: "long" })}`;
}

export function initRitualContextInputs() {
  if (dom.ritualUserIdInput) {
    const stored = localStorage.getItem(USER_STORAGE_KEY);
    dom.ritualUserIdInput.value = normalizeUserId(stored) || "demo-user";
  }

  if (dom.ritualBaseDateInput) {
    const storedDate = localStorage.getItem(BASE_DATE_STORAGE_KEY);
    dom.ritualBaseDateInput.value = storedDate || getTodayInputValue();
  }

  refreshPlannedDueHint();
}


export function getRitualUserId() {
  if (dom.ritualUserIdInput && dom.ritualUserIdInput.value.trim()) {
    return normalizeUserId(dom.ritualUserIdInput.value);
  }
  return normalizeUserId(localStorage.getItem(USER_STORAGE_KEY)) || "demo-user";
}
