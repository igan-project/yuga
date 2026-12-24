import { type yuga } from "yugajs";
import { dotted } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "nb",
  meridiem: dotted,
  relativeWords: {
    day: {
      past: "for {0} døgn siden",
      future: "om {0} døgn",
      plain: "{0} døgn",
    },
  },
};
