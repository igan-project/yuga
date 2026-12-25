import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ig",
  meridiem: periods("n’ụtụtụ|n’abalị"),
  months: [
    "Jenụwarị",
    "Febrụwarị",
    "Maachị",
    "Epreel",
    "Mee",
    "Jun",
    "Julaị",
    "Ọgọọst",
    "Septemba",
    "Ọktoba",
    "Novemba",
    "Disemba",
  ],
  $months: undefined,
  relativeWords: {
    second: { past: "-{0} s", future: "+{0} s", plain: "{0} sekọnd" },
    minute: { past: "-{0} min", future: "+{0} min", plain: "{0} nkeji" },
    hour: { past: "-{0} h", future: "+{0} h", plain: "{0} Ọtụtụ awa" },
    day: { past: "-{0} d", future: "+{0} d", plain: "{0} Ọtụtụ Ubochi" },
    week: { past: "-{0} w", future: "+{0} w", plain: "{0} Ọtụtụ Izu" },
    month: {
      past: "-{0} m",
      future: "+{0} m",
      plain: "{0} Ọnwa",
      named: { "0": "Ọnwa a", "1": "Ọnwa na-abịa", "-1": "Ọnwa gara aga" },
    },
    year: {
      past: "-{0} y",
      future: "+{0} y",
      plain: "{0} Ọtụtụ Afọ",
      named: { "0": "Afọ a", "1": "Afọ na-abịa", "-1": "Afọ gara aga" },
    },
  },
};
