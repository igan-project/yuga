import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "sd",
  meridiem: periods("صبح|شام"),
  relativeWords: {
    second: { future: { one: "{0} سيڪنڊ ۾", other: "{0} سيڪنڊن ۾" } },
    week: {
      past: { one: "{0} هفتو پهرين", other: "{0} هفتا پهرين" },
      future: { one: "{0} هفتي ۾", other: "{0} هفتن ۾" },
      plain: { one: "{0} هفتو", other: "{0} هفتا" },
    },
    month: {
      future: { one: "{0} مهيني ۾", other: "{0} مهينن ۾" },
      plain: { one: "{0} مهينو", other: "{0} مهينا" },
    },
    year: { future: { one: "{0} سال ۾", other: "{0} سالن ۾" } },
  },
};
