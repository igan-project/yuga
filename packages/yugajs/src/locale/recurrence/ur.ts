import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      M: { one: "ہر مہینے", other: "ہر {unit}" },
      w: { one: "ہر ہفتے", other: "ہر {unit}" },
      h: { one: "ہر گھنٹے", other: "ہر {unit}" },
      other: "ہر {unit}",
    },
    weekday: "ہر کام کے دن",
    on: "{days} کو",
    in: "{months} میں",
    monthDay: "{days} تاریخ کو",
    yearDay: "سال کے {days} دن",
    weekNumber: "ہفتہ {weeks} میں",
    position: "{positions} مقام پر",
    skipBackward: "یا اگر موجود نہ ہو تو پچھلی درست تاریخ کو",
    skipForward: "یا اگر موجود نہ ہو تو اگلی درست تاریخ کو",
    at: "{times} پر",
    atMinute: "منٹ {minutes} پر",
    atSecond: "سیکنڈ {seconds} پر",
    from: "{date} سے",
    until: "{date} تک",
    count: "{n} بار",
    nth: "{ordinal} {day}",
    last: "آخری",
    toLast: {
      2: { D: "آخری سے پہلے والی", 4: "آخری سے پہلے والی", other: "آخری سے پہلے والا" },
      other: "آخر سے {ordinal}",
    },
    weekStart: "ہفتہ {day} سے شروع ہوتا ہے",
    extraDates: "{n} اضافی تاریخ کے ساتھ",
    exceptDates: "{n} تاریخ کے علاوہ",
    and: "",
    ordinal: { D: "{n}", other: "{n}واں" },
  },
};
