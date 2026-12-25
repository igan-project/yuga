import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "eo",
  relativeWords: {
    second: {
      past: { one: "antaŭ {0} sekundo", other: "antaŭ {0} sekundoj" },
      future: { one: "post {0} sekundo", other: "post {0} sekundoj" },
      plain: { one: "{0} sekundo", other: "{0} sekundoj" },
      named: { "0": "nun" },
    },
    minute: {
      past: { one: "antaŭ {0} minuto", other: "antaŭ {0} minutoj" },
      future: { one: "post {0} minuto", other: "post {0} minutoj" },
      plain: { one: "{0} minuto", other: "{0} minutoj" },
      named: { "0": "nuna minuto" },
    },
    hour: {
      past: { one: "antaŭ {0} horo", other: "antaŭ {0} horoj" },
      future: { one: "post {0} horo", other: "post {0} horoj" },
      plain: { one: "{0} horo", other: "{0} horoj" },
      named: { "0": "nuna horo" },
    },
    day: {
      past: { one: "antaŭ {0} tago", other: "antaŭ {0} tagoj" },
      future: { one: "post {0} tago", other: "post {0} tagoj" },
      plain: { one: "{0} tago", other: "{0} tagoj" },
      named: { "0": "hodiaŭ", "1": "morgaŭ", "-1": "hieraŭ" },
    },
    week: {
      past: { one: "antaŭ {0} semajno", other: "antaŭ {0} semajnoj" },
      future: { one: "post {0} semajno", other: "post {0} semajnoj" },
      plain: { one: "{0} semajno", other: "{0} semajnoj" },
      named: { "0": "nuna semajno", "1": "venonta semajno", "-1": "pasinta semajno" },
    },
    month: {
      past: { one: "antaŭ {0} monato", other: "antaŭ {0} monatoj" },
      future: { one: "post {0} monato", other: "post {0} monatoj" },
      plain: { one: "{0} monato", other: "{0} monatoj" },
      named: { "0": "nuna monato", "1": "venonta monato", "-1": "pasinta monato" },
    },
    year: {
      past: { one: "antaŭ {0} jaro", other: "antaŭ {0} jaroj" },
      future: { one: "post {0} jaro", other: "post {0} jaroj" },
      plain: { one: "{0} jaro", other: "{0} jaroj" },
      named: { "0": "nuna jaro", "1": "venonta jaro", "-1": "pasinta jaro" },
    },
  },
};
