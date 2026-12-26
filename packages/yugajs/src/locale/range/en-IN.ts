import { type yuga } from "yugajs";
import serves from "../serves/en-IN.js";

export default <yuga.RangePack>{
  kind: "range",
  tag: "en-IN",
  serves,
  range: {
    ".F": "|||X, D 6 1|~|~|~",
    ".Fm": "X, D 6 1 at H:N:S P – X, D 6 1 at H:N:S P|~|~|X, D 6 1, H:N:S P – H:N:S P|~|~",
    ".Fs":
      "X, D 6 1 at H:N P – X, D 6 1 at H:N P|~|~|X, D 6 1, H:N P – H:N P|X, D 6 1, H:N – H:N P|~|X, D 6 1 at H:N P",
    ".L": "||D–D 6 1",
    ".Lm": "D 6 1 at H:N:S P – D 6 1 at H:N:S P|~|~|D 6 1, H:N:S P – H:N:S P|~|~",
    ".Ls":
      "D 6 1 at H:N P – D 6 1 at H:N P|~|~|D 6 1, H:N P – H:N P|D 6 1, H:N – H:N P|~|D 6 1 at H:N P",
    ".M": "D 5 1 – D 5 1|D 5 – D 5 1|D–D 5 1|D 5 1|~|~|~",
    ".Mm": "D 5 1, H:N:S P – D 5 1, H:N:S P|~|~|D 5 1, H:N:S P – H:N:S P|~|~",
    ".Ms": "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    ".Sm": "E/4/2, H:N:S P – E/4/2, H:N:S P|~|~|D/3/2, H:N:S P – H:N:S P|~|~",
    ".Ss": "E/4/2, H:N P – E/4/2, H:N P|~|~|E/4/2, H:N P – H:N P|E/4/2, H:N – H:N P|~|E/4/2, H:N P",
    ".m": "D/3/1, H:N:S P – D/3/1, H:N:S P|~|~|H:N:S P – H:N:S P|~|~",
    ".s": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    ".sH": "|||K:N–K:N|~|~",
    ".sh": "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    Bj1: "||D/3/1, H P – D/3/1, H P||H – H P",
    E4M4d1: "|||X, D 6|~|~|~",
    G3y1M3: "|5 – 5 1 G",
    H2m2: "|||K:N–K:N|~|~",
    M3d1: "D 5 1 – D 5 1|D 5 – D 5|D–D 5|D 5|~|~|~",
    M4: "6 – 6",
    M4d1: "||D–D 6",
    h1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1m1: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j1m1z3: "D/3/1, H:N P Z – D/3/1, H:N P Z|~|~|H:N P – H:N P Z|H:N – H:N P Z|~|H:N P Z",
    j1m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|H:N P",
    j2m2: "D/3/1, H:N P – D/3/1, H:N P|~|~|H:N P – H:N P|H:N – H:N P|~|I:N P",
    m2: "||||||O",
    y1M3d1j1m2:
      "D 5 1, H:N P – D 5 1, H:N P|~|~|D 5 1, H:N P – H:N P|D 5 1, H:N – H:N P|~|D 5 1, H:N P",
    y1M4d1: "||D–D 6 1",
    "5": "Sep>Sept",
    P: "AM>am|PM>pm",
    "P.sH": "AM>am|PM>pm|>",
    PBj1: "AM>am|PM>pm|in the morning>in the morning|noon>noon|in the afternoon>in the afternoon|in the evening>in the evening|at night>at night",
    t: "17337373333073737333377373737371737373737777777777777777777777737773777777777777777777777777777777777773737373777777777777337773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377737377737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773333773777333377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777337777777777777777777777777777777771737173777777777777777777777777707070707777777770707070777777777",
  },
};
