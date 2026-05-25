import { getRitualUserId } from "./ritual-context.js";
import { normalizeUserId } from "./user-id.js";

export async function logRitualStep(step) {
  const ritualUserId = getRitualUserId();
  const userId = normalizeUserId(ritualUserId);
  await fetch(`/api/logging`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      userId: userId,
      step,
    }),
  });
}