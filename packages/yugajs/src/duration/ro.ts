import { type yuga } from "yugajs";
import { build } from "./_build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ n: { w: "{0} săpt.", L: [", ", ", ", ", ", ", "] } }),
};
