import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "en-AE",
  write,
  range: {
    x: "+AE",
    ".Ff": "|||X, D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Lf": "|||D 6 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Mf": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~|D 5 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ml": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~||||D 5 1, H:N P",
    ".Sf": "|||E/4/1, H:N:S P V – H:N:S P V|~|~|~",
    Bj1: "||E/4/1, H P – E/4/1, H P||H – H P",
    M3: "5 – 5",
    M3d1j1m2: "D 5 1, H:N P – D 5 1, H:N P|D 5, H:N P – D 5, H:N P|~||||D 5, H:N P",
    M4: "6 – 6",
    m2: "||||||O",
    y1M3d1j1m2: "D 5 1, H:N P – D 5 1, H:N P|~|~||||D 5 1, H:N P",
    "P.sH": ">",
    PBj1: "in the morning>in the morning|noon>noon|in the afternoon>in the afternoon|in the evening>in the evening|at night>at night",
    t: "177373737371737373737773737373717373737377777777777777777777777377737777777777777777777777777777777777737373737777777777777777737773737773777373777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377737377737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777f7f7f7fffffffff7f7f7f7fffffffff3f3f3f3fffffffff7f7f7f7fffffffff3f3f3f3fffffffff7f7f7f7fffffffff",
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
