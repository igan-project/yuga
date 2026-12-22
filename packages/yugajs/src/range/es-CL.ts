import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { "a.m.": "a. m.", "p.m.": "p. m." },
    "long:day0>day1": { " – ": "–" },
    "o:day0>day1": { " – ": "–" },
  },
};
