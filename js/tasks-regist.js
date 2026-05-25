import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { normalizeUserId } from "./user-id.js";

export async function saveInitialTasksToApi() {
  if (!dom.plannedTaskListReg) {
    return;
  }

  const tasksInit = [];
  document.querySelectorAll(".reg-day-group").forEach((item) => {
    const dayTasksList = item.querySelector("ul");
    if (!dayTasksList) {
      return;
    }

    dayTasksList.querySelectorAll(".reg-task-item").forEach((task) => {
      const taskTextNode = task.querySelector("span");
      if (!taskTextNode) {
        return;
      }

      const taskText = taskTextNode.textContent;
      const taskId = taskTextNode.id;
      const taskDate = item.dataset.taskDate;

      tasksInit.push({
        title: taskText,
        date: taskDate,
        userId: normalizeUserId(getRitualUserId()),
        id: taskId,
      });
    });
  });

  const response = await fetch("/api/tasks/final", {
    method: "POST",
    body: JSON.stringify(tasksInit),
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error("Failed to save initial tasks to API");
  }

  await response.json();
}

export function activateSaveInitialTasksButton() {
    if (!dom.saveInitialTasksBtn) {
        return;
    }
    const allTasks = document.querySelectorAll(".reg-task-item");
    if (allTasks.length === 0) {
        return;
    }
    dom.saveInitialTasksBtn.disabled = false;
}