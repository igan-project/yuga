import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      s: { one: "sima sini biara", other: "sima sini {n} biara" },
      other: "{unit} biara",
    },
    weekday: "adwumayɛ da biara",
    on: "wɔ {days}",
    in: "wɔ bosome {months}",
    monthDay: "da {days}",
    yearDay: "afe no da {days}",
    weekNumber: "nnawɔtwe {weeks}",
    position: "baabi {positions}",
    skipBackward: "anaa da a ɛwɔ hɔ a atwam sɛ ɛnni hɔ a",
    skipForward: "anaa da a ɛwɔ hɔ a ɛreba sɛ ɛnni hɔ a",
    at: "berɛ {times}",
    atMinute: "simma {minutes}",
    atSecond: "sekɛnd {seconds}",
    from: "fi {date}",
    until: "kosi {date}",
    count: "mpɛn {n}",
    nth: "{ordinal} {day}",
    last: "nea etwa to",
    toLast: "{n}-so fi nwie mu",
    weekStart: "nnawɔtwe no fi ase wɔ {day}",
    extraDates: "ne da {n} foforo",
    exceptDates: "gye da {n}",
    and: "",
    ordinal: "{n}-so",
  },
};
