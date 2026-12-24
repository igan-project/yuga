import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ta",
  duration: build({
    l: { h: "{0} ம.", m: { other: "{0} நிமிடங்கள்", one: "{0} நிமி." } },
    s: { s: "{0} விநாடி", h: "{0} ம.", m: "{0} நிமி." },
    n: { h: "{0} ம.நே.", m: "{0} நிமி." },
  }),
};
