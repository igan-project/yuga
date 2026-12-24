import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ha",
  meridiem: periods("sf|ym"),
  relativeWords: {
    second: {
      past: { one: "dakika {0} da ta gabata", other: "dakiku {0} da suka gabata" },
      future: { one: "cikin dakika {0}", other: "cikin dakiku {0}" },
      plain: { one: "daƙiƙa {0}", other: "daƙiƙoƙi {0}" },
    },
    minute: {
      past: { one: "minti {0} da ya gabata", other: "mintuna {0} da suka gabata" },
      future: { one: "cikin minti {0}", other: "cikin mintuna {0}" },
      plain: { one: "minti {0}", other: "mintoci {0}" },
    },
    hour: {
      past: { one: "awa {0} da ta gabata", other: "awanni {0} da suka gabata" },
      future: { one: "cikin awa {0}", other: "cikin awanni {0}" },
      plain: { one: "sa′a {0}", other: "sa′o′i {0}" },
    },
    day: {
      past: { one: "kwana {0} da ya gabata", other: "kwanaki {0} da suka gabata" },
      future: "a cikin kwanaki {0}",
      plain: { one: "rana {0}", other: "ranaku {0}" },
    },
    week: {
      past: { one: "mako {0} da ya gabata", other: "makonni {0} da suka gabata" },
      future: { one: "a cikin mako {0}", other: "a cikin makonni {0}" },
      plain: { one: "mako {0}", other: "makonni {0}" },
    },
    month: {
      past: { one: "wata {0} da ya gabata", other: "watanni {0} da suka gabata" },
      future: { one: "a cikin watan {0}", other: "a cikin watanni {0}" },
      plain: { one: "wata {0}", other: "watanni {0}" },
    },
    year: {
      past: { one: "shekara {0} da ta gabata", other: "shekaru {0} da suka gabata" },
      future: { one: "a shekarar {0}", other: "a shekaru {0}" },
      plain: { one: "shekara {0}", other: "shekaru {0}" },
    },
  },
};
