import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "vi",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D/M/YYYY",
    LL: "D [tháng ]M, YYYY",
    LLL: "[lúc ]HH:mm D [tháng ]M, YYYY",
    LLLL: "[lúc ]HH:mm dddd, D [tháng ]M, YYYY",
  },
  weekdaysShort: ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"],
};
