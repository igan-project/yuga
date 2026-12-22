import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { AM: "am", PM: "pm" },
    "long:day0>day1": { " – ": "–" },
    "medium:day0>day1": { " – ": "–" },
    "medium:year0>hour0": { " at ": ", " },
    "medium:year1>hour1": { " at ": ", " },
    "o:day0>day1": { " – ": "–" },
    "o:year0>hour0": { " at ": ", " },
    "o:year1>hour1": { " at ": ", " },
  },
};
