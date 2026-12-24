import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "fr-CA",
  duration: build({
    s: {
      M: "{0} m.",
      m: "{0} min",
      S: "{0} ms",
      d: "{0} j",
      w: "{0} sem.",
      y: { one: "{0} an", other: "{0} ans" },
      h: "{0} h",
      u: "{0} μs",
      n: "{0} ns",
      s: "{0} s",
    },
    n: { u: "{0}μs" },
    l: {
      d: { one: "{0} jour", other: "{0} jours" },
      h: { one: "{0} heure", other: "{0} heures" },
      u: { one: "{0} microseconde", other: "{0} microsecondes" },
      S: { one: "{0} milliseconde", other: "{0} millisecondes" },
      m: { one: "{0} minute", other: "{0} minutes" },
      M: "{0} mois",
      n: { one: "{0} nanoseconde", other: "{0} nanosecondes" },
      w: { one: "{0} semaine", other: "{0} semaines" },
      y: { one: "{0} an", other: "{0} ans" },
    },
  }),
};
