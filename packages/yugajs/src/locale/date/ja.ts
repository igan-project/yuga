import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "ja",
  write,
  range: {
    ".F": "|||1年3月D日X|~|~|~",
    ".Fs": "||||||1年3月D日X J:N",
    ".sh": "1/3/D PH:N～1/3/D PH:N|~|~||||PH:N",
    E3M3d1: "1/4/E(W)～1/4/E(W)|4/E(W)～4/E(W)|~",
    E4M4d1: "1/4/E(X)～1/4/E(X)|4/E(X)～4/E(X)|~|3月D日X|~|~|~",
    G3y1M3: "G1/4～1/4|~",
    M3: "1/4～1/4",
    M3d1: "1/4/E～1/4/E|4/E～4/E|~",
    M3d1j1m2: "1/3/D J:N～1/3/D J:N|3/D J:N～3/D J:N|~|3/D J時N分～J時N分|~|~",
    M4: "1/4～1/4",
    M4d1: "1/4/E～1/4/E|4/E～4/E|~",
    h1: "1/3/D PH時～1/3/D PH時|~|~|||PH時|~",
    h1m2: "1/3/D PH:N～1/3/D PH:N|~|~||||PH:N",
    m2: "||||||O",
    y1M3: "1/4～1/4|~",
    y1M3d1: "1/4/E～1/4/E|~|~",
    y1M3d1j1m2: "1/3/D J:N～1/3/D J:N|~|~|1/3/D J時N分～J時N分|~|~",
    y1M4: "1/4～1/4|~",
    y1M4d1: "1/4/E～1/4/E|~|~",
  },
  date: {
    ".F": "1年3月D日X",
    ".Fs": "1年3月D日X J:N",
    E4M4d1: "3月D日X",
    E4y1M4d1: "1年3月D日X",
  },
};
