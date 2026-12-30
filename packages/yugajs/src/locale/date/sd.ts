import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "sd",
  write,
  range: {
    ".Fm": "X, 5 D, 1 H:N:S P – X, 5 D, 1 H:N:S P|~|~|X, 5 D, 1 H:N:S P – H:N:S P|~|~",
    ".Fs":
      "X, 5 D, 1 H:N P – X, 5 D, 1 H:N P|~|~|X, 5 D, 1 H:N P – H:N P|X, 5 D, 1 H:N–H:N P|~|X, 5 D, 1 H:N P",
    ".Lm": "1 5 D H:N:S P – 1 5 D H:N:S P|~|~|1 5 D H:N:S P – H:N:S P|~|~",
    ".Ls": "1 5 D H:N P – 1 5 D H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D H:N P",
    ".Mm": "1 5 D H:N:S P – 1 5 D H:N:S P|~|~|1 5 D H:N:S P – H:N:S P|~|~",
    ".Ms": "1 5 D H:N P – 1 5 D H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D H:N P",
    ".Sm": "1-4-E H:N:S P – 1-4-E H:N:S P|~|~|1-4-E H:N:S P – H:N:S P|~|~",
    ".Ss": "1-4-E H:N P – 1-4-E H:N P|~|~|1-4-E H:N P – H:N P|1-4-E H:N–H:N P|~|1-4-E H:N P",
    ".m": "1-4-E H:N:S P – 1-4-E H:N:S P|~|~|H:N:S P – H:N:S P|~|~",
    ".s": "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    ".sh": "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    Bj1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H – H P|H P|~",
    G3y1M3: "5 1 – 5 1 G|5 – 5 1 G|G 1 5|~|~|~|~",
    M3: "5 – 5|~",
    M3d1j1m2:
      "1 5 D H:N P – 1 5 D H:N P|5 D H:N P – 5 D H:N P|~|5 D H:N P – H:N P|5 D H:N–H:N P|~|5 D H:N P",
    M4: "5 – 5|~",
    h1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|H P|~",
    h1m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|H P|~",
    j1m1: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1m1z3: "1-4-E H:N P Z – 1-4-E H:N P Z|~|~|H:N P – H:N P Z|H:N–H:N P Z|~|H:N P Z",
    j1m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j2: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|I P|~",
    j2m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|I:N P",
    m1s1f2: "1-4-E N:S.F – 1-4-E N:S.F|~|~|N:S.F – N:S.F|~",
    m2: "||||||O",
    y1M3d1j1m2: "1 5 D H:N P – 1 5 D H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D H:N P",
    P: "صبح، منجهند>صبح|منجهند، شام>شام",
    "P.sH": "صبح، منجهند>صبح|منجهند، شام>شام|>",
    t: "0030707030300373713130000000000000000000000070707070007070707000000000000000000000007070707000707070700000000000000000000733700070003030037001313000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000073370037003333003700373700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007777000700030300370013130000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000733700000000000000000000000000000000101010000000000010101",
  },
};
