import { NEW_OR_UPDATED_TASKS_KEY } from "./constants.js";
import { resetAgendaColleagueRemindersListUi } from "./agenda-colleague-reminders-ui.js";
import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { tomorrowDateInputValue } from "./date-utils.js";
import { normalizeUserId } from "./user-id.js";

const PLANNED_NOT_TOMORROW_LABEL_CLASS = "planned-tasks-not-tomorrow__label";

function readNewOrUpdatedTasksFromStorage() {
  try {
    const raw = JSON.parse(localStorage.getItem(NEW_OR_UPDATED_TASKS_KEY) || "null");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeNewOrUpdatedTasksToStorage(tasks) {
  localStorage.setItem(NEW_OR_UPDATED_TASKS_KEY, JSON.stringify(tasks));
}

/**
 * Удаляет запись из localStorage, соответствующую строке плана (только data-plan-source="local").
 */
function removeLocalTaskFromStorage(li) {
  if (li.dataset.planSource !== "local") {
    return;
  }
  const tasks = readNewOrUpdatedTasksFromStorage();
  const parentId = li.dataset.localParentTaskId;
  const taskId = li.dataset.localTaskId;
  const subTitle = li.dataset.subtaskTitle;
  const subDeadline = li.dataset.subtaskDeadline ?? "";

  if (parentId && subTitle != null) {
    const parent = tasks.find((t) => t.taskId === parentId);
    if (parent && Array.isArray(parent.decompositionTasks)) {
      let removed = false;
      parent.decompositionTasks = parent.decompositionTasks.filter((st) => {
        if (removed) {
          return true;
        }
        const same =
          String(st.title ?? "") === String(subTitle) &&
          String(st.deadline ?? "") === String(subDeadline);
        if (same) {
          removed = true;
          return false;
        }
        return true;
      });
    }
    writeNewOrUpdatedTasksToStorage(tasks);
    return;
  }

  if (taskId) {
    writeNewOrUpdatedTasksToStorage(tasks.filter((t) => t.taskId !== taskId));
  }
}

function removePlanRowAndSyncStorage(li) {
  removeLocalTaskFromStorage(li);
  li.remove();
}

export function initPlanTomorrowScreenInteractions() {
  const screen = document.querySelector('[data-screen="10"]');
  if (!screen) {
    return;
  }
  screen.addEventListener("click", (e) => {
    const btn = e.target.closest(".planned-task-row__remove");
    if (!btn || !screen.contains(btn)) {
      return;
    }
    const li = btn.closest("li.planned-task-row");
    if (!li) {
      return;
    }
    removePlanRowAndSyncStorage(li);
  });
}

/**
 * Сброс блока плана на завтра при новом прохождении ритуала (экран 1 → далее).
 * Не дергает API — список заново соберётся при входе на экран 10.
 */
export function resetPlanTomorrowScreenForNewRitual() {
  localStorage.removeItem(NEW_OR_UPDATED_TASKS_KEY);
  resetAgendaColleagueRemindersListUi();
  if (dom.addPlannedTaskTomorrowInput) {
    dom.addPlannedTaskTomorrowInput.value = "";
  }
  if (dom.plannedTasksNotTomorrowContainer) {
    dom.plannedTasksNotTomorrowContainer
      .querySelectorAll(`.${PLANNED_NOT_TOMORROW_LABEL_CLASS}`)
      .forEach((el) => el.remove());
  }
  if (dom.plannedTasksTomorrowList) {
    dom.plannedTasksTomorrowList.innerHTML = "";
  }
  if (dom.plannedTasksNotTomorrowList) {
    dom.plannedTasksNotTomorrowList.innerHTML = "";
  }
}

/** С экрана 10 по «Назад»: сброс данных из localStorage и перезагрузка списка с API. */
export async function clearPlanTomorrowScreenOnBack() {
  localStorage.removeItem(NEW_OR_UPDATED_TASKS_KEY);
  resetAgendaColleagueRemindersListUi();
  if (dom.addPlannedTaskTomorrowInput) {
    dom.addPlannedTaskTomorrowInput.value = "";
  }
  if (dom.plannedTasksNotTomorrowContainer) {
    dom.plannedTasksNotTomorrowContainer
      .querySelectorAll(`.${PLANNED_NOT_TOMORROW_LABEL_CLASS}`)
      .forEach((el) => el.remove());
  }
  if (dom.plannedTasksTomorrowList) {
    dom.plannedTasksTomorrowList.innerHTML = "";
  }
  if (dom.plannedTasksNotTomorrowList) {
    dom.plannedTasksNotTomorrowList.innerHTML = "";
  }
  await loadPlannedTasksFromDB();
}

export async function loadPlannedTasksFromDB() {
  if (!dom.plannedTasksTomorrowList) {
    return;
  }
  if (dom.plannedTasksNotTomorrowList) {
    dom.plannedTasksNotTomorrowList.innerHTML = "";
  }
  try {
    const q = new URLSearchParams({
      userId: getRitualUserId(),
      dueDate: tomorrowDateInputValue(),
      completed: "false",
    });
    const res = await fetch(`/api/planned-tasks?${q.toString()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.json();
    const rows = Array.isArray(raw) ? raw : [];

    const expectedUserId = getRitualUserId();
    const plannedSource = rows.filter((task) => {
      const rowUser = normalizeUserId(task.userId ?? task.user_id);
      return rowUser === expectedUserId;
    });

    dom.plannedTasksTomorrowList.innerHTML = "";
    plannedSource.forEach((task) => {
      const title = typeof task.title === "string" ? task.title.trim() : "";
      if (!title) {
        return;
      }
      const tid =
        typeof task.id === "string" && task.id.trim() ? task.id.trim() : null;
      appendPlannedTaskTomorrowItem(title, tid);
    });
  } catch (err) {
    console.error("Не удалось загрузить задачи с сервера:", err);
    dom.plannedTasksTomorrowList &&
      (dom.plannedTasksTomorrowList.innerHTML =
        '<li class="planned-load-error">Не удалось загрузить список неавершенных задач. Убедитесь, что API запущен (npm run server) и Parcel проксирует /api.</li>');
  }
}

/**
 * @param {string} taskText
 * @param {string} [stableId]
 * @param {string} [date]
 * @param {{ source?: 'api'|'local'|'manual'; localTaskId?: string; parentTaskId?: string; subtaskTitle?: string; subtaskDeadline?: string }} [planMeta]
 */
export function appendPlannedTaskTomorrowItem(
  taskText,
  stableId = `t-${Date.now()}`,
  date = tomorrowDateInputValue(),
  planMeta = {}
) {
  if (!dom.plannedTasksTomorrowList || !taskText) {
    return;
  }

  const listItem = document.createElement("li");
  listItem.className = "planned-task-row";
  const safeId =
    stableId != null && String(stableId).trim() ? String(stableId).trim() : `t-${Date.now()}`;
  listItem.id = safeId;

  const source = planMeta.source ?? "manual";
  listItem.dataset.planSource = source;
  if (planMeta.localTaskId) {
    listItem.dataset.localTaskId = planMeta.localTaskId;
  }
  if (planMeta.parentTaskId != null && planMeta.subtaskTitle != null) {
    listItem.dataset.localParentTaskId = planMeta.parentTaskId;
    listItem.dataset.subtaskTitle = planMeta.subtaskTitle;
    listItem.dataset.subtaskDeadline = planMeta.subtaskDeadline ?? "";
  }

  const titleSpan = document.createElement("span");
  titleSpan.className = "planned-task-row__title";
  titleSpan.textContent = taskText;

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.className = "planned-task-row__date";
  dateInput.value = date ?? "";

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "planned-task-row__remove btn btn--ghost";
  removeBtn.setAttribute("aria-label", "Удалить задачу");
  removeBtn.title = "Удалить";
  removeBtn.textContent = "×";

  listItem.appendChild(titleSpan);
  listItem.appendChild(dateInput);
  listItem.appendChild(removeBtn);

  const tomorrowNorm = tomorrowDateInputValue();
  const isOtherDay = date != null && String(date).trim() !== "" && date !== tomorrowNorm;

  if (isOtherDay && dom.plannedTasksNotTomorrowList) {
    dom.plannedTasksNotTomorrowList.appendChild(listItem);
  } else {
    dom.plannedTasksTomorrowList.appendChild(listItem);
  }
}

export function loadPlannedTasksFromLocalStorage() {
  if (!dom.plannedTasksTomorrowList) {
    return;
  }
  let plannedTasks = readNewOrUpdatedTasksFromStorage();

  for (const task of plannedTasks) {
    if (task.decomposition === "yes" && task.decompositionTasks?.length) {
      for (const sub of task.decompositionTasks) {
        appendPlannedTaskTomorrowItem(sub.title, `t-${Date.now()}`, sub.deadline);
      }
    } else {
      appendPlannedTaskTomorrowItem(task.task, task.taskId, task.postponeDate);
    }
  }
}

// не рабочая функция
export function showLabelForPlannedTasksNotTomorrow() {
  const container = dom.plannedTasksNotTomorrowContainer;
  const list = dom.plannedTasksNotTomorrowList;
  if (!container || !list) {
    return;
  }

  const existing = container.querySelector(`.${PLANNED_NOT_TOMORROW_LABEL_CLASS}`);
  if (existing) {
    existing.remove();
  }

  const tasks = list.querySelectorAll("li");
  if (tasks.length === 0) {
    return;
  }

  const label = document.createElement("span");
  label.className = `${PLANNED_NOT_TOMORROW_LABEL_CLASS} form-label`;
  label.textContent = "Новые задачи на последующие дни:";
  container.insertBefore(label, list);
}
