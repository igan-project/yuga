import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      y: { one: "sannad kasta", other: "{n} sannadood kasta" },
      other: "{unit} kasta",
    },
    weekday: "maalin shaqo kasta",
    on: "maalinta {days}",
    in: "bisha {months}",
    monthDay: "maalinta {days} ee bisha",
    yearDay: "maalinta {days} ee sanadka",
    weekNumber: "toddobaadka {weeks}",
    position: "booska {positions}",
    skipBackward: "ama taariikhda sax ah ee hore haddii aysan jirin",
    skipForward: "ama taariikhda sax ah ee xigta haddii aysan jirin",
    at: "saacadda {times}",
    atMinute: "daqiiqadda {minutes}",
    atSecond: "ilbiriqsiga {seconds}",
    from: "laga bilaabo {date}",
    until: "ilaa {date}",
    count: "{n} jeer",
    nth: "{day} {ordinal}",
    last: "ugu dambeeya",
    toLast: "{n}aad dhammaadka laga bilaabo",
    weekStart: "toddobaadku wuxuu ka bilaabmaa {day}",
    extraDates: "iyo {n} taariikh oo dheeri ah",
    exceptDates: "marka laga reebo {n} taariikh",
    and: "",
    ordinal: "{n}aad",
  },
};
