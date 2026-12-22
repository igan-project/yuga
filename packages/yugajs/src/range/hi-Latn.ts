import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { dopahar: "PM", noon: "PM", shaam: "PM", subah: "AM" },
    "full:dayPeriod0>weekday1": { " baje – ": " par – " },
    "full:dayPeriod1>": { " baje": " par" },
    "full:month0>year0": { ", ": " " },
    "full:month1>year1": { ", ": " " },
    "fulld:month2>year2": { ", ": " " },
    "fulld:weekday2>day2": { " ": ", " },
    "long:dayPeriod0>day1": { " baje – ": " par – " },
    "long:dayPeriod1>": { " baje": " par" },
    "medium:year0>hour0": { " at ": ", " },
    "medium:year1>hour1": { " at ": ", " },
    "o:year0>hour0": { " at ": ", " },
    "o:year1>hour1": { " at ": ", " },
  },
};
