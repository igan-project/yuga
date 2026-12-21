import { type yuga } from "yugajs";
import { build } from "./_build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ n: { m: "{0} mnt", L: [", ", ", ", ", ", ", "] } }),
};
