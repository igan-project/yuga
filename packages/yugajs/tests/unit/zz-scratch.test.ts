import { yuga as core } from "@/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { locales } from "@/addons/locales/index.js";
import { format } from "@/addons/format/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { it } from "vitest";
import { readdirSync } from "node:fs";

const yuga = core.with(locales, format, zoneNames, recurrence);
const rules = [
  "FREQ=DAILY",
  "FREQ=WEEKLY;BYDAY=MO,WE",
  "FREQ=MONTHLY;BYMONTHDAY=1,-1",
  "FREQ=MONTHLY;BYDAY=2MO",
  "FREQ=MONTHLY;BYDAY=-1FR",
  "FREQ=YEARLY;BYMONTH=3,5",
  "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU",
  "FREQ=DAILY;COUNT=10",
  "FREQ=DAILY;INTERVAL=3;UNTIL=20250301T000000Z",
  "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
];
it("scratch", async () => {
  for (const lang of (process.env.LANGS ?? "en,de").split(",")) {
    if (lang !== "en") {
      const pack = (await import(`@/recurrence/${lang}.js`)).default;
      yuga.locale(lang, pack);
    }
    for (const r of rules)
      console.log(lang, "|", yuga.recurrence(`DTSTART;TZID=UTC:20250106T093000\nRRULE:${r}`).locale(lang).humanize({ zone: false }));
  }
});
