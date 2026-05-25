import { tomorrowDateInputValue } from "./date-utils.js";

const AGENDA_MESSAGES_STORAGE_KEY = "agenda-messages";

function readAgendaMessagesForPlanUi() {
  try {
    const raw = JSON.parse(localStorage.getItem(AGENDA_MESSAGES_STORAGE_KEY) || "null");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function buildColleagueReminderLine(entry) {
  const to = String(entry?.to ?? "").trim();
  const what = String(entry?.what ?? "").trim();
  const deadline = String(entry?.deadline ?? entry?.ded ?? "").trim();
  const who = to || "адресат не указан";
  const plan = what || "действие не указано";
  const until = deadline || "дата не указана";
  return `Ответить: ${who} — ${plan}. Срок по вопросу — ${until}.`;
}

/** Сброс списка на экране 10 (пустое состояние, без чтения localStorage). */
export function resetAgendaColleagueRemindersListUi() {
  const ul = document.getElementById("agenda-colleague-reminders-list");
  if (!ul) {
    return;
  }
  ul.innerHTML = "";
  const empty = document.createElement("li");
  empty.className = "agenda-colleague-reminders__empty";
  empty.setAttribute("role", "status");
  empty.textContent = "Нет напоминаний из плана ответов на завтра";
  ul.appendChild(empty);
}

/**
 * Заполняет отдельный список на экране 10 из localStorage «agenda-messages».
 * id строки: p-${Date.now()} с уникальным смещением по индексу.
 */
export function renderAgendaColleagueRemindersListFromStorage() {
  const ul = document.getElementById("agenda-colleague-reminders-list");
  if (!ul) {
    return;
  }
  const items = readAgendaMessagesForPlanUi();
  if (items.length === 0) {
    resetAgendaColleagueRemindersListUi();
    return;
  }
  ul.innerHTML = "";
  const reminderDate = tomorrowDateInputValue();
  const t0 = Date.now();
  items.forEach((entry, i) => {
    const li = document.createElement("li");
    li.className = "planned-task-row agenda-colleague-reminder-row";
    li.id = `p-${t0 + i}`;
    li.dataset.date = reminderDate;

    const titleSpan = document.createElement("span");
    titleSpan.className = "planned-task-row__title";
    titleSpan.textContent = buildColleagueReminderLine(entry);

    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.className = "planned-task-row__date";
    dateInput.value = reminderDate;
    dateInput.readOnly = true;
    dateInput.title = "Дата напоминания (завтра)";
    dateInput.setAttribute("aria-label", "Дата напоминания на завтра");

    li.appendChild(titleSpan);
    li.appendChild(dateInput);
    ul.appendChild(li);
  });
}
