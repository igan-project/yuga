import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "sq",
  write,
  range: {
    ".Fm": "X, D 6 1 në H:N:S P – X, D 6 1 në H:N:S P|~|~|X, D 6 1, H:N:S P – H:N:S P|~|~",
    ".Fs":
      "X, D 6 1 në H:N P – X, D 6 1 në H:N P|~|~|X, D 6 1, H:N P – H:N P|X, D 6 1, H:N – H:N P|~|X, D 6 1 në H:N P",
    ".Lm": "D 6 1 në H:N:S P – D 6 1 në H:N:S P|~|~|D 6 1, H:N:S P – H:N:S P|~|~",
    ".Ls":
      "D 6 1 në H:N P – D 6 1 në H:N P|~|~|D 6 1, H:N P – H:N P|D 6 1, H:N – H:N P|~|D 6 1 në H:N P",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~|D 5 1, H:N:S P – H:N:S P|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    ".Sm": "D.3.2, H:N:S P – D.3.2, H:N:S P|~|~|D.3.2, H:N:S P – H:N:S P|~|~",
    ".Ss": "D.3.2, H:N P – D.3.2, H:N P|~|~|D.3.2, H:N P – H:N P|D.3.2, H:N – H:N P|~|D.3.2, H:N P",
    ".m": "D.3.1, H:N:S P – D.3.1, H:N:S P|~|~|H:N:S P – H:N:S P|~|~",
    ".s": "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    ".sh": "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    M3: "5 – 5",
    M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|D 5, H:N P – D 5, H:N P|~|D 5, H:N P – H:N P|D 5, H:N – H:N P|~|D 5, H:N P",
    M4: "6 – 6",
    h1: "D.3.1, H P – D.3.1, H P|~|~|H P – H P|H – H P|H P|~",
    h1m2: "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1: "D.3.1, H P – D.3.1, H P|~|~|H P – H P|H – H P|H P|~",
    j1m1: "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1m1z3: "D.3.1, H:N P, Z – D.3.1, H:N P, Z|~|~|H:N P – H:N P, Z|H:N – H:N P, Z|~|H:N P, Z",
    j1m2: "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j2: "D.3.1, H P – D.3.1, H P|~|~|H P – H P|H – H P|I P|~",
    j2m2: "D.3.1, H:N P – D.3.1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|I:N P",
    m2: "||||||O",
    y1M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    P: "e paradites>p.d.|e pasdites>m.d.",
    "P.sH": "e paradites>p.d.|e pasdites>m.d.|>",
    PBj1: "e paradites>e paradites|e pasdites>e pasdites|e natës>e natës|e mëngjesit>e mëngjesit|e mesditës>e mesditës|e mbrëmjes>e mbrëmjes",
    t: "17737373737173737373777373737371737373737777777777777777777777737773777777777777777777777777777777777773737373777777777777777773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773737773777373777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777773737373777777777777777777777777737373737777777777777777777777777",
  },
};
