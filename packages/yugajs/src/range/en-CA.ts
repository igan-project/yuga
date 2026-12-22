import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { AM: "a.m.", PM: "p.m." },
    "full:day0>weekday1": { " – ": "–" },
    "full:year0>weekday1": { " – ": "–" },
    "long:day0>day1": { " – ": "–" },
    "long:day0>month1": { " – ": "–" },
    "long:year0>month1": { " – ": "–" },
    "medium:day0>day1": { " – ": "–" },
    "medium:day0>month1": { " – ": "–" },
    "medium:year0>hour0": { " at ": ", " },
    "medium:year0>month1": { " – ": "–" },
    "medium:year1>hour1": { " at ": ", " },
    "o:day0>day1": { " – ": "–" },
    "o:day0>month1": { " – ": "–" },
    "o:year0>hour0": { " at ": ", " },
    "o:year0>month1": { " – ": "–" },
    "o:year1>hour1": { " at ": ", " },
  },
};
