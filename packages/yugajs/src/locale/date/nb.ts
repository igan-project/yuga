import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "nb",
  write,
  range: {
    ".Ff": "|||X D. 6 1, K:N:S V–K:N:S V|~|~|~",
    ".Lf": "|||D. 6 1, K:N:S V–K:N:S V|~|~|~",
    ".Mf": "|||D. 5 1, K:N:S V–K:N:S V|~|~|~",
    ".Sf": "|||D.3.1, K:N:S V–K:N:S V|~|~|~",
    ".sh": "D.3.1, H:N P–D.3.1, H:N P|~|~|H:N P–H:N P|H:N–H:N P|~|I:N P",
    Bj1: "|||K–K t|~",
    M3: "9–9|~",
    M3d1j1m2: "||||||D. 5, J:N",
    M4: "6–6",
    h1: "D.3.1, H P–D.3.1, H P|~|~|H P–H P|H–H P|H P|~",
    h1m2: "D.3.1, H:N P–D.3.1, H:N P|~|~|H:N P–H:N P|H:N–H:N P|~|H:N P",
    j1: "|||K–K t|~",
    j1m2: "||||||J:N",
    j2: "|||K–K t|~",
    m2: "||||||O",
    y1M3d1j1m2: "||||||D. 5 1, J:N",
    P: "am>a.m.|pm>p.m.",
  },
  date: {
    ".d": "D.3.1, K:N:S Z",
    M3d1j1m2: "D. 5, J:N",
    j1m2: "J:N",
    j1m2s2: "J:N:S",
    y1M3d1j1m2: "D. 5 1, J:N",
  },
};
