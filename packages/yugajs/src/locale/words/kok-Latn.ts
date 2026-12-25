import { type yuga } from "yugajs";
import base from "./bg.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "kok-Latn",
  relativeWords: {
    second: {
      past: "{0} sekond adim",
      future: { one: "{0} sekondan", other: "{0} sekondanim" },
      plain: "{0} sekond",
      named: { "0": "atam" },
      plurals: "hi",
    },
    minute: {
      past: { one: "{0} minut adim", other: "{0} mintam adim" },
      future: { one: "{0} mintan", other: "{0} mintanim" },
      plain: { one: "{0} minut", other: "{0} mintam" },
      named: { "0": "ho minut" },
      plurals: "hi",
    },
    hour: {
      past: { one: "{0} vor adim", other: "{0} voram adim" },
      future: { one: "{0} voran", other: "{0} voranim" },
      plain: { one: "{0} vor", other: "{0} voram" },
      named: { "0": "hem vor" },
      plurals: "hi",
    },
    day: {
      past: "{0} dis adim",
      future: { one: "{0} disan", other: "{0} disanim" },
      plain: "{0} dis",
      named: { "0": "aiz", "1": "faleam", "-1": "kal" },
      plurals: "hi",
    },
    week: {
      past: "{0} suman adim",
      future: { one: "{0} sumanan", other: "{0} sumananim" },
      plain: "{0} suman",
      named: { "0": "ho suman", "1": "fuddlo suman", "-1": "fattlo suman" },
      plurals: "hi",
    },
    month: {
      past: { one: "{0} mhoino adim", other: "{0} mhoine adim" },
      future: { one: "{0} mhoinean", other: "{0} mhoineanim" },
      plain: { one: "{0} mhoino", other: "{0} mhoine" },
      named: { "0": "ho mhoino", "1": "fuddlo mhoino", "-1": "fattlo mhoino" },
      plurals: "hi",
    },
    year: {
      past: { one: "{0} voros adim", other: "{0} vorsam adim" },
      future: { one: "{0} vorsan", other: "{0} vorsanim" },
      plain: { one: "{0} voros", other: "{0} vorsam" },
      named: { "0": "ondum", "1": "fuddlem voros", "-1": "porum" },
      plurals: "hi",
    },
  },
};
