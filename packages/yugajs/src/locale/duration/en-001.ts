import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";
import serves from "../serves/en-001.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "en-001",
  serves,
  duration: build({ s: { m: { other: "{0} mins", one: "{0} min" } }, n: { M: "{0}m" } }),
};
