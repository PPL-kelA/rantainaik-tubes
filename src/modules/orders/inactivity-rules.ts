export function shouldSendInactivityReminder(input: {
  targetDeliveryAt: Date;
  lastMilestoneUpdateAt: Date | null;
  reminderSentAt: Date | null;
  reminderCutoff: Date;
}) {
  if (input.reminderSentAt || input.targetDeliveryAt > input.reminderCutoff) {
    return false;
  }
  return (
    input.lastMilestoneUpdateAt === null ||
    input.lastMilestoneUpdateAt <= input.targetDeliveryAt
  );
}

export function isInactivityGraceExpired(
  graceUntil: Date | null,
  now: Date
) {
  return graceUntil !== null && graceUntil <= now;
}
