import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";

export function updateCheckedTasks() {
  const checkedTasks = [];

  if (dom.manualActivityList) {
    const manualItems = dom.manualActivityList.querySelectorAll("li");
    manualItems.forEach((item) => {
      const checkbox = item.querySelector('input[type="checkbox"]');
      const label = item.querySelector("label");
      if (checkbox && checkbox.checked && label) {
        checkedTasks.push({
          title: label.textContent,
          type: "manual",
          progress: 0,
          taskId: `p-${Date.now()}`,
          userId: getRitualUserId()
        });
      }
    });
  }

  if (dom.plannedActivityList) {
    const plannedItems = dom.plannedActivityList.querySelectorAll("li");
    plannedItems.forEach((item) => {
      const checkbox = item.querySelector('input[type="checkbox"]');
      const label = item.querySelector("label");
      if (checkbox && checkbox.checked && label) {
        checkedTasks.push({
          title: label.textContent,
          type: "planned",
          progress: 0,
          taskId: item.querySelector('input[type="checkbox"]').id,
          userId: getRitualUserId(),
        });
      }
    });
  }
  localStorage.setItem("checkedTasks", JSON.stringify(checkedTasks));
}

export function displayProgressTasks() {
  const container = document.getElementById("progress-tasks-container");

  if (!container) {
    return;
  }
  const raw = localStorage.getItem("checkedTasks");
  const checkedTasks = raw ? JSON.parse(raw) : [];

  if (!Array.isArray(checkedTasks) || checkedTasks.length === 0) {
    container.innerHTML =
      "<p style='text-align: center; color: #6b7280;'>Нет отмеченных задач.<br>Вернитесь назад и добавьте задачи.</p>";
    dom.confirmProgressBtn.disabled = true;
    return;
  }

  container.innerHTML = "";
  dom.confirmProgressBtn.disabled = false;

  for (let i = 0; i < checkedTasks.length; i++) {
    const task = checkedTasks[i];

    const taskDiv = document.createElement("div");
    taskDiv.className = "progress-task-item";

    const titleDiv = document.createElement("div");
    titleDiv.className = "task-title";
    titleDiv.textContent = task.title;

    const progressContainer = document.createElement("div");
    progressContainer.className = "progress-bar-container";

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = 0;
    slider.max = 100;
    slider.step = 5;
    slider.value = task.progress;
    slider.id = task.taskId;

    const valueSpan = document.createElement("span");
    valueSpan.className = "progress-value";
    valueSpan.textContent = task.progress + "%";

    slider.addEventListener("input", function (e) {
      const val = e.target.value;
      task.progress = Number(val);
      valueSpan.textContent = val + "%";
    });

    progressContainer.appendChild(slider);
    progressContainer.appendChild(valueSpan);

    taskDiv.appendChild(titleDiv);
    taskDiv.appendChild(progressContainer);
    container.appendChild(taskDiv);

  }
}


let started_progress_tasks = false;

export function updateProgressTasks() {
  const root = document.getElementById("progress-tasks-container");
  if (!root || started_progress_tasks) {
    return;
  }
  started_progress_tasks = true;
  root.addEventListener("input", (event) => {
    const slider = event.target.closest("input[type='range']");
 
    if (!slider) {
      return;
    }
    const value = slider.value;
    const taskId = slider.id;
    const checkedTasks = JSON.parse(localStorage.getItem("checkedTasks"));
    checkedTasks.forEach(task => {
      if (task.taskId === taskId) {
        task.progress = Number(value);
      }
    });
    localStorage.setItem("checkedTasks", JSON.stringify(checkedTasks));
  });
   
 }


export async function sendProgressTasksToApi() {
  const raw = localStorage.getItem("checkedTasks");
  const localCheckedTasks = raw ? JSON.parse(raw) : [];
  if (!localCheckedTasks.length) {
    return;
  }
  try {
    const res = await fetch("/api/progress", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(localCheckedTasks),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    console.error("Не удалось отправить прогресс задач:", err);
  }
}

