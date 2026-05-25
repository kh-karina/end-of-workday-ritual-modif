import { dom } from "./dom.js";

let messageCount = 0;

export function appendMessageItem(messageText) {
  if (!messageText || !dom.manualMessageList) {
    return;
  }

  messageCount += 1;
  const messageId = `message-${messageCount}`;

  const messageItem = document.createElement("li");
  messageItem.id = messageId;
  messageItem.className = "message-list-item__added";

  const textEl = document.createElement("span");
  textEl.className = "message-list-item__text";
  textEl.textContent = messageText;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "btn btn--ghost message-list-item__remove";
  removeBtn.textContent = "Удалить";
  removeBtn.setAttribute("aria-label", "Удалить сообщение из списка");
  removeBtn.addEventListener("click", () => {
    messageItem.remove();
  });

  messageItem.appendChild(textEl);
  messageItem.appendChild(removeBtn);
  dom.manualMessageList.appendChild(messageItem);
}

export function saveMessagesLocally() {
    const messagesInserted = [];
  
    if (dom.manualMessageList) {
      const messages = dom.manualMessageList.querySelectorAll("li");
      messages.forEach((message) => {
            const textElement = message.querySelector("span.message-list-item__text");
            const messageText = textElement ? textElement.innerText.trim() : '';
            messagesInserted.push({ 
            text: messageText,
                id: message.id
            });
        });
    }
    localStorage.setItem("messagesInserted", JSON.stringify(messagesInserted));
}