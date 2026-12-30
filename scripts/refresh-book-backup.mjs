// Copies Studio's live "Now Booking" list into the backup file, only when it passes every check.
// Usage: node scripts/refresh-book-backup.mjs [file] [url]
import { readFile, writeFile } from "node:fs/promises";

const FILE = process.argv[2] ?? "public/tour-schedule.json";
const URL_ = process.argv[3] ?? "https://studio.personalitypopup.com/api/public/tour-schedule";

/** What is wrong with the live list, or null. `old` is the file as it stands. */
export function problem(live, old, today) {
  if (!Array.isArray(live?.scheduled) || !live.scheduled.length) return "the live list is empty";
  for (const r of live.scheduled) {
    if (!r.city || !/^\d{4}-\d{2}-\d{2}$/.test(r.weekendStart ?? "") || !r.status) return `a row is missing its city, date or status (${r.city ?? "no city"})`;
    if (r.sessionUrl && !/^https:\/\//.test(r.sessionUrl)) return `${r.city} has a bad booking link`;
  }
  const ahead = (l) => (l?.scheduled ?? []).filter((r) => (r.weekendStart ?? "") >= today).length;
  if (ahead(live) * 2 < ahead(old)) return `the live list dropped from ${ahead(old)} events to ${ahead(live)}`;
  return null;
}

async function main() {
  const old = JSON.parse(await readFile(FILE, "utf8"));
  let live, err;
  for (let i = 0; i < 3 && !live; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10_000));
    try {
      const res = await fetch(URL_, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Studio answered ${res.status}`);
      live = await res.json();
    } catch (e) { err = e; }
  }
  if (!live) throw err;
  const bad = problem(live, old, new Date().toISOString().slice(0, 10));
  if (bad) throw new Error(`Nothing written: ${bad}`);
  // the day alone changing is not a change
  if (JSON.stringify(live.scheduled) === JSON.stringify(old.scheduled)) return console.log("Already the same");
  await writeFile(FILE, JSON.stringify(live, null, 2) + "\n");
  console.log(`Updated: ${live.scheduled.length} events`);
}
if (process.argv[1]?.endsWith("refresh-book-backup.mjs")) await main();
