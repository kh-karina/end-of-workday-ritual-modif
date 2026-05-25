import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { normalizeUserId } from "./user-id.js";

const HAPPY_ACTIVITY_SUBMIT_LIMIT = 5;
const HAPPY_ACTIVITY_SUBMIT_COUNT_KEY = "happy-activity-submit-count";

function getHappyActivitySubmitCount() {
  const stored = Number.parseInt(sessionStorage.getItem(HAPPY_ACTIVITY_SUBMIT_COUNT_KEY) ?? "0", 10);
  return Number.isNaN(stored) ? 0 : stored;
}

function setHappyActivitySubmitCount(value) {
  sessionStorage.setItem(HAPPY_ACTIVITY_SUBMIT_COUNT_KEY, String(value));
}

function showHappyActivityLimitHint(text) {
  if (!dom.addHappyActivityBtn) {
    return;
  }

  let hint = document.getElementById("happy-activity-limit-hint");
  if (!hint) {
    hint = document.createElement("p");
    hint.id = "happy-activity-limit-hint";
    hint.className = "happy-activity-limit-hint";
    dom.addHappyActivityBtn.insertAdjacentElement("afterend", hint);
  }
  hint.textContent = text;
}

function getHappyActivityLoadingElement() {
  if (!dom.addHappyActivityBtn) {
    return null;
  }

  let loader = document.getElementById("happy-activity-loading");
  if (!loader) {
    loader = document.createElement("div");
    loader.id = "happy-activity-loading";
    loader.className = "happy-activity-loading is-hidden";
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-live", "polite");
    loader.innerHTML = `
      <span class="happy-activity-loading__spinner" aria-hidden="true"></span>
      <span class="happy-activity-loading__text">Подбираем идею, пожалуйста, подождите...</span>
    `;
    dom.addHappyActivityBtn.insertAdjacentElement("afterend", loader);
  }
  return loader;
}

function setHappyActivityLoading(isLoading) {
  const loader = getHappyActivityLoadingElement();
  if (!loader || !dom.addHappyActivityBtn) {
    return;
  }

  loader.classList.toggle("is-hidden", !isLoading);
  dom.addHappyActivityBtn.disabled = isLoading || getHappyActivitySubmitCount() >= HAPPY_ACTIVITY_SUBMIT_LIMIT;
}

function applyHappyActivityChoiceVisibility() {
  if (!dom.isHappyActivity) {
    return;
  }
  const wantsPlanning = dom.isHappyActivity.value === "no";
  if (dom.happyActivityContainer) {
    dom.happyActivityContainer.classList.toggle("is-hidden", !wantsPlanning);
  }
  if (dom.happyActivityNameContainer) {
    dom.happyActivityNameContainer.classList.toggle("is-hidden", wantsPlanning);
  }
}

/** Сброс выбора «Да/Нет» и связанных полей при обновлении страницы или новом ритуале. */
export function resetHappyActivityScreenForNewRitual() {
  sessionStorage.removeItem(HAPPY_ACTIVITY_SUBMIT_COUNT_KEY);
  localStorage.removeItem("happy-activity-context");
  countAPIRequestsforNow = 0;

  if (dom.isHappyActivity) {
    dom.isHappyActivity.value = "";
  }
  if (dom.happyActivityDescription) {
    dom.happyActivityDescription.value = "";
  }
  if (dom.happyActivityName) {
    dom.happyActivityName.value = "";
  }
  if (dom.happyActivityResponse) {
    dom.happyActivityResponse.textContent = "";
    dom.happyActivityResponse.classList.add("is-hidden");
  }
  if (dom.happyActivityContainer) {
    dom.happyActivityContainer.classList.add("is-hidden");
  }
  if (dom.happyActivityNameContainer) {
    dom.happyActivityNameContainer.classList.add("is-hidden");
  }
  if (dom.addHappyActivityBtn) {
    dom.addHappyActivityBtn.textContent = "Подобрать активность";
    dom.addHappyActivityBtn.disabled = false;
  }
  if (dom.nextAfterHappyActivityBtn) {
    dom.nextAfterHappyActivityBtn.disabled = true;
  }

  const limitHint = document.getElementById("happy-activity-limit-hint");
  if (limitHint) {
    limitHint.remove();
  }
  const loader = document.getElementById("happy-activity-loading");
  if (loader) {
    loader.classList.add("is-hidden");
  }
}

export function initHappyActivityScreenInteractions() {
  if (!dom.isHappyActivity) {
    return;
  }
  resetHappyActivityScreenForNewRitual();
  dom.isHappyActivity.addEventListener("change", applyHappyActivityChoiceVisibility);
}

let countAPIRequestsforNow = 0;

export async function addHappyActivityToApi() {
    const submitCount = getHappyActivitySubmitCount();
    if (submitCount >= HAPPY_ACTIVITY_SUBMIT_LIMIT) {
      if (dom.addHappyActivityBtn) {
        dom.addHappyActivityBtn.disabled = true;
      }
      showHappyActivityLimitHint("Вы уже отправили 5 запросов за эту сессию. Выберите первую подходящую идею и переходите дальше.");
      return;
    }

    const nextSubmitCount = submitCount + 1;
    countAPIRequestsforNow = countAPIRequestsforNow + 1;

    if (countAPIRequestsforNow === 1) {
      dom.addHappyActivityBtn.textContent = "Ответить на предложение";}
    setHappyActivitySubmitCount(nextSubmitCount);
    const attemptsLeft = HAPPY_ACTIVITY_SUBMIT_LIMIT - nextSubmitCount;
    showHappyActivityLimitHint(
      attemptsLeft > 0
        ? `Не тратьте много времени на придумывание приятной активности. Осталось попыток: ${attemptsLeft}.`
        : "Это была последняя попытка в этой сессии. Выберите вариант и переходите дальше."
    );
    if (dom.addHappyActivityBtn && nextSubmitCount >= HAPPY_ACTIVITY_SUBMIT_LIMIT) {
      dom.addHappyActivityBtn.disabled = true;
    }

    try {
      setHappyActivityLoading(true);
      // Получаем существующий контекст
      const existingContext = localStorage.getItem("happy-activity-context");
      let happyActivity = existingContext ? JSON.parse(existingContext) : [{
        role: "system",
        content: "Ты должен помочь пользователю выбрать приятное занятие после работы, которое может принести ему удовольствие и помочь ему расслабиться. Пользователь отвечает на вопросы о том, что он хотел бы сделать после работы. Отвечай на русском языке, не больше двух предложений.",
      }];
      
      // Проверяем наличие dom и его свойства
      if (!dom || !dom.happyActivityDescription || !dom.happyActivityDescription.value) {
        console.error("DOM element happyActivityDescription not found or empty");
        return;
      }
      
      // Добавляем новое сообщение пользователя
      happyActivity.push({
        role: "user",
        content: dom.happyActivityDescription.value,
      });
      
      // Сохраняем обновлённый контекст
      localStorage.setItem("happy-activity-context", JSON.stringify(happyActivity));
      
      // Отправляем запрос на сервер
      const response = await fetch("/api/happy-activity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(happyActivity),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to add happy activity: ${response.status}`);
      }
      
      const data = await response.json();

      // Добавляем ответ ассистента
      happyActivity.push({
        role: "assistant",
        content: data.content,
      });
      
      // Сохраняем обновлённый контекст с ответом
      localStorage.setItem("happy-activity-context", JSON.stringify(happyActivity));
      
      // Очищаем поле ввода (если нужно)
      if (dom.happyActivityDescription) {
        dom.happyActivityDescription.value = "";
      }
      
      dom.happyActivityResponse.textContent = data.content;
      dom.happyActivityResponse.classList.remove("is-hidden");
      showFinishButton();
      return data.content;
      
    } catch (error) {
      console.error("Error in addHappyActivityToApi:", error);
      throw error;
    } finally {
      setHappyActivityLoading(false);
    }
  }


export function showFinishButton() {
    const hasHappyActivityResponse = dom.happyActivityResponse.textContent.length > 0;
    dom.happyActivityNameContainer.classList.toggle("is-hidden", !hasHappyActivityResponse);
}

export function activateFinishButton() {
    if (!dom.happyActivityName) {
        return;
    }
        dom.happyActivityName.addEventListener("input", () => {
            const hasHappyActivityName = dom.happyActivityName.value.length > 0;
            dom.nextAfterHappyActivityBtn.disabled = !hasHappyActivityName;
        });
}

export async function logHappyActivityNameToApi() {
    const ritualUserId = getRitualUserId();
    const userId = normalizeUserId(ritualUserId);
    const happyActivityName = dom.happyActivityName.value;
    if (!happyActivityName) {
        throw new Error("Happy activity name is empty");
    }
    const context = localStorage.getItem("happy-activity-context");
    let contextNormalized = [];
    if (context && context.length > 0) {
      try {
        contextNormalized = JSON.parse(context);
      } catch (error) {
        console.warn("Failed to parse happy-activity-context, sending empty context instead.", error);
      }
    }
    try {
        await fetch("/api/happy-activity-name-logging", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ userId, happyActivityName, context: contextNormalized }),
        });
    } catch (error) {
        console.error("Error in logHappyActivityNameToApi:", error);
    }
}