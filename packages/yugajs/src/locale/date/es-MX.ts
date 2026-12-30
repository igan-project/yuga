import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "es-MX",
  write,
  range: {
    ".Fm":
      "X, D de 6 de 1, H:N:S P – X, D de 6 de 1, H:N:S P|~|~|X, D de 6 de 1, H:N:S P – H:N:S P|~|~",
    ".Fs":
      "X, D de 6 de 1, H:N P – X, D de 6 de 1, H:N P|~|~|X, D de 6 de 1, H:N P – H:N P|X, D de 6 de 1, H:N–H:N P|~|X, D de 6 de 1, H:N P",
    ".L": "||D–D de 6 de 1",
    ".Lm":
      "D de 6 de 1 a las H:N:S P – D de 6 de 1 a las H:N:S P|~|~|D de 6 de 1, H:N:S P – H:N:S P|~|~",
    ".Ls":
      "D de 6 de 1 a las H:N P – D de 6 de 1 a las H:N P|~|~|D de 6 de 1, H:N P – H:N P|D de 6 de 1, H:N–H:N P|~|D de 6 de 1 a las H:N P",
    ".M": "||D–D de 5 de 1",
    ".M@hebrew":
      "D de 5 de 1 – D de 5 de 1 G|D de 5 – D de 5 de 1 G|D–D de 5 de 1 G|D de 5 de 1 G|~",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~|D 5 1, H:N:S P – H:N:S P|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N–H:N P|~|D 5 1, H:N P",
    ".Sm": "E/4/2, H:N:S P – E/4/2, H:N:S P|~|~|D/3/2, H:N:S P – H:N:S P|~|~",
    ".Ss": "E/4/2, H:N P – E/4/2, H:N P|~|~|E/4/2, H:N P – H:N P|E/4/2, H:N–H:N P|~|E/4/2, H:N P",
    ".m": "D/3/1, H:N:S P – D/3/1, H:N:S P|~|~|H:N:S P – H:N:S P|~|~",
    ".s": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    ".sH": "D/3/1, K:N – D/3/1, K:N|~|~|K:N–K:N|~|~|K:N",
    ".sh": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    H2m2: "D/3/1, K:N – D/3/1, K:N|~|~|K:N–K:N|~|~",
    M3: "5 – 5|~",
    M3d1: "||D–D de 5",
    M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|D 5, H:N P – D 5, H:N P|~|D 5, H:N P – H:N P|D 5, H:N–H:N P|~|D 5, H:N P",
    M4: "6 – 6|~",
    M4d1: "||D–D de 6",
    h1: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    h1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    j1m1: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1m1z3: "D/3/1, H:N P Z – D/3/1, H:N P Z|~|~|H:N P – H:N P Z|H:N–H:N P Z|~|H:N P Z",
    j1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j2: "D/3/1, H P – D/3/1, H P|~|~|H P – H P|H–H P|I P|~",
    j2m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|I:N P",
    m2: "||||||O",
    y1M3: "|5–5 de 1",
    y1M3d1: "||D–D de 5 de 1",
    y1M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N–H:N P|~|D 5 1, H:N P",
    y1M4: "|6–6 de 1",
    y1M4d1: "||D–D de 6 de 1",
    P: "am>a.m.|pm>p.m.",
    "P.sH": "am>a.m.|pm>p.m.|>",
    PBj1: "am>a.m.|pm>p.m.|de la madrugada>de la madrugada|de la mañana>de la mañana|del mediodía>del mediodía|de la tarde>de la tarde|de la noche>de la noche",
    t: "17337373333073737131377373737370737371313777575777777777777777737773777777777777777757577777777777777773737373777777777777337773777313177377713137777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777733777377737337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773131773777131377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337777777777777777777777777777777771717173777777777171717777777777707070707777777770707070777777777",
  },
  date: {
    ".Fs": "X, D de 6 de 1, H:N P",
    ".Ls": "D de 6 de 1 a las H:N P",
    ".Mm": "D 5 1, H:N:S P",
    ".Ms": "D 5 1, H:N P",
    ".Ss": "E/4/2, H:N P",
    ".d": "D/3/1, H:N:S P Z",
    ".f": "H:N:S P Z",
    ".l": "H:N:S P Z",
    ".m": "H:N:S P",
    ".s": "H:N P",
    M3d1j1m2: "D 5, H:N P",
    P: "am>a.m.|pm>p.m.",
    j1m2: "H:N P",
    j1m2s2: "H:N:S P",
    j2m2: "I:N P",
    y1M3d1j1m2: "D 5 1, H:N P",
  },
};
