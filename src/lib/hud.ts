/**
 * Formatting for the instrument readouts. Everything shown is real: the
 * current time where you are based, and your actual coordinates.
 */

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function parts(ms: number, timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "2-digit",
      month: "numeric",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return values as Record<"year" | "month" | "day" | "hour" | "minute", string>;
}

/** Military date-time group, e.g. "221430H NOV 26". */
export function formatDtg(ms: number, timeZone: string, zoneLetter: string) {
  const p = parts(ms, timeZone);
  return `${p.day}${p.hour}${p.minute}${zoneLetter} ${MONTHS[Number(p.month) - 1]} ${p.year}`;
}

function dms(value: number, positive: string, negative: string) {
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.floor((abs - deg) * 60);
  let sec = Math.round(((abs - deg) * 60 - min) * 60);
  if (sec === 60) {
    sec = 0;
    min += 1;
  }
  if (min === 60) {
    min = 0;
    deg += 1;
  }
  return `${deg}°${String(min).padStart(2, "0")}′${String(sec).padStart(2, "0")}″${value >= 0 ? positive : negative}`;
}

/** "14°35′58″N 120°59′03″E" */
export function formatCoordinates({ lat, lon }: { lat: number; lon: number }) {
  return `${dms(lat, "N", "S")} ${dms(lon, "E", "W")}`;
}
