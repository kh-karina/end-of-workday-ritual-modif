import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { localDateInputValue } from "./date-utils.js";
import { normalizeUserId } from "./user-id.js";
import { appendOpenedTaskItem } from "./opened-tasks.js";



export async function loadOpenedTasksFromApi() {
  if (!dom.openedTaskPlannedList) {
    return;
  }

  try {
    const q = new URLSearchParams({
      userId: getRitualUserId(),
      dueDate: localDateInputValue(),
      completed: "false",
    });
    const res = await fetch(`/api/opened-tasks?${q.toString()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.json();
    if (!Array.isArray(raw)) {
      return;
    }
    if (raw.length === 0) {
      dom.openedTaskPlannedList.innerHTML =
        '<li class="planned-load-error" style="text-align: center; color: #6b7280; font-size: 0.9rem;">В списке задач не осталось незавершенных задач на сегодня. Если такие есть, внесите их вручную.</li>';
      return;
    }
    const expectedUserId = getRitualUserId();
    const plannedSource = raw.filter((task) => {
      const rowUser = normalizeUserId(task.userId ?? task.user_id);
      return rowUser === expectedUserId;
    });

    dom.openedTaskPlannedList.innerHTML = "";
    plannedSource.forEach((task) => {
      const title = typeof task.title === "string" ? task.title.trim() : "";
      if (!title) {
        return;
      }
      const tid =
        typeof task.id === "string" && task.id.trim() ? task.id.trim() : null;
      appendOpenedTaskItem(title, "planned", Boolean(task.completed), tid);
    });
  } catch (err) {
    console.error("Не удалось загрузить задачи с сервера:", err);
    dom.openedTaskPlannedList.innerHTML =
      '<li class="planned-load-error">Не удалось загрузить список неавершенных задач. Убедитесь, что API запущен (npm run server) и Parcel проксирует /api.</li>';
  }
}


