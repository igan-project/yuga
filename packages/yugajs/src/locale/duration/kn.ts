import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "kn",
  duration: build({
    l: { y: { one: "{0} ವರ್ಷ", other: "{0} ವರ್ಷಗಳು" }, h: { one: "{0} ಗಂಟೆ", other: "{0} ಗಂಟೆಗಳು" } },
  }),
};
