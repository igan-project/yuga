import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    dayPeriod: { "a. m.": "a. m.", "p. m.": "p. m." },
    "fulld:minute0>hour1": { " – ": "–" },
    "long:day0>day1": { " – ": "–" },
    "long:year0>hour0": { ", ": " a las " },
    "long:year1>hour1": { ", ": " a las " },
    "longd:minute0>hour1": { " – ": "–" },
    "mediumd:minute0>hour1": { " – ": "–" },
    "o:day0>day1": { " – ": "–" },
    "od:minute0>hour1": { " – ": "–" },
    "shortd:minute0>hour1": { " – ": "–" },
    "td:minute0>hour1": { " – ": "–" },
  },
};
