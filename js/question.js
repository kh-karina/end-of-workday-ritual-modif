import { dom } from "./dom.js";
import { getRitualUserId } from "./ritual-context.js";
import { normalizeUserId } from "./user-id.js";

export function syncDetachmentScaleButton() {
    if (!dom.completeDetachmentScaleBtn || !dom.detachmentScaleInputs?.length) {
      return;
    }
  
    const requiredGroups = ["detachment-1", "detachment-2", "detachment-3", "detachment-4"];
    const allGroupsAnswered = requiredGroups.every((groupName) =>
      document.querySelector(`input[name="${groupName}"]:checked`)
    );
  
    dom.completeDetachmentScaleBtn.disabled = !allGroupsAnswered;
  }


  export async function logDetachmentToApi() {
    const ritualUserId = getRitualUserId();
    const userId = normalizeUserId(ritualUserId);
    const ques1 = document.querySelector(`input[name="detachment-1"]:checked`).value;
    const ques2 = document.querySelector(`input[name="detachment-2"]:checked`).value;
    const ques3 = document.querySelector(`input[name="detachment-3"]:checked`).value;
    const ques4 = document.querySelector(`input[name="detachment-4"]:checked`).value;
    if (!ques1 || !ques2 || !ques3 || !ques4) {
        throw new Error("All questions must be answered");
    }
    try {   
        await fetch("/api/detachment", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ userId, ques1, ques2, ques3, ques4 }),
        });
    } catch (error) {
        console.error("Error in logDetachmentToApi:", error);
    }
}