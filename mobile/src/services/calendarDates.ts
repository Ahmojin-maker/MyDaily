export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function monthDays(month: string): string[] {
  const first = parseDay(`${month}-01`);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const count =
    Math.ceil(
      (((first.getDay() + 6) % 7) +
        new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) /
        7,
    ) * 7;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return localDate(date);
  });
}
export function eventOnDay(
  event: { start: string; end: string },
  day: string,
): boolean {
  const start = parseDay(day);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const eventStart = new Date(event.start).getTime();
  const eventEnd = new Date(event.end).getTime();
  return (
    eventStart < end.getTime() &&
    Math.max(eventStart + 1, eventEnd) > start.getTime()
  );
}
