import { NEW_OR_UPDATED_TASKS_KEY } from "./constants.js";
import { getRitualUserId } from "./ritual-context.js";

export async function renderFinalTasksList() {
    const finalTasksList = document.querySelectorAll(".planned-task-row");
    const finalTasks = [];
    const userId = getRitualUserId();
    finalTasksList.forEach(task => {
        const title = task.querySelector(".planned-task-row__title");
        const date = task.querySelector(".planned-task-row__date");
        const id = task.id;
        finalTasks.push({
            userId: userId,
            title: title.textContent,
            date: date.value,
            id: id,
        });
    });
    const res = await fetch(`/api/tasks/final`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(finalTasks), 
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
    
}

/**
 * Помечает в БД исходные незавершённые задачи (экран 9) как удалённые (is_deleted).
 * Родительская строка всегда снимается с «открытых»: и без декомпозиции, и когда
 * decompositionTasks не пустой — подзадачи уходят в финальный план отдельными строками.
 */
export async function deleteFinalTasksFromDB() {
  const raw = localStorage.getItem(NEW_OR_UPDATED_TASKS_KEY);
  if (!raw) {
    return;
  }
  let tasksArray;
  try {
    tasksArray = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(tasksArray)) {
    return;
  }
  const removedIds = new Set();
  for (const task of tasksArray) {
    const id = task?.taskId;
    if (!id || typeof id !== "string") {
      continue;
    }
    removedIds.add(id);
  }
  const removedTasks = [...removedIds];
  if (removedTasks.length === 0) {
    return;
  }
  const res = await fetch(`/api/tasks/remove`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(removedTasks),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}