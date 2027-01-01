import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "pt",
  write,
  range: {
    x: "AO CH CV GQ GW LU MO MZ PT ST TL",
    ".F": "||X, D de 6 – X, D de 6 de 1",
    ".Ff": "|||X, D de 6 de 1 K:N:S V – K:N:S V|~|~|~",
    ".Lf": "|||D de 6 de 1 K:N:S V – K:N:S V|~|~|~",
    ".Mf": "|||D de 5 de 1 K:N:S V – K:N:S V|~|~|~",
    ".Sf": "|||E/4/1 K:N:S V – K:N:S V|~|~|~",
    ".sh": "||||||I:N P",
    Bj1: "|||Kh - Kh|~",
    E3M3d1: "||W, D de 5 – W, D de 5",
    E4M4d1: "||X, D de 6 – X, D de 6",
    G3y1M3: "5 1 – 5 1 G|5 – 5 1 G",
    M3: "5 – 5",
    M3d1j1m2: "||||||D de 5, J:N",
    M4: "6 – 6",
    j1: "|||Kh - Kh|~",
    j1m2: "||||||J:N",
    j2: "|||Kh - Kh|~",
    m2: "||||||O",
    y1M3d1j1m2: "||||||D de 5 de 1, J:N",
    t: "177373737371737373737773737373717373737377777777777777777777777377737777777777575777777777777777777777737373737777777757577777737773333773777131377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337773777333377377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737771313777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777773377f7f7f7fffffffff7f7f7f7fffffffff3f3f3f3fffffffff7f7f7f7fffffffff0f0f3f3fffffffff7f7f7f7fffffffff",
  },
  date: {
    ".d": "E/4/1, K:N:S Z",
    M3d1j1m2: "D de 5, J:N",
    j1m2: "J:N",
    j1m2s2: "J:N:S",
    y1M3d1j1m2: "D de 5 de 1, J:N",
  },
};
