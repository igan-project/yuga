import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  kind: "recurrence",
  tag: "he",
  recurrence: {
    // NOTE: Safari writes the unit of 1 with a word ("יום אחד"), the nouns are literal for it.
    every: {
      1: {
        y: "כל שנה",
        M: "כל חודש",
        w: "כל שבוע",
        d: "כל יום",
        h: "כל שעה",
        m: "כל דקה",
        s: "כל שנייה",
      },
      other: "כל {unit}",
    },
    weekday: "כל יום עבודה",
    on: "ב{days}",
    in: "ב{months}",
    monthDay: "ביום {days} בחודש",
    yearDay: "ביום {days} בשנה",
    weekNumber: "בשבוע {weeks}",
    position: "במיקום {positions}",
    skipBackward: "או בתאריך התקף הקודם אם הוא לא קיים",
    skipForward: "או בתאריך התקף הבא אם הוא לא קיים",
    at: "בשעה {times}",
    atMinute: "בדקה {minutes}",
    atSecond: "בשנייה {seconds}",
    from: "החל מ-{date}",
    until: "עד {date}",
    count: { one: "פעם אחת", two: "פעמיים", other: "{n} פעמים" },
    nth: "{day} {ordinal}",
    last: "האחרון",
    toLast: { 2: "לפני האחרון", other: "{ordinal} מהסוף" },
    weekStart: "השבוע מתחיל ב{day}",
    extraDates: {
      one: "עם תאריך נוסף אחד",
      two: "עם שני תאריכים נוספים",
      other: "עם {n} תאריכים נוספים",
    },
    excludeDates: { one: "ללא תאריך אחד", two: "ללא שני תאריכים", other: "ללא {n} תאריכים" },
    movedDates: {
      one: "עם תאריך אחד שהוזז",
      two: "עם שני תאריכים שהוזזו",
      other: "עם {n} תאריכים שהוזזו",
    },
    and: "",
    ordinal: { D: "{n}", other: "ה-{n}" },
  },
};
