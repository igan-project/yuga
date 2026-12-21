import { type yuga } from "yugajs";

export default <yuga.DurationFormatPack>{
  duration: {
    s: { s: "{0} s" },
    n: { h: "{0} h", m: "{0} min", s: "{0} s", L: [" e ", ", ", ", ", " e "] },
  },
};
