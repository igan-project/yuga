import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "fr-DJ",
  write,
  range: {
    x: "+DJ DZ MR SY TD TN VU",
    ".Ff": "|||X D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Lf": "|||D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".M@hebrew": "D 5 1 à D 5 1 G|D 5 à D 5 1 G|D–D 5 1 G|D 5 1 G|~",
    ".Mf": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~|D 5 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ml": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~||||D 5 1, H:N P",
    ".Sf": "|||E/4/1, H:N:S P V – H:N:S P V|~|~|~",
    Bj1: "E/4/1 H P – E/4/1 H P|~|~|H P – H P|H – H P||H P",
    M3: "5 – 5|~",
    M3d1j1m2: "D 5 1, H:N P – D 5 1, H:N P|D 5, H:N P – D 5, H:N P|~||||D 5, H:N P",
    M4: "6 – 6|~",
    m2: "||||||O",
    y1M3d1j1m2: "D 5 1, H:N P – D 5 1, H:N P|~|~||||D 5 1, H:N P",
    "P.sH": ">",
    PBj1: "matin>matin|mat.>matin|midi>midi|ap.m.>après-midi|soir>soir|après-midi>après-midi",
    t: "173373733330737371333773737373707131333337777777777777777777777377737777777777777777777777777777777777737373737777777777773377737773333770077000077777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777770000773777333377377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337700770000777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777700007f7f7f7fffffffff7f7f7f7fffffffff3f3f3f3fffffffff7f7f7f7fffffffff3f3f3f3fffffffff7f7f7f7fffffffff",
  },
  date: {
    ".Mf": "D 5 1, H:N:S P Z",
    ".Ml": "D 5 1, H:N:S P Z",
    ".Mm": "D 5 1, H:N:S P",
    ".Ms": "D 5 1, H:N P",
    M3d1j1m2: "D 5, H:N P",
    y1M3d1j1m2: "D 5 1, H:N P",
  },
};
