import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ta",
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D MMMM, YYYY",
    LLL: "D MMMM, YYYY அன்று h:mm A",
    LLLL: "dddd, D MMMM, YYYY அன்று h:mm A",
  },
  meridiem: periods("AM|PM"),
  relativeWords: {
    second: {
      past: { one: "{0} விநாடிக்கு முன்", other: "{0} விநாடிகளுக்கு முன்" },
      future: { one: "{0} விநாடியில்", other: "{0} விநாடிகளில்" },
      plain: { one: "{0} விநாடி", other: "{0} விநாடிகள்" },
    },
    minute: {
      past: { one: "{0} நிமிடத்திற்கு முன்", other: "{0} நிமிடங்களுக்கு முன்" },
      future: { one: "{0} நிமிடத்தில்", other: "{0} நிமிடங்களில்" },
      plain: { one: "{0} நிமி.", other: "{0} நிமிடங்கள்" },
    },
    hour: { past: "{0} மணிநேரம் முன்", future: "{0} மணிநேரத்தில்", plain: "{0} ம." },
    day: {
      named: { "0": "இன்று", "1": "நாளை", "2": "நாளை மறுநாள்", "-2": "நேற்று முன்தினம்", "-1": "நேற்று" },
    },
  },
};
