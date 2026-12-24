import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "yue-Hans",
  meridiem: periods("上昼|下昼"),
  months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  weekdaysShort: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
  $months: undefined,
};
