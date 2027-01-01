import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "fr-CA",
  write,
  range: {
    x: "+CA",
    ".F": "||X D 6 – X D 6 1",
    ".Ff":
      "X D 6 1 à K h N min S s Z – X D 6 1 à K h N min S s Z|~|~|X D 6 1, K h N min S s V – K h N min S s V|~|~|~",
    ".Fl":
      "X D 6 1 à K h N min S s Z – X D 6 1 à K h N min S s Z|~|~|X D 6 1, K h N min S s Z – K h N min S s Z|~|~|~",
    ".Fm":
      "X D 6 1 à K h N min S s – X D 6 1 à K h N min S s|~|~|X D 6 1, K h N min S s – K h N min S s|~|~|~",
    ".Fs": "X D 6 1 à K h N – X D 6 1 à K h N|~|~||||X D 6 1 à K h N",
    ".Lf":
      "D 6 1 à K h N min S s Z – D 6 1 à K h N min S s Z|~|~|D 6 1, K h N min S s V – K h N min S s V|~|~|~",
    ".Ll":
      "D 6 1 à K h N min S s Z – D 6 1 à K h N min S s Z|~|~|D 6 1, K h N min S s Z – K h N min S s Z|~|~|~",
    ".Lm":
      "D 6 1 à K h N min S s – D 6 1 à K h N min S s|~|~|D 6 1, K h N min S s – K h N min S s|~|~|~",
    ".Ls": "D 6 1 à K h N – D 6 1 à K h N|~|~||||D 6 1 à K h N",
    ".M@hebrew": "||D–D 5 1 G|D 5 1 G|~",
    ".Mf":
      "D 5 1, K h N min S s Z – D 5 1, K h N min S s Z|~|~|D 5 1, K h N min S s V – K h N min S s V|~|~|~",
    ".Ml":
      "D 5 1, K h N min S s Z – D 5 1, K h N min S s Z|~|~|D 5 1, K h N min S s Z – K h N min S s Z|~|~|~",
    ".Mm":
      "D 5 1, K h N min S s – D 5 1, K h N min S s|~|~|D 5 1, K h N min S s – K h N min S s|~|~|~",
    ".Ms": "D 5 1, K h N – D 5 1, K h N|~|~||||D 5 1, K h N",
    ".Sf":
      "1-4-E K h N min S s Z – 1-4-E K h N min S s Z|~|~|1-4-E, K h N min S s V – K h N min S s V|~|~|~",
    ".Sl":
      "1-4-E K h N min S s Z – 1-4-E K h N min S s Z|~|~|1-4-E, K h N min S s Z – K h N min S s Z|~|~|~",
    ".Sm":
      "1-4-E K h N min S s – 1-4-E K h N min S s|~|~|1-4-E, K h N min S s – K h N min S s|~|~|~",
    ".Ss": "1-4-E K h N – 1-4-E K h N|~|~||||1-4-E K h N",
    ".f": "1-4-E K h N min S s Z – 1-4-E K h N min S s Z|~|~|K h N min S s Z – K h N min S s Z|~|~|~",
    ".l": "1-4-E K h N min S s Z – 1-4-E K h N min S s Z|~|~|K h N min S s Z – K h N min S s Z|~|~|~",
    ".m": "1-4-E K h N min S s – 1-4-E K h N min S s|~|~|K h N min S s – K h N min S s|~|~|~",
    ".s": "1-4-E K h N – 1-4-E K h N|~|~||||K h N",
    ".sH": "1-4-E K h N – 1-4-E K h N|~|~||||K h N",
    ".sh": "1-4-E H h N P – 1-4-E H h N P|~|~||||I h N P",
    H2m2: "1-4-E K h N – 1-4-E K h N|~|~||||K h N",
    M3: "5 – 5",
    M3d1j1m2: "D 5 1, K h N – D 5 1, K h N|D 5, K h N – D 5, K h N|~||||D 5, J h N",
    M4: "6 – 6",
    h1m2: "1-4-E H h N P – 1-4-E H h N P|~|~||||H h N P",
    j1m1: "1-4-E K h N – 1-4-E K h N|~|~||||K h N",
    j1m1z3: "1-4-E K h N Z – 1-4-E K h N Z|~|~||||K h N Z",
    j1m2: "1-4-E K h N – 1-4-E K h N|~|~||||J h N",
    j2m2: "1-4-E K h N – 1-4-E K h N|~|~||||K h N",
    m1s1f2: "1-4-E N min S,F s – 1-4-E N min S,F s|~|~|N min S,F s – N min S,F s|~",
    m2: "||||||O",
    m2s2: "1-4-E N min S s – 1-4-E N min S s|~|~|N min S s – N min S s|~|~|~",
    y1M3d1j1m2: "D 5 1, K h N – D 5 1, K h N|~|~||||D 5 1, J h N",
    t: "177373737371737373333773737373707373733337777777777777777737377377737777777777777777777777777777773737737373737777777777733377737773333773777333377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337773777333377377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737773333777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777773377f7f7f7fffffffff7f7f7f7fffffffff1f3f1f3fffffffff7f7f7f7fffffffff0f0f0f0fffffffff7f7f7f7fffffffff",
  },
  date: {
    ".Ff": "X D 6 1 à K h N min S s Z",
    ".Fl": "X D 6 1 à K h N min S s Z",
    ".Fm": "X D 6 1 à K h N min S s",
    ".Fs": "X D 6 1 à K h N",
    ".Lf": "D 6 1 à K h N min S s Z",
    ".Ll": "D 6 1 à K h N min S s Z",
    ".Lm": "D 6 1 à K h N min S s",
    ".Ls": "D 6 1 à K h N",
    ".Mf": "D 5 1, K h N min S s Z",
    ".Ml": "D 5 1, K h N min S s Z",
    ".Mm": "D 5 1, K h N min S s",
    ".Ms": "D 5 1, K h N",
    ".Sf": "1-4-E K h N min S s Z",
    ".Sl": "1-4-E K h N min S s Z",
    ".Sm": "1-4-E K h N min S s",
    ".Ss": "1-4-E K h N",
    ".d": "1-4-E K h N min S s Z",
    ".f": "K h N min S s Z",
    ".l": "K h N min S s Z",
    ".m": "K h N min S s",
    ".s": "K h N",
    M3d1j1m2: "D 5, J h N",
    j1m2: "J h N",
    j1m2s2: "J h N min S s",
    j2m2: "K h N",
    y1M3d1j1m2: "D 5 1, J h N",
  },
};
