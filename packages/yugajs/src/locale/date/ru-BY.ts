import { type yuga } from "yugajs";

export default <yuga.DatePack>{
  kind: "date",
  tag: "ru-BY",
  range: {},
  date: {
    ".M": "D 5 1 г.",
    ".Mm": "D 5 1 г., K:N:S",
    ".Ms": "D 5 1 г., K:N",
    ".d": "E.4.1, K:N:S Z",
    "5": "июля>июл.|июня>июн.|марта>мар.",
    E3M3d1: "W, D 5",
    E3y1M3d1: "W, D 5 1 г.",
    M3d1: "D 5",
    M3d1j1m2: "D 5, J:N",
    W: "Вс>вс|Вт>вт|Пн>пн|Пт>пт|Сб>сб|Ср>ср|Чт>чт",
    j1m2: "J:N",
    j1m2s2: "J:N:S",
    y1M3d1: "D 5 1 г.",
    y1M3d1j1m2: "D 5 1 г., J:N",
  },
};
