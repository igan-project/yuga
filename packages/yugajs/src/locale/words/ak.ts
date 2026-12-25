import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ak",
  meridiem: periods("an|anw"),
  relativeWords: {
    second: {
      past: "simasin {0} a atwam",
      future: "simasin {0} mu",
      plain: { one: "{0} s", other: "sima sini {0}" },
      named: { "0": "seesei" },
    },
    minute: {
      past: "sima {0} a atwam",
      future: "sima {0} mu",
      plain: "sima {0}",
      named: { "0": "sima yi" },
    },
    hour: {
      past: { one: "dɔnhwere {0} a atwam", other: "nnɔnhwere {0} a atwam" },
      future: { one: "dɔnhwere {0} mu", other: "nnɔnhwere {0} mu" },
      plain: "dɔnhwere {0}",
      named: { "0": "dɔnhwere yi" },
    },
    day: {
      past: { one: "da{0} a atwam", other: "nna{0} a atwam" },
      future: { one: "da {0} mu", other: "nna {0} mu" },
      plain: { one: "da {0}", other: "nna {0}" },
      named: { "0": "ɛnnɛ", "1": "Ɔkyena", "-1": "nnora" },
    },
    week: {
      past: "nnawɔtwe{0} a atwam",
      future: "nnawɔtwe {0} mu",
      plain: "nnawɔtwe {0}",
      named: { "0": "nnawɔtwe yi", "1": "nnawɔtwe a ɛdi hɔ", "-1": "nnawɔtwe a atwam" },
    },
    month: {
      past: { one: "-{0} bosome a atwam", other: "abosome{0} a atwam" },
      future: { one: "bosome{0} mu", other: "abosome{0} mu" },
      plain: "Bosome {0}",
      named: { "0": "bosome yi", "1": "bosome a ɛdi hɔ", "-1": "bosome a atwam" },
    },
    year: {
      past: { one: "afe {0} a atwam", other: "mfeɛ {0} a atwam" },
      future: { one: "afe {0} mu", other: "mfeɛ {0} mu" },
      plain: "mfeɛ {0}",
      named: { "0": "afe yi", "1": "afe a ɛdi hɔ", "-1": "afe a atwam" },
    },
  },
};
