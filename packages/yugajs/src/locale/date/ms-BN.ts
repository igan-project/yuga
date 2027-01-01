import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "ms-BN",
  write,
  range: {
    x: "ID MY SG",
    ".Ff": "|||D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Lf": "|||D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Mf": "|||D 5 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Sf": "|||D/3/2, H:N:S P V – H:N:S P V|~|~|~",
    Bj1: "||D/3/1, H P – D/3/1, H P||H–H P",
    M3: "5 – 5|~",
    M4: "6 – 6|~",
    m2: "||||||O",
    "P.sH": ">",
    PBj1: "tengah malam>pagi|pagi>pagi|tengah hari>tengah hari|petang>petang|malam>malam",
    t: "173373733330737371313773737373707373733337777777777777777777777377737777777777777777777777777777777777737373737777777777733377737773333773777333377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377773777333377377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737773333777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777733777f7f7f7fffffffff7f7f7f7fffffffff1f1f1f3fffffffff1f1f1f7fffffffff0f0f0f0fffffffff0f0f0f0fffffffff",
  },
  date: {
    M1d1: "D-3",
    y1M1: "3-1",
  },
};
