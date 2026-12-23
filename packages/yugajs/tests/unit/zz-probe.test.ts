import { yuga as base } from "@/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { locales } from "@/addons/locales/index.js";
import { format } from "@/addons/format/index.js";
import { duration } from "@/addons/duration/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { interval } from "@/addons/interval/index.js";
import { augment } from "@/addons/augment/index.js";
import { it, expect } from "vitest";

it("probe", () => {
  const y = base.with(locales, format, chronology, duration, recurrence, interval);
  const fr = y.locale("fr");
  const out: unknown[] = [];
  out.push(fr.locale(), y.locale(), fr("2024-05-15").locale(), fr("2024-05-15").format("MMMM"));
  const heb = y.chronology("hebrew");
  out.push(heb.chronology(), heb.locale("fr").chronology(), heb.locale("fr").locale());
  const h2 = y.locale("he-u-ca-hebrew");
  out.push(h2.locale(), h2.chronology(), h2.locale("fr").chronology(), h2("2024-05-15").year());
  const tk = fr.tz.default("Asia/Tokyo");
  out.push(tk.locale(), tk.tz.default(), tk("2024-05-15").format("Z dddd"));
  out.push(
    tk.with(augment).locale(),
    tk.with(augment).tz.default(),
    tk.with(augment).chronology?.()
  );
  out.push(heb.with(augment).chronology());
  out.push(fr("2024-05-15").add(1, "day").locale());
  out.push(fr.duration(5000).humanize(), fr.duration(5000).locale());
  out.push(
    fr.duration(5000).locale("de").locale(),
    fr
      .duration(5000)
      .locale(undefined as never)
      .locale()
  );
  out.push(fr.recurrence("FREQ=DAILY").humanize());
  out.push(fr.recurrence("FREQ=DAILY").locale());
  out.push(y("2024-05-15", { locale: "de" }).locale(), fr(y("2024-05-15").locale("de")).locale());
  out.push(fr.locale("") === fr, fr.locale("zz-nope-1") === fr, fr.locale(undefined as never));
  out.push(y.locale(null as never) === y);
  console.log(JSON.stringify(out));
});
