/*
 * The rule a zone follows after its recorded history: the same two Sundays every year, or none.
 *
 * `[standard]`, or `[standard, summer, month, week, day, time, month, week, day, time]`: the two
 * offsets in seconds, then when summer time starts and when it ends. Week 5 is the last one in
 * the month; the time is seconds after local midnight, and may be negative or past 24 hours.
 */
const DAY = 86400;

export function ruleOffset(rule: number[], at: number): number {
  const [standard = 0, summer = 0] = rule;
  if (rule.length < 10) return standard;
  const year = new Date((at + standard) * 1000).getUTCFullYear();
  const start = ruleDay(year, rule[2]!, rule[3]!, rule[4]!) + rule[5]! - standard;
  const end = ruleDay(year, rule[6]!, rule[7]!, rule[8]!) + rule[9]! - summer;
  const inSummer = start < end ? at >= start && at < end : at >= start || at < end;
  return inSummer ? summer : standard;
}

/** Midnight of the week-th such weekday of a month, in seconds, before any offset is applied. */
function ruleDay(year: number, month: number, week: number, weekday: number): number {
  const first = Date.UTC(year, month - 1, 1) / 1000;
  const lead = (weekday - new Date(first * 1000).getUTCDay() + 7) % 7;
  let day = first + (lead + (week - 1) * 7) * DAY;
  while (day >= Date.UTC(year, month, 1) / 1000) day -= 7 * DAY;
  return day;
}
