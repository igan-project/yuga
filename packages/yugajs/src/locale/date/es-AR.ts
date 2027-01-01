import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "es-AR",
  write,
  range: {
    x: "+AR",
    ".Ff":
      "X, D de 6 de 1, H:N:S P Z a el X, D de 6 de 1, H:N:S P Z|~|~|X, D de 6 de 1, H:N:S P V a el H:N:S P V|~|~|~",
    ".Fl":
      "X, D de 6 de 1, H:N:S P Z a el X, D de 6 de 1, H:N:S P Z|~|~|X, D de 6 de 1, H:N:S P Z a el H:N:S P Z|~|~|~",
    ".Fm":
      "X, D de 6 de 1, H:N:S P a el X, D de 6 de 1, H:N:S P|~|~|X, D de 6 de 1, H:N:S P a el H:N:S P|~|~|~",
    ".Fs":
      "X, D de 6 de 1, H:N P a el X, D de 6 de 1, H:N P|~|~|X, D de 6 de 1, H:N P – H:N P|X, D de 6 de 1, H:N–H:N P|~|X, D de 6 de 1, H:N P",
    ".L": "||D–D de 6 de 1",
    ".Lf":
      "D de 6 de 1 a las H:N:S P Z a el D de 6 de 1 a las H:N:S P Z|~|~|D de 6 de 1, H:N:S P V a el H:N:S P V|~|~|~",
    ".Ll":
      "D de 6 de 1 a las H:N:S P Z a el D de 6 de 1 a las H:N:S P Z|~|~|D de 6 de 1, H:N:S P Z a el H:N:S P Z|~|~|~",
    ".Lm":
      "D de 6 de 1 a las H:N:S P a el D de 6 de 1 a las H:N:S P|~|~|D de 6 de 1, H:N:S P a el H:N:S P|~|~|~",
    ".Ls":
      "D de 6 de 1 a las H:N P a el D de 6 de 1 a las H:N P|~|~|D de 6 de 1, H:N P – H:N P|D de 6 de 1, H:N–H:N P|~|D de 6 de 1 a las H:N P",
    ".M@hebrew":
      "D de 5 de 1 – D de 5 de 1 G|D de 5 – D de 5 de 1 G|D–D de 5 de 1 G|D de 5 de 1 G|~",
    ".Mf":
      "D de 5 de 1, H:N:S P Z a el D de 5 de 1, H:N:S P Z|~|~|D de 5 de 1, H:N:S P V a el H:N:S P V|~|~|~",
    ".Ml":
      "D de 5 de 1, H:N:S P Z a el D de 5 de 1, H:N:S P Z|~|~|D de 5 de 1, H:N:S P Z a el H:N:S P Z|~|~|~",
    ".Mm":
      "D de 5 de 1, H:N:S P a el D de 5 de 1, H:N:S P|~|~|D de 5 de 1, H:N:S P a el H:N:S P|~|~|~",
    ".Ms":
      "D de 5 de 1, H:N P a el D de 5 de 1, H:N P|~|~|D de 5 de 1, H:N P – H:N P|D de 5 de 1, H:N–H:N P|~|D 5 1, H:N P",
    ".Sf": "D/3/2, H:N:S P Z a el D/3/2, H:N:S P Z|~|~|D/3/2, H:N:S P V a el H:N:S P V|~|~|~",
    ".Sl": "D/3/2, H:N:S P Z a el D/3/2, H:N:S P Z|~|~|D/3/2, H:N:S P Z a el H:N:S P Z|~|~|~",
    ".Sm": "D/3/2, H:N:S P a el D/3/2, H:N:S P|~|~|D/3/2, H:N:S P a el H:N:S P|~|~|~",
    ".Ss":
      "D/3/2, H:N P a el D/3/2, H:N P|~|~|D/3/2, H:N P – H:N P|D/3/2, H:N–H:N P|~|D/3/2, H:N P",
    ".f": "D/3/1, H:N:S P Z a el D/3/1, H:N:S P Z|~|~|H:N:S P Z a el H:N:S P Z|~|~|~",
    ".l": "D/3/1, H:N:S P Z a el D/3/1, H:N:S P Z|~|~|H:N:S P Z a el H:N:S P Z|~|~|~",
    ".m": "D/3/1, H:N:S P a el D/3/1, H:N:S P|~|~|H:N:S P a el H:N:S P|~|~|~",
    ".s": "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    ".sH": "|||K:N–K:N|~|~",
    ".sh": "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    H2m2: "|||K:N–K:N|~|~",
    M3: "5 a el 5|~",
    M3d1j1m2:
      "D de 5 de 1, H:N P a el D de 5 de 1, H:N P|D 5, H:N P a el D 5, H:N P|~|D 5, H:N P – H:N P|D 5, H:N–H:N P|~|D 5, H:N P",
    M4: "6 a el 6|~",
    M4d1: "||D–D de 6",
    h1: "D/3/1, H P a el D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    h1m2: "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1: "D/3/1, H P a el D/3/1, H P|~|~|H P – H P|H–H P|H P|~",
    j1m1: "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1m1z3: "D/3/1, H:N P Z a el D/3/1, H:N P Z|~|~|H:N P – H:N P Z|H:N–H:N P Z|~|H:N P Z",
    j1m2: "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j2: "D/3/1, H P a el D/3/1, H P|~|~|H P – H P|H–H P|I P|~",
    j2m2: "D/3/1, H:N P a el D/3/1, H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|I:N P",
    m2: "||||||O",
    y1M3: "|5–5 1",
    y1M3d1j1m2:
      "D de 5 de 1, H:N P a el D de 5 de 1, H:N P|~|~|D de 5 de 1, H:N P – H:N P|D de 5 de 1, H:N–H:N P|~|D de 5 de 1, H:N P",
    y1M4d1: "||D–D de 6 de 1",
    P: "a. m.>a. m.|p. m.>p. m.",
    "P.sH": "a. m.>a. m.|p. m.>p. m.|>",
    PBj1: "a. m.>a. m.|p. m.>p. m.|madrugada>madrugada|mañana>mañana|mediodía>mediodía|tarde>tarde|noche>noche",
    t: "0030707040300373704030000000000003737131300070700070007070007000000000000070707070007070007000707000700000000000007070707734700010001010037001313000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000073370037003733003700373700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007777000100010100370013130000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000733700000000000000000000000000000000101010000000000010101",
  },
  date: {
    ".Lf": "D de 6 de 1 a las H:N:S P Z",
    ".Ll": "D de 6 de 1 a las H:N:S P Z",
    ".Lm": "D de 6 de 1 a las H:N:S P",
    ".Ls": "D de 6 de 1 a las H:N P",
  },
};
