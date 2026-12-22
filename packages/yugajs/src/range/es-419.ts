import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    "long:day0>day1": { " – ": "–" },
    "long:year0>hour0": { ", ": " a las " },
    "long:year1>hour1": { ", ": " a las " },
    "o:day0>day1": { " – ": "–" },
  },
};
