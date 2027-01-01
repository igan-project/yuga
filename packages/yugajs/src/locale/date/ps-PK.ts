import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "ps-PK",
  write,
  range: {
    x: "AF",
    ".Ff":
      "X د 1 د 5 D په H:N:S P Z – X د 1 د 5 D په H:N:S P Z|~|~|X د 1 د 5 D H:N:S P V – H:N:S P V|~|~|~",
    ".Fl":
      "X د 1 د 5 D په H:N:S P Z – X د 1 د 5 D په H:N:S P Z|~|~|X د 1 د 5 D H:N:S P Z – H:N:S P Z|~|~|~",
    ".Fm":
      "X د 1 د 5 D په H:N:S P – X د 1 د 5 D په H:N:S P|~|~|X د 1 د 5 D H:N:S P – H:N:S P|~|~|~",
    ".Fs":
      "X د 1 د 5 D په H:N P – X د 1 د 5 D په H:N P|~|~|X د 1 د 5 D H:N P – H:N P|X د 1 د 5 D H:N–H:N P|~|X د 1 د 5 D په H:N P",
    ".Lf": "1 5 D په H:N:S P Z – 1 5 D په H:N:S P Z|~|~|1 5 D H:N:S P V – H:N:S P V|~|~|~",
    ".Ll": "1 5 D په H:N:S P Z – 1 5 D په H:N:S P Z|~|~|1 5 D H:N:S P Z – H:N:S P Z|~|~|~",
    ".Lm": "1 5 D په H:N:S P – 1 5 D په H:N:S P|~|~|1 5 D H:N:S P – H:N:S P|~|~|~",
    ".Ls":
      "1 5 D په H:N P – 1 5 D په H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D په H:N P",
    ".Mf": "1 5 D H:N:S P Z – 1 5 D H:N:S P Z|~|~|1 5 D H:N:S P V – H:N:S P V|~|~|~",
    ".Ml": "1 5 D H:N:S P Z – 1 5 D H:N:S P Z|~|~|1 5 D H:N:S P Z – H:N:S P Z|~|~|~",
    ".Mm": "1 5 D H:N:S P – 1 5 D H:N:S P|~|~|1 5 D H:N:S P – H:N:S P|~|~|~",
    ".Ms": "1 5 D H:N P – 1 5 D H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D H:N P",
    ".Sf": "1-4-E H:N:S P Z – 1-4-E H:N:S P Z|~|~|1-4-E H:N:S P V – H:N:S P V|~|~|~",
    ".Sl": "1-4-E H:N:S P Z – 1-4-E H:N:S P Z|~|~|1-4-E H:N:S P Z – H:N:S P Z|~|~|~",
    ".Sm": "1-4-E H:N:S P – 1-4-E H:N:S P|~|~|1-4-E H:N:S P – H:N:S P|~|~|~",
    ".Ss": "1-4-E H:N P – 1-4-E H:N P|~|~|1-4-E H:N P – H:N P|1-4-E H:N–H:N P|~|1/3/D H:N P",
    ".f": "1-4-E H:N:S P Z – 1-4-E H:N:S P Z|~|~|H:N:S P Z – H:N:S P Z|~|~|~",
    ".l": "1-4-E H:N:S P Z – 1-4-E H:N:S P Z|~|~|H:N:S P Z – H:N:S P Z|~|~|~",
    ".m": "1-4-E H:N:S P – 1-4-E H:N:S P|~|~|H:N:S P – H:N:S P|~|~|~",
    ".s": "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    ".sh": "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    Bj1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|H P|~",
    M3: "9 – 9|~",
    M3d1j1m2:
      "1 5 D H:N P – 1 5 D H:N P|5 D H:N P – 5 D H:N P|~|5 D H:N P – H:N P|5 D H:N–H:N P|~|5 D H:N P",
    M4: "0 – 0|~",
    h1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|H P|~",
    h1m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|H P|~",
    j1m1: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j1m1z3: "1-4-E H:N P Z – 1-4-E H:N P Z|~|~|H:N P – H:N P Z|H:N–H:N P Z|~|H:N P Z",
    j1m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|H:N P",
    j2: "1-4-E H P – 1-4-E H P|~|~|H P – H P|H–H P|I P|~",
    j2m2: "1-4-E H:N P – 1-4-E H:N P|~|~|H:N P – H:N P|H:N–H:N P|~|I:N P",
    m2: "||||||O",
    y1M3d1j1m2: "1 5 D H:N P – 1 5 D H:N P|~|~|1 5 D H:N P – H:N P|1 5 D H:N–H:N P|~|1 5 D H:N P",
    P: "AM>غ.م.|PM>غ.و.",
    "P.sH": "AM>غ.م.|PM>غ.و.|>",
    t: "0030707020200373702120000000000003737131300070707070007070707000000000000070707070007070707000707070700000000000007070707722700070003030000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000037003333003700373700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007777000700030300000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000101010000000000010101",
  },
};
