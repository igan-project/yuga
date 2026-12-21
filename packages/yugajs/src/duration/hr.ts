import { type yuga } from "yugajs";
import { build } from "./_build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ l: { L: [" i ", ", ", ", ", " i "] }, s: { L: [" i ", ", ", ", ", " i "] } }),
};
