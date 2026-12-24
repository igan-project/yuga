import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "fr-CA",
  formats: {
    LT: "HH[ h ]mm",
    LTS: "HH[ h ]mm[ min ]ss[ s]",
    L: "YYYY-MM-DD",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY à HH[ h ]mm",
    LLLL: "dddd D MMMM YYYY à HH[ h ]mm",
  },
  relativeWords: {
    minute: {
      past: { one: "il y a {0} minute", other: "il y a {0} minutes" },
      future: { one: "dans {0} minute", other: "dans {0} minutes" },
      plain: { one: "{0} minute", other: "{0} minutes" },
    },
    hour: {
      past: { one: "il y a {0} heure", other: "il y a {0} heures" },
      future: { one: "dans {0} heure", other: "dans {0} heures" },
      plain: { one: "{0} heure", other: "{0} heures" },
    },
    day: {
      past: { one: "il y a {0} jour", other: "il y a {0} jours" },
      future: { one: "dans {0} jour", other: "dans {0} jours" },
      plain: { one: "{0} jour", other: "{0} jours" },
    },
    week: {
      past: { one: "il y a {0} semaine", other: "il y a {0} semaines" },
      future: { one: "dans {0} semaine", other: "dans {0} semaines" },
      plain: { one: "{0} semaine", other: "{0} semaines" },
    },
    month: { past: "il y a {0} mois", future: "dans {0} mois", plain: "{0} mois" },
    year: {
      past: { one: "il y a {0} an", other: "il y a {0} ans" },
      future: { one: "dans {0} an", other: "dans {0} ans" },
      plain: { one: "{0} an", other: "{0} ans" },
    },
  },
};
