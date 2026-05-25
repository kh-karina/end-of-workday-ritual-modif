import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { localDateInputValue } from "./date-utils.js";
import { normalizeUserId } from "./user-id.js";
import { appendActivityItem } from "./task-list.js";



export async function loadTasksFromApi() {
  if (!dom.plannedActivityList) {
    return;
  }

  try {
    const q = new URLSearchParams({
      userId: getRitualUserId(),
      dueDate: localDateInputValue(),
    });
    const res = await fetch(`/api/tasks?${q.toString()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.json();
    if (!Array.isArray(raw)) {
      return;
    }

    if (raw.length === 0) {
      dom.plannedActivityList.innerHTML = '<li style="text-align: center; color: #6b7280; font-size: 0.9rem;" >У вас нет запланированных задач на сегодня. Введите вручную.</li>';
      return;
    }

    const expectedUserId = getRitualUserId();
    const plannedSource = raw.filter((task) => {
      const rowUser = normalizeUserId(task.userId ?? task.user_id);
      return rowUser === expectedUserId;
    });

    dom.plannedActivityList.innerHTML = "";
    plannedSource.forEach((task) => {
      const title = typeof task.title === "string" ? task.title.trim() : "";
      if (!title) {
        return;
      }
      const tid =
        typeof task.id === "string" && task.id.trim() ? task.id.trim() : null;
      appendActivityItem(title, "planned", Boolean(task.completed), tid);
    });
  } catch (err) {
    console.error("Не удалось загрузить задачи с сервера:", err);
    dom.plannedActivityList.innerHTML =
      '<li class="planned-load-error">Не удалось загрузить список задач. Убедитесь, что API запущен (npm run server) и Parcel проксирует /api.</li>';
  }
}


export async function sendCompletedTasksToApi() {
  const checkedTasks = localStorage.getItem("checkedTasks");
  const checkedTasksArray = JSON.parse(checkedTasks);
  const completedTasks = [];
  if (!checkedTasksArray || !Array.isArray(checkedTasksArray)) {
    return;
  }
  checkedTasksArray.forEach((task) => {
    if (task.progress !== 100) {
      return;
    }
    if (task.type !== "planned") {
      return;
    }
    completedTasks.push({
      id: task.taskId,
      userId: task.userId,
      completed: true,
      dueDate: localDateInputValue(),
      title: task.title,
    });
  });
  if (completedTasks.length === 0) {
    return;
  }
  const res = await fetch(`/api/tasks/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(completedTasks), 
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}