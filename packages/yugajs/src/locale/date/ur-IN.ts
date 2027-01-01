import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "ur-IN",
  write,
  range: {
    x: "PK",
    ".Ff":
      "X، D 5، 1 کو H:N:S Q Z – X، D 5، 1 کو H:N:S Q Z|~|~|X، D 5، 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Fl":
      "X، D 5، 1 کو H:N:S Q Z – X، D 5، 1 کو H:N:S Q Z|~|~|X، D 5، 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Fm": "X، D 5، 1 کو H:N:S Q – X، D 5، 1 کو H:N:S Q|~|~|X، D 5، 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Fs":
      "X، D 5، 1 کو H:N Q – X، D 5، 1 کو H:N Q|~|~|X، D 5، 1 H:N Q – H:N Q|X، D 5، 1 H:N–H:N Q|~|X، D 5، 1 کو H:N Q",
    ".Lf": "D 5، 1 کو H:N:S Q Z – D 5، 1 کو H:N:S Q Z|~|~|D 5، 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Ll": "D 5، 1 کو H:N:S Q Z – D 5، 1 کو H:N:S Q Z|~|~|D 5، 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Lm": "D 5، 1 کو H:N:S Q – D 5، 1 کو H:N:S Q|~|~|D 5، 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Ls":
      "D 5، 1 کو H:N Q – D 5، 1 کو H:N Q|~|~|D 5، 1 H:N Q – H:N Q|D 5، 1 H:N–H:N Q|~|D 5، 1 کو H:N Q",
    ".Mf": "D 5، 1، H:N:S Q Z – D 5، 1، H:N:S Q Z|~|~|D 5، 1 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Ml": "D 5، 1، H:N:S Q Z – D 5، 1، H:N:S Q Z|~|~|D 5، 1 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Mm": "D 5، 1، H:N:S Q – D 5، 1، H:N:S Q|~|~|D 5، 1 H:N:S Q – H:N:S Q|~|~|~",
    ".Ms":
      "D 5، 1، H:N Q – D 5، 1، H:N Q|~|~|D 5، 1 H:N Q – H:N Q|D 5، 1 H:N–H:N Q|~|D 5، 1، H:N Q",
    ".Sf": "D/3/2، H:N:S Q Z – D/3/2، H:N:S Q Z|~|~|D/3/2 H:N:S Q V – H:N:S Q V|~|~|~",
    ".Sl": "D/3/2، H:N:S Q Z – D/3/2، H:N:S Q Z|~|~|D/3/2 H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".Sm": "D/3/2، H:N:S Q – D/3/2، H:N:S Q|~|~|D/3/2 H:N:S Q – H:N:S Q|~|~|~",
    ".Ss": "D/3/2، H:N Q – D/3/2، H:N Q|~|~|D/3/2 H:N Q – H:N Q|D/3/2 H:N–H:N Q|~|D/3/2، H:N Q",
    ".f": "D/3/1، H:N:S Q Z – D/3/1، H:N:S Q Z|~|~|H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".l": "D/3/1، H:N:S Q Z – D/3/1، H:N:S Q Z|~|~|H:N:S Q Z – H:N:S Q Z|~|~|~",
    ".m": "D/3/1، H:N:S Q – D/3/1، H:N:S Q|~|~|H:N:S Q – H:N:S Q|~|~|~",
    ".s": "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|H:N Q",
    ".sh": "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|H:N Q",
    M3: "5 – 5|~",
    M3d1j1m2:
      "D 5، 1، H:N Q – D 5، 1، H:N Q|D 5، H:N Q – D 5، H:N Q|~|D 5 H:N Q – H:N Q|D 5 H:N–H:N Q|~|D 5، H:N Q",
    M4: "5 – 5|~",
    h1: "D/3/1، H Q – D/3/1، H Q|~|~|H Q – H Q|H–H Q|H Q|~",
    h1m2: "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|H:N Q",
    j1: "D/3/1، H Q – D/3/1، H Q|~|~|H Q – H Q|H–H Q|H Q|~",
    j1m1: "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|H:N Q",
    j1m1z3: "D/3/1، H:N Q Z – D/3/1، H:N Q Z|~|~|H:N Q – H:N Q Z|H:N–H:N Q Z|~|H:N Q Z",
    j1m2: "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|H:N Q",
    j2: "D/3/1، H Q – D/3/1، H Q|~|~|H Q – H Q|H–H Q|I Q|~",
    j2m2: "D/3/1، H:N Q – D/3/1، H:N Q|~|~|H:N Q – H:N Q|H:N–H:N Q|~|I:N Q",
    m2: "||||||O",
    y1M3d1j1m2:
      "D 5، 1، H:N Q – D 5، 1، H:N Q|~|~|D 5، 1 H:N Q – H:N Q|D 5، 1 H:N–H:N Q|~|D 5، 1، H:N Q",
    n: "arabext",
    t: "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000037003333003700373700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007777000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000101010000000000010101",
  },
};
