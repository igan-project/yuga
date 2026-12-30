import { yuga as base } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { conversions } from "yugajs/addons/conversions";
import { customParseFormat } from "yugajs/addons/custom-parse-format";
import { diff } from "yugajs/addons/diff";
import { format } from "yugajs/addons/format";
import { inputs } from "yugajs/addons/inputs";
import { lenientParse } from "yugajs/addons/lenient-parse";
import { setters } from "yugajs/addons/setters";
import { relativeTime } from "yugajs/addons/relative-time";
import { isToday } from "yugajs/addons/is-today";
import { preciseDiff } from "yugajs/addons/precise-diff";
import { round } from "yugajs/addons/round";
import { businessDays } from "yugajs/addons/business-days";
import { durationFormat } from "yugajs/addons/duration-format";
import { interval } from "yugajs/addons/interval";
import { isDST } from "yugajs/addons/is-dst";
import { chronology } from "yugajs/addons/chronology";
import { recurrence } from "yugajs/addons/recurrence";
import { periods } from "yugajs/addons/periods";

// NOTE: Node.js 26 has `Temporal` built in (see `.nvmrc`). Elsewhere, such as StackBlitz's in-browser
// Node.js, load the polyfill before creating any date.
const native = typeof globalThis.Temporal === "object";
if (!native) await import("temporal-polyfill/global");

// Addons: `base.with(…)` makes a factory with them, `base` is left as it is. Core has the engine
// (zones, fields, ISO parsing, add) and the getters; format, bounds, diff, setters and the rest of
// Day.js's API are addons (`format` installs `locales`, `inputs` reads Temporal values, arrays and
// objects, `customParseFormat` reads strings by format).
const yuga = base
  .with(bounds, conversions, customParseFormat, diff, format, inputs, lenientParse, setters)
  .with(relativeTime, isToday, preciseDiff, round, durationFormat, interval, isDST, chronology)
  .with(recurrence, periods)
  .with([businessDays, { holidays: ["2024-12-25"] }]);

const show = (label: string, value: string | string[] | number | boolean | undefined) =>
  console.log(label.padEnd(48), value);

console.log(`yugajs on Node.js ${process.version}, ${native ? "native" : "polyfilled"} Temporal\n`);

// Parsing: ISO 8601, Day.js's loose strings, custom formats, Dates, numbers and Temporal values.
// NOTE: Text may not be a date: check it (`isValid()`), or say what to show without one.
show('yuga("2024-05-15 10:20:30")', yuga("2024-05-15 10:20:30").or(null)?.format() ?? "No date");
show(
  'yuga("15/05/2024", "DD/MM/YYYY")',
  yuga("15/05/2024", "DD/MM/YYYY").or(null)?.format("YYYY-MM-DD") ?? "No date"
);
show(
  'yuga("15 mai 2024", "D MMMM YYYY", "fr")',
  yuga("15 mai 2024", "D MMMM YYYY", "fr").or(null)?.format("YYYY-MM-DD") ?? "No date"
);

// A `Temporal` value is always a date.
const date = yuga(Temporal.PlainDateTime.from("2024-05-15T10:20:30"));
show("yuga(Temporal.PlainDate)", yuga(Temporal.PlainDate.from("2024-05-15")).format("dddd"));

// Get & set, manipulate: instances are immutable, every change returns a new one.
show('date.set("month", 2)', date.set("month", 2).format("YYYY-MM-DD"));
show(
  'yuga("2024-01-31").add(1, "month")',
  yuga(Temporal.PlainDate.from("2024-01-31")).add(1, "month").format("YYYY-MM-DD")
);
// Periods that start elsewhere: the US federal fiscal year starts on October 1st and is named after the year it ends in.
show(
  'yuga.periods("2024-10-01", { year: "10-01" }).year',
  yuga.periods(yuga(Temporal.PlainDate.from("2024-10-01")), { year: "10-01" }).year
);
show('date.startOf("week")', date.startOf("week").format("dddd YYYY-MM-DD"));
show('date.endOf("month")', date.endOf("month").format());

// Query and diff.
show('date.isSame("2024-05-12", "week")', date.isSame("2024-05-12", "week"));
show('date.diff("2024-01-01", "day")', date.diff("2024-01-01", "day"));
show('date.diff("2024-01-31", "month", true)', date.diff("2024-01-31", "month", true).toFixed(3));

// Formatting in any `Intl` locale, no locale files.
show('format("dddd, MMMM Do YYYY h:mm A")', date.format("dddd, MMMM Do YYYY h:mm A"));
show('locale("fr")', date.locale("fr").format("dddd D MMMM YYYY"));
show('locale("ja")', date.locale("ja").format("YYYY年M月D日 dddd"));
show('locale("ru")', date.locale("ru").format("D MMMM YYYY"));
// A factory is immutable too: `yuga.locale("fr")` is a new factory whose dates are French by default.
const french = await yuga.locale("fr");
show(
  'yuga.locale("fr")("2024-05-15").format("dddd")',
  french(Temporal.PlainDate.from("2024-05-15")).format("dddd")
);

// Time zones, built in.
show('date.tz("Asia/Tokyo")', date.tz("Asia/Tokyo").format());
show(
  'yuga.tz("2024-05-15 10:20", "Europe/Paris")',
  yuga.tz(Temporal.PlainDateTime.from("2024-05-15T10:20"), "Europe/Paris").toISOString()
);
show("date.utc()", date.utc().format());

// Temporal out.
show("date.toTemporal()", date.toTemporal().toString());
show("date.toPlainDate()", date.toPlainDate().toString());

// Addons that add methods to instances (see the imports above).
show("date.fromNow()", date.fromNow());
show('yuga().add(3, "hour").fromNow()', yuga().add(3, "hour").fromNow());
show(
  'yuga().subtract(2, "day").locale("de").fromNow()',
  yuga().subtract(2, "day").locale("de").fromNow()
);
show("yuga().isToday()", yuga().isToday());
// The fiscal year starts on October 1st and is named after the year it ends in: FY2024 Q3.
const fy = yuga.periods(date, { year: "10-01" });

show('yuga.periods(date, { year: "10-01" })', `FY${fy.year} Q${fy.quarter}`);
show('date.round(15, "minute")', date.round(15, "minute").format("HH:mm"));
show('date.ceil("hour")', date.ceil("hour").format("HH:mm"));
show("date.businessAdd(5)", date.businessAdd(5).format("YYYY-MM-DD"));
show(
  'yuga(Temporal.PlainDate.from("2024-12-24")).nextBusinessDay()',
  yuga(Temporal.PlainDate.from("2024-12-24")).nextBusinessDay().format("YYYY-MM-DD")
);
show(
  'yuga.tz("2024-07-01", "Europe/Paris").isDST()',
  yuga.tz(Temporal.PlainDate.from("2024-07-01"), "Europe/Paris").isDST()
);
show(
  'yuga("2024-03-20").chronology("persian").format("D MMMM YYYY")',
  yuga(Temporal.PlainDate.from("2024-03-20")).chronology("persian").format("D MMMM YYYY")
);

// Addons that add to the factory. `duration-format` installs `duration` too.
const trip = yuga.duration({ days: 2, hours: 2, minutes: 30 });

show("yuga.duration({ days: 2, hours: 2, minutes: 30 })", trip.toISOString());
show("trip.humanize()", trip.humanize());
show(
  'trip.toLocaleString(undefined, { style: "long" })',
  trip.toLocaleString(undefined, { style: "long" })
);
show('trip.locale("fr").toLocaleString()', trip.locale("fr").toLocaleString());

// Addons that add to the factory. An interval contains its start but not its end.
const stay = yuga.interval("2024-05-15T10:00/P2DT2H");

if (stay.isValid()) {
  show('yuga.interval("2024-05-15T10:00/P2DT2H")', stay.toISOString());
  show("stay.formatRange()", stay.formatRange());
  show('stay.locale("fr").formatRange()', stay.locale("fr").formatRange());
  show('stay.count("day")', stay.count("day"));
  show(
    'stay.splitBy(1, "day")',
    stay.splitBy(1, "day").map((part) => part.format("ddd HH:mm", " – "))
  );
}

// Addons that add to the factory, here RFC 5545 recurrence rules.
const meetings = yuga.recurrence(
  { frequency: "monthly", byDay: { weekday: "friday", nth: -1 }, count: 3 },
  yuga(Temporal.ZonedDateTime.from("2024-05-01T09:00[Europe/Paris]"))
);

if (meetings.isValid()) {
  show(
    'recurrence({ frequency: "monthly", byDay: { weekday: "friday", nth: -1 } })',
    meetings.all().map((meeting) => meeting.format("D MMM"))
  );
}
show("meetings.toString()", meetings.toString());
