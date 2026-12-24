import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "pl",
  relativeWords: {
    day: {
      past: { one: "{0} dzień temu", other: "{0} dni temu" },
      future: { one: "za {0} dzień", other: "za {0} dni" },
      plain: { one: "{0} dzień", other: "{0} dni" },
    },
  },
};
