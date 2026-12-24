import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "nn",
  meridiem: periods("f.m.|e.m."),
  relativeWords: { day: { past: "for {0} døgn sidan", future: "om {0} døgn", plain: "{0} døgn" } },
};
