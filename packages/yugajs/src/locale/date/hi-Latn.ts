import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "hi-Latn",
  write,
  range: {
    "9": "Sep>Sept",
    ".F": "|||X, D 6 1|~|~|~",
    ".Ff":
      "X, D 6 1, H:N:S Q Z par – X, D 6 1, H:N:S Q Z par|~|~|X, D 6 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Fl":
      "X, D 6 1, H:N:S Q Z par – X, D 6 1, H:N:S Q Z par|~|~|X, D 6 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Fm": "X, D 6 1, H:N:S Q par – X, D 6 1, H:N:S Q par|~|~|X, D 6 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Fs":
      "X, D 6 1, H:N Q par – X, D 6 1, H:N Q par|~|~|X, D 6 1 H:N Q – H:N Q|X, D 6 1 H:N – H:N Q|~|X, D 6 1, H:N Q par",
    ".L": "||D – D 6, 1",
    ".Lf": "D 6, 1, H:N:S Q Z par – D 6, 1, H:N:S Q Z par|~|~|D 6, 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Ll": "D 6, 1, H:N:S Q Z par – D 6, 1, H:N:S Q Z par|~|~|D 6, 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Lm": "D 6, 1, H:N:S Q par – D 6, 1, H:N:S Q par|~|~|D 6, 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Ls":
      "D 6, 1, H:N Q par – D 6, 1, H:N Q par|~|~|D 6, 1 H:N Q – H:N Q|D 6, 1 H:N – H:N Q|~|D 6, 1, H:N Q par",
    ".M": "||D – D 5, 1",
    ".Mf": "E 5, 1, H:N:S Q Z – E 5, 1, H:N:S Q Z|~|~|D 5, 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Ml": "E 5, 1, H:N:S Q Z – E 5, 1, H:N:S Q Z|~|~|D 5, 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Mm": "E 5, 1, H:N:S Q – E 5, 1, H:N:S Q|~|~|D 5, 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Ms":
      "E 5, 1, H:N Q – E 5, 1, H:N Q|~|~|E 5, 1 H:N Q – H:N Q|E 5, 1 H:N – H:N Q|~|E 5, 1, H:N Q",
    ".Sf": "E/4/1, H:N:S Q Z – E/4/1, H:N:S Q Z|~|~|D/3/1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Sl": "E/4/1, H:N:S Q Z – E/4/1, H:N:S Q Z|~|~|D/3/1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Sm": "E/4/1, H:N:S Q – E/4/1, H:N:S Q|~|~|D/3/1 H:N:S Q – H:N:S Q|~|~|~",
    ".Ss": "E/4/1, H:N Q – E/4/1, H:N Q|~|~|E/4/1 H:N Q – H:N Q|E/4/1 H:N – H:N Q|~|E/4/1, H:N Q",
    ".f": "D/3/1, H:N:S Q Z – D/3/1, H:N:S Q Z|~|~|H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".l": "D/3/1, H:N:S Q Z – D/3/1, H:N:S Q Z|~|~|H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".m": "D/3/1, H:N:S Q – D/3/1, H:N:S Q|~|~|H:N:S Q – H:N:S Q|~|~|~",
    ".s": "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|H:N Q",
    ".sh": "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|H:N Q",
    E4M4d1: "|||X, D 6|~|~|~",
    G3y1M3: "||5 1 G|~|~|~|~",
    M3: "9 – 9|~|9|~|~|~|~",
    M3d1: "||D–D 5",
    M3d1j1m2:
      "D 5, 1, H:N Q – D 5, 1, H:N Q|D 5, H:N Q – D 5, H:N Q|~|D 5 H:N Q – H:N Q|D 5 H:N – H:N Q|~|D 5, H:N Q",
    M4: "6 – 6",
    M4d1: "||D–D 6",
    h1: "D/3/1, H Q – D/3/1, H Q|~|~|H Q – H Q|H–H Q|H Q|~",
    h1m2: "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|H:N Q",
    j1: "D/3/1, H Q – D/3/1, H Q|~|~|H Q – H Q|H–H Q|H Q|~",
    j1m1: "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|H:N Q",
    j1m1z3: "D/3/1, H:N Q Z – D/3/1, H:N Q Z|~|~|H:N Q – H:N Q Z|H:N – H:N Q Z|~|H:N Q Z",
    j1m2: "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|H:N Q",
    j2: "D/3/1, H Q – D/3/1, H Q|~|~|H Q – H Q|H–H Q|I Q|~",
    j2m2: "D/3/1, H:N Q – D/3/1, H:N Q|~|~|H:N Q – H:N Q|H:N – H:N Q|~|I:N Q",
    m2: "||||||O",
    y1M3d1: "||D – D 5, 1",
    y1M3d1j1m2:
      "D 5, 1, H:N Q – D 5, 1, H:N Q|~|~|D 5, 1 H:N Q – H:N Q|D 5, 1 H:N – H:N Q|~|D 5, 1, H:N Q",
    y1M4d1: "||D – D 6, 1",
    t: "17337373333073737333377373737371737373232777777777777777777777737773777777777707077777777777777777777773737373777777777777337773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377737377737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773333773777333377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337777777777777777777777777777777771737173777777777777777777777777737373737777777777777777777777777",
  },
  date: {
    ".F": "X, D 6 1",
    E3y1M3d1: "W, D 5, 1",
    E4M4d1: "X, D 6",
    E4y1M4d1: "X, D 6 1",
  },
};
