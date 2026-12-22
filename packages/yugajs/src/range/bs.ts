import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    "full:day0>weekday1": { ". – ": " – " },
    "full:year0>weekday1": { ". – ": " – " },
    "long:day0>day1": { ". – ": "–" },
    "long:year0>day1": { ". – ": " – " },
    "medium:day0>day1": { ". – ": "–" },
    "medium:year0>day1": { ". – ": " – " },
    "o:day0>day1": { ". – ": "–" },
    "o:day0>month0": { ".": ". " },
    "o:day1>month1": { ".": ". " },
    "o:month0>year0": { ".": ". " },
    "o:month1>year1": { ".": ". " },
    "o:year0>day1": { ". – ": " – " },
    "short:day0>month0": { ".": ". " },
    "short:day1>month1": { ".": ". " },
    "short:month0>year0": { ".": ". " },
    "short:month1>year1": { ".": ". " },
    "short:year0>day1": { ". – ": " – " },
    "shortd:day2>month2": { ".": ". " },
    "shortd:month2>year2": { ".": ". " },
    "t:day0>month0": { ".": ". " },
    "t:day1>month1": { ".": ". " },
    "t:month0>year0": { ".": ". " },
    "t:month1>year1": { ".": ". " },
  },
};
