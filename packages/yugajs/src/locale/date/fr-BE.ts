import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "fr-BE",
  write,
  range: {
    x: "+BE",
    ".Ff":
      "X D 6 1 à J h N min S s Z – X D 6 1 à J h N min S s Z|~|~|X D 6 1, J h N min S s V – J h N min S s V|~|~|~",
    ".Fl": "|||X D 6 1, J h N min S s Z – J h N min S s Z|~|~|~",
    ".Lf":
      "D 6 1 à J h N min S s Z – D 6 1 à J h N min S s Z|~|~|D 6 1, J h N min S s V – J h N min S s V|~|~|~",
    ".Ll": "|||D 6 1, J h N min S s Z – J h N min S s Z|~|~|~",
    ".M@hebrew": "D 5 1 à D 5 1 G|D 5 à D 5 1 G|D–D 5 1 G|D 5 1 G|~",
    ".Mf":
      "D 5 1, J h N min S s Z – D 5 1, J h N min S s Z|~|~|D 5 1, J h N min S s V – J h N min S s V|~|~|~",
    ".Ml": "D 5 1, K:N:S Z – D 5 1, K:N:S Z|~|~|D 5 1, J h N min S s Z – J h N min S s Z|~|~|~",
    ".Mm": "D 5 1, K:N:S – D 5 1, K:N:S|~|~",
    ".Ms": "D 5 1, K:N – D 5 1, K:N|~|~||||D 5 1, K:N",
    ".Sf":
      "D/4/2 J h N min S s Z – D/4/2 J h N min S s Z|~|~|D/3/2, J h N min S s V – J h N min S s V|~|~|~",
    ".Sl": "|||D/3/2, J h N min S s Z – J h N min S s Z|~|~|~",
    ".f": "E/4/1 J h N min S s Z – E/4/1 J h N min S s Z|~|~|J h N min S s Z – J h N min S s Z|~|~|~",
    ".l": "E/4/1 J h N min S s Z – E/4/1 J h N min S s Z|~|~",
    ".sh": "||||||I:N P",
    M3: "5 – 5|~",
    M3d1j1m2: "D 5 1, K:N – D 5 1, K:N|D 5, K:N – D 5, K:N|~||||D 5, J:N",
    M4: "6 – 6|~",
    j1m2: "||||||J:N",
    m2: "||||||O",
    y1M3d1j1m2: "D 5 1, K:N – D 5 1, K:N|~|~||||D 5 1, J:N",
    t: "17337373333073737133377373737370713133333777777777777777777777737773777777777777777777777777777777777773737373777777777777337773777333377007700007777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777000077377733337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773333770077000077777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777770000777777777777777777777777777777773737373777777777777777777777777737373737777777777777777777777777",
  },
  date: {
    ".Mf": "D 5 1, J h N min S s Z",
    ".Ml": "D 5 1, K:N:S Z",
    ".Mm": "D 5 1, K:N:S",
    ".Ms": "D 5 1, K:N",
    M3d1j1m2: "D 5, J:N",
    j1m2: "J:N",
    j1m2s2: "J:N:S",
    y1M3d1j1m2: "D 5 1, J:N",
  },
};
