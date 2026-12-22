import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { AM: "am", PM: "pm" },
    "full:month0>year0": { ", ": " " },
    "full:month1>year1": { ", ": " " },
    "fulld:month2>year2": { ", ": " " },
    "fulld:weekday2>day2": { " ": ", " },
    "long:day0>day1": { " – ": "–" },
    "medium:day0>day1": { " – ": "–" },
    "medium:year0>hour0": { " at ": ", " },
    "medium:year1>hour1": { " at ": ", " },
    "o:day0>day1": { " – ": "–" },
    "o:year0>hour0": { " at ": ", " },
    "o:year1>hour1": { " at ": ", " },
  },
};
