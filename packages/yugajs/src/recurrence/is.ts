import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      y: { 1: "árlega", one: "á {n} árs fresti", other: "á {n} ára fresti" },
      M: {
        1: "mánaðarlega",
        one: "á {n} mánaðar fresti",
        other: "á {n} mánaða fresti",
      },
      w: {
        1: "vikulega",
        one: "á {n} viku fresti",
        other: "á {n} vikna fresti",
      },
      d: { 1: "daglega", one: "á {n} dags fresti", other: "á {n} daga fresti" },
      h: {
        1: "á klukkustundar fresti",
        one: "á {n} klukkustundar fresti",
        other: "á {n} klukkustunda fresti",
      },
      m: {
        1: "á mínútu fresti",
        one: "á {n} mínútu fresti",
        other: "á {n} mínútna fresti",
      },
      s: {
        1: "á sekúndu fresti",
        one: "á {n} sekúndu fresti",
        other: "á {n} sekúndna fresti",
      },
    },
    weekday: "á virkum dögum",
    on: "á {days}",
    in: "í {months}",
    monthDay: "á {days} degi mánaðarins",
    yearDay: "á {days} degi ársins",
    weekNumber: "í viku {weeks}",
    position: "í {positions} sæti",
    skipBackward: "eða á fyrri gildri dagsetningu ef hún er ekki til",
    skipForward: "eða á næstu gildri dagsetningu ef hún er ekki til",
    at: "kl. {times}",
    atMinute: "á mínútu {minutes}",
    atSecond: "á sekúndu {seconds}",
    from: "frá og með {date}",
    until: "til og með {date}",
    count: { one: "alls {n} sinni", other: "alls {n} sinnum" },
    nth: "{ordinal} {day}",
    last: "síðasta",
    toLast: { 2: "næstsíðasta", other: "{ordinal} síðasta" },
    weekStart: "(vikan byrjar á {day})",
    extraDates: {
      one: "með {n} aukadagsetningu",
      other: "með {n} aukadagsetningum",
    },
    exceptDates: {
      one: "með {n} undantekningu",
      other: "með {n} undantekningum",
    },
    and: "",
    ordinal: "{n}.",
    onDays: [
      "sunnudegi",
      "mánudegi",
      "þriðjudegi",
      "miðvikudegi",
      "fimmtudegi",
      "föstudegi",
      "laugardegi",
    ],
  },
};
