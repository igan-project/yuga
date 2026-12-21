import { type yuga } from "yugajs";

export default <yuga.DurationFormatPack>{
  duration: {
    s: { M: "{0} мес.", w: "{0} нед.", d: "{0} дн.", L: [" ", " ", " ", " "] },
    l: { L: [" ", " ", " ", " "] },
  },
};
