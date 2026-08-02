interface LocalDateGetter {
  getFullYear(): number;
  getMonth(): number;
  getDate(): number;
}

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export function localCalendarDate(value: LocalDateGetter = new Date()) {
  return formatDate(value.getFullYear(), value.getMonth() + 1, value.getDate());
}

export function parseCalendarDate(value: unknown): CalendarDateParts | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year === 0) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) return null;
  return { year, month, day };
}

export function isCompletionOnOrAfterUtcMinimum(completedOn: unknown, utcMinimum: unknown) {
  const completed = parseCalendarDate(completedOn);
  const minimum = parseCalendarDate(utcMinimum);
  return Boolean(completed && minimum && dateNumber(completed) >= dateNumber(minimum) - 86_400_000);
}

export function advanceCompletionDateDefault(current: string, previousToday: string, nextToday: string) {
  if (!parseCalendarDate(nextToday)) return current;
  return !current || current === previousToday ? nextToday : current;
}

export function completionDateInputMinimum(utcMinimum: string) {
  const minimum = parseCalendarDate(utcMinimum);
  if (!minimum) return undefined;
  const previous = new Date(dateNumber(minimum) - 86_400_000);
  const year = previous.getUTCFullYear();
  return year < 1 ? undefined : formatDate(year, previous.getUTCMonth() + 1, previous.getUTCDate());
}

export function resolveSubmissionToday(clientToday: unknown, now = new Date()) {
  const client = parseCalendarDate(clientToday);
  if (!client || Number.isNaN(now.getTime())) return null;
  const server = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  if (Math.abs(dateNumber(client) - dateNumber(server)) > 86_400_000) return null;
  return clientToday as string;
}

function dateNumber(value: CalendarDateParts) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(value.year, value.month - 1, value.day);
  return date.getTime();
}
function formatDate(year: number, month: number, day: number) { return String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0"); }
function isLeapYear(year: number) { return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0); }
