import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: "כל {unit}",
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
    exceptDates: { one: "ללא תאריך אחד", two: "ללא שני תאריכים", other: "ללא {n} תאריכים" },
    and: "",
    ordinal: { D: "{n}", other: "ה-{n}" },
  },
};
