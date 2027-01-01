import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";
import serves from "../serves/en.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "en",
  serves,
  write,
  range: {
    x: "+AS GU MH MP PH PR UM US VI",
    ".Ff": "|||X, 6 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Lf": "|||6 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Mf": "5 D, 1, H:N:S P Z – 5 D, 1, H:N:S P Z|~|~|5 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ml": "5 D, 1, H:N:S P Z – 5 D, 1, H:N:S P Z|~|~",
    ".Mm": "5 D, 1, H:N:S P – 5 D, 1, H:N:S P|~|~",
    ".Ms": "5 D, 1, H:N P – 5 D, 1, H:N P|~|~||||5 D, 1, H:N P",
    ".Sf": "|||3/D/2, H:N:S P V – H:N:S P V|~|~|~",
    Bj1: "||3/D/1, H P – 3/D/1, H P||H – H P",
    M3: "5 – 5",
    M3d1j1m2: "5 D, 1, H:N P – 5 D, 1, H:N P|5 D, H:N P – 5 D, H:N P|~||||5 D, H:N P",
    M4: "6 – 6",
    m2: "||||||O",
    y1M3d1j1m2: "5 D, 1, H:N P – 5 D, 1, H:N P|~|~||||5 D, 1, H:N P",
    "P.sH": ">",
    PBj1: "in the morning>in the morning|noon>noon|in the afternoon>in the afternoon|in the evening>in the evening|at night>at night",
    t: "17737373737173737373777373737371737373737777777777777777777777737773777777777777777777777777777777777773737373777777777777777773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377737377737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773737773777373777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777773737373777777777777777777777777737373737777777777777777777777777",
  },
  date: {
    ".Mf": "5 D, 1, H:N:S P Z",
    ".Ml": "5 D, 1, H:N:S P Z",
    ".Mm": "5 D, 1, H:N:S P",
    ".Ms": "5 D, 1, H:N P",
    M3d1j1m2: "5 D, H:N P",
    y1M3d1j1m2: "5 D, 1, H:N P",
  },
};
