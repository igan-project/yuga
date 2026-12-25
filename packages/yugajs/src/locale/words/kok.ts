import { type yuga } from "yugajs";
import base from "./bg.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "kok",
  relativeWords: {
    second: {
      past: "{0} सॅकंड आदीं",
      future: { one: "{0} सॅकंडान", other: "{0} सॅकंडानीं" },
      plain: { one: "{0} सॅकंड", other: "{0} सेकंदांनी" },
      plurals: "hi",
    },
    minute: {
      past: { one: "{0} मिनूट आदीं", other: "{0} मिणटां आदीं" },
      future: { one: "{0} मिणटान", other: "{0} मिणटांनी" },
      plain: { one: "{0} मिन", other: "{0} मिण्टां" },
      named: { "0": "हो मिनूट" },
      plurals: "hi",
    },
    hour: {
      past: { one: "{0} वर आदीं", other: "{0} वरां आदीं" },
      future: { one: "{0} वरान", other: "{0} वरांनीं" },
      plain: { one: "{0} वर", other: "{0} वरां" },
      plurals: "hi",
    },
    day: { future: { one: "{0} दिसान", other: "{0} दिसानीं" }, plurals: "hi" },
    week: {
      past: { one: "{0} सप्तक आदीं", other: "{0} सप्तकां आदीं" },
      future: { one: "{0} सप्तकान", other: "{0} सप्तकांनीं" },
      plain: { one: "{0} सप्तक", other: "{0} सप्तकां" },
      named: { "0": "हो सप्तक", "1": "फुडलो सप्तक", "-1": "फाटलो सप्तक" },
      plurals: "hi",
    },
    month: {
      past: { one: "{0} म्हयनो आदीं", other: "{0} म्हयने आदीं" },
      future: { one: "{0} म्हयन्यान", other: "{0} म्हयन्यानीं" },
      plain: { one: "{0} म्हयनो", other: "{0} म्ह" },
      plurals: "hi",
    },
    year: {
      past: { one: "{0} वर्स आदीं", other: "{0} वर्सां आदीं" },
      future: { one: "{0} वर्सान", other: "{0} वर्सांनीं" },
      plain: { one: "{0} वर्स", other: "{0} वर्सां" },
      named: { "0": "हें वर्स", "1": "फुडलें वर्स", "-1": "पोरूं" },
      plurals: "hi",
    },
  },
};
