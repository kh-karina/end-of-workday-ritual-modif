import { dom } from "./dom.js";
export async function addMotivationToApi() {

    if (!dom.goodbyeQuote) {
        return;
    }

      // Отправляем запрос на сервер
    const response = await fetch("/api/motivation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({role: "user", content: "Напиши убедительную мотивацию на 2–3 предложения о том, почему жизнь не заканчивается на работе. Без общих фраз про «смысл» и «счастье». Опиши конкретные вещи: отдых, семью, хобби, сон. Приведи простой, житейский пример. Язык — русский."}),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to add motivation: ${response.status}`);
      }
      
      const data = await response.json();
      dom.goodbyeQuote.textContent = data.content;
  }