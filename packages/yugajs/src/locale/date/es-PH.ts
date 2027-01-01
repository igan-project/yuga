import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "es-PH",
  write,
  range: {
    x: "+PH",
    ".Ff":
      "X, D de 6 de 1, H:N:S P Z – X, D de 6 de 1, H:N:S P Z|~|~|X, D de 6 de 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Fl":
      "X, D de 6 de 1, H:N:S P Z – X, D de 6 de 1, H:N:S P Z|~|~|X, D de 6 de 1, H:N:S P Z – H:N:S P Z|~|~|~",
    ".Fm":
      "X, D de 6 de 1, H:N:S P – X, D de 6 de 1, H:N:S P|~|~|X, D de 6 de 1, H:N:S P – H:N:S P|~|~|~",
    ".Fs":
      "X, D de 6 de 1, H:N P – X, D de 6 de 1, H:N P|~|~|X, D de 6 de 1, H:N P – H:N P|X, D de 6 de 1, H:N – H:N P|~|X, D de 6 de 1, H:N P",
    ".L": "||D–D de 6 de 1",
    ".Lf":
      "D de 6 de 1 a las H:N:S P Z – D de 6 de 1 a las H:N:S P Z|~|~|D de 6 de 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ll":
      "D de 6 de 1 a las H:N:S P Z – D de 6 de 1 a las H:N:S P Z|~|~|D de 6 de 1, H:N:S P Z – H:N:S P Z|~|~|~",
    ".Lm":
      "D de 6 de 1 a las H:N:S P – D de 6 de 1 a las H:N:S P|~|~|D de 6 de 1, H:N:S P – H:N:S P|~|~|~",
    ".Ls":
      "D de 6 de 1 a las H:N P – D de 6 de 1 a las H:N P|~|~|D de 6 de 1, H:N P – H:N P|D de 6 de 1, H:N – H:N P|~|D de 6 de 1 a las H:N P",
    ".M": "||D–D 5 1",
    ".M@hebrew":
      "D de 5 de 1 – D de 5 de 1 G|D de 5 – D de 5 de 1 G|D–D de 5 de 1 G|D de 5 de 1 G|~",
    ".Mf": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~|D 5 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Ml": "D 5 1, H:N:S P Z – D 5 1, H:N:S P Z|~|~|D 5 1, H:N:S P Z – H:N:S P Z|~|~|~",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~|D 5 1, H:N:S P – H:N:S P|~|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    ".Sf": "D/3/2, H:N:S P Z – D/3/2, H:N:S P Z|~|~|D/3/2, H:N:S P V – H:N:S P V|~|~|~",
    ".Sl": "D/3/2, H:N:S P Z – D/3/2, H:N:S P Z|~|~|D/3/2, H:N:S P Z – H:N:S P Z|~|~|~",
    ".Sm": "D/3/2, H:N:S P – D/3/2, H:N:S P|~|~|D/3/2, H:N:S P – H:N:S P|~|~|~",
    ".Ss": "D/3/2, H:N P – D/3/2, H:N P|~|~|D/3/2, H:N P – H:N P|D/3/2, H:N – H:N P|~|D/3/2, H:N P",
    ".f": "D/3/1, H:N:S P Z – D/3/1, H:N:S P Z|~|~|H:N:S P Z – H:N:S P Z|~|~|~",
    ".l": "D/3/1, H:N:S P Z – D/3/1, H:N:S P Z|~|~|H:N:S P Z – H:N:S P Z|~|~|~",
    ".m": "D/3/1, H:N:S P – D/3/1, H:N:S P|~|~|H:N:S P – H:N:S P|~|~|~",
    ".s": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    ".sH": "|||J:N–J:N|~|~",
    ".sh": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    H2m2: "|||J:N–J:N|~|~",
    M3: "5 – 5|~",
    M3d1: "||D–D 5",
    M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|D 5, H:N P – D 5, H:N P|~|D 5, H:N P – H:N P|D 5, H:N – H:N P|~|D 5, H:N P",
    M4: "6 – 6|~",
    M4d1: "||D–D de 6",
    h1: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    h1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    j1m1: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1m1z3: "D/3/1, H:N P Z – D/3/1, H:N P Z|~|~|H:N P – H:N P Z|H:N–H:N P Z|~|H:N P Z",
    j1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j2: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|I P|~",
    j2m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|I:N P",
    m2: "||||||O",
    y1M3: "|5–5 1",
    y1M3d1: "||D–D 5 1",
    y1M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    y1M4: "|6–6 de 1",
    y1M4d1: "||D–D de 6 de 1",
    P: "a. m.>a. m.|p. m.>p. m.",
    "P.sH": "a. m.>a. m.|p. m.>p. m.|>",
    PBj1: "a. m.>a. m.|p. m.>p. m.|de la madrugada>de la madrugada|de la mañana>de la mañana|del mediodía>del mediodía|de la tarde>de la tarde|de la noche>de la noche",
    t: "17337373333073737131377373737370737371313777777777777777777777737773777777777777777777777777777777777773737373777777777777337773777333377377713137777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777733777377737337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773333773777131377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337777777777777777777777777777777771717173777777777771717777777777707070707777777770707070777777777",
  },
  date: {
    ".Lf": "D de 6 de 1 a las H:N:S P Z",
    ".Ll": "D de 6 de 1 a las H:N:S P Z",
    ".Lm": "D de 6 de 1 a las H:N:S P",
    ".Ls": "D de 6 de 1 a las H:N P",
  },
};
