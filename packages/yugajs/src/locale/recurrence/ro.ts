import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: { one: "în fiecare {unit}", other: "la fiecare {unit}" },
    weekday: "în fiecare zi lucrătoare",
    on: "{days}",
    in: "în {months}",
    monthDay: "în ziua {days} a lunii",
    yearDay: "în ziua {days} a anului",
    weekNumber: "în săptămâna {weeks}",
    position: "pe poziția {positions}",
    skipBackward: "sau data validă anterioară dacă nu există",
    skipForward: "sau data validă următoare dacă nu există",
    at: "la {times}",
    atMinute: "la minutul {minutes}",
    atSecond: "la secunda {seconds}",
    from: "începând cu {date}",
    until: "până la {date}",
    count: { one: "o dată", few: "de {n} ori", other: "de {n} de ori" },
    nth: "{ordinal} {day}",
    last: "ultima",
    toLast: { 2: "penultima", 3: "antepenultima", other: "a {n}-a de la sfârșit" },
    weekStart: "săptămâna începe {day}",
    extraDates: {
      one: "cu {n} dată suplimentară",
      few: "cu {n} date suplimentare",
      other: "cu {n} de date suplimentare",
    },
    exceptDates: { one: "fără {n} dată", few: "fără {n} date", other: "fără {n} de date" },
    and: "",
    ordinal: { D: "{n}", one: "prima", other: "a {n}-a" },
  },
};
