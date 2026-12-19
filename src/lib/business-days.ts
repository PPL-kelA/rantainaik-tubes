function moveBusinessDays(date: Date, count: number, direction: -1 | 1) {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Jumlah hari kerja tidak valid");
  }
  const result = new Date(date);
  let remaining = count;
  while (remaining > 0) {
    result.setDate(result.getDate() + direction);
    const weekday = result.getDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  return result;
}

export function addBusinessDays(date: Date, count: number) {
  return moveBusinessDays(date, count, 1);
}

export function subtractBusinessDays(date: Date, count: number) {
  return moveBusinessDays(date, count, -1);
}
