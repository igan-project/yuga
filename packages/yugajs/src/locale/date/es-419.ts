import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";
import serves from "../serves/es-419.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "es-419",
  serves,
  write,
  range: {
    x: "+419 CU",
    ".Ff": "|||X, D de 6 de 1, H:N:S P V – H:N:S P V|~|~|~",
    ".L": "||D–D de 6 de 1",
    ".Lf":
      "D de 6 de 1 a las H:N:S P Z – D de 6 de 1 a las H:N:S P Z|~|~|D de 6 de 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ll": "D de 6 de 1 a las H:N:S P Z – D de 6 de 1 a las H:N:S P Z|~|~",
    ".Lm": "D de 6 de 1 a las H:N:S P – D de 6 de 1 a las H:N:S P|~|~",
    ".Ls": "D de 6 de 1 a las H:N P – D de 6 de 1 a las H:N P|~|~||||D de 6 de 1 a las H:N P",
    ".M@hebrew":
      "D de 5 de 1 – D de 5 de 1 G|D de 5 – D de 5 de 1 G|D–D de 5 de 1 G|D de 5 de 1 G|~",
    ".Mf": "|||D 5 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Sf": "|||D/3/2, H:N:S P V – H:N:S P V|~|~|~",
    ".sH": "|||J:N–J:N|~|~",
    H2m2: "|||J:N–J:N|~|~",
    M3: "5 – 5|~",
    M4: "6 – 6|~",
    M4d1: "||D–D de 6",
    h1: "|||H P – H P|H–H P",
    j1: "|||H P – H P|H–H P",
    j1m1z3: "|||H:N P – H:N P Z",
    j2: "|||H P – H P|H–H P",
    m2: "||||||O",
    y1M3: "|5–5 1",
    y1M4: "6 de 1–6 de 1|6–6 de 1",
    y1M4d1: "||D–D de 6 de 1",
    "P.sH": ">",
    PBj1: "de la madrugada>de la madrugada|de la mañana>de la mañana|del mediodía>del mediodía|de la tarde>de la tarde|de la noche>de la noche",
    t: "17030303733070000170377373737370737371313777070777777707077777737773777777777777777707077777770707777773737373777777777777370770177010177377713137777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777733777377737337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777701770101773777131377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337777777777777777777777777777777771717073777777777771717777777777707070707777777770707070777777777",
  },
  date: {
    ".Lf": "D de 6 de 1 a las H:N:S P Z",
    ".Ll": "D de 6 de 1 a las H:N:S P Z",
    ".Lm": "D de 6 de 1 a las H:N:S P",
    ".Ls": "D de 6 de 1 a las H:N P",
  },
};
