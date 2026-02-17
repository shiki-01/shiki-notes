export function formatLectureDirName(
  format: string,
  timezone: string
): string {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => {
      if (p.type !== "literal") {
        acc[p.type] = p.value;
      }
      return acc;
    }, {});

  const yyyy = parts.year;
  const MM = parts.month;
  const dd = parts.day;
  const HH = parts.hour;
  const mm = parts.minute;
  const ss = parts.second;

  return format
    .replace("yyyy", yyyy)
    .replace("MM", MM)
    .replace("dd", dd)
    .replace("HH", HH)
    .replace("mm", mm)
    .replace("ss", ss);
}
