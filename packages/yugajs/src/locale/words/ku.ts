import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ku",
  relativeWords: {
    second: {
      past: { one: "berî {0} saniyeyê", other: "berî {0} saniyeyan" },
      future: { one: "piştî {0} saniyeyê", other: "piştî {0} saniyeyan" },
      plain: { one: "{0} sanîye", other: "{0} saniye" },
      named: { "0": "niha" },
    },
    minute: {
      past: { one: "berî {0} deqîqeyê", other: "berî {0} deqîqeyan" },
      future: { one: "piştî {0} deqîqeyê", other: "piştî {0} deqîqeyan" },
      named: { "0": "ev deqîqe" },
    },
    hour: {
      past: { one: "berî {0} saetê", other: "berî {0} saetan" },
      future: { one: "piştî {0} saetê", other: "piştî {0} saetan" },
      named: { "0": "ev saet" },
    },
    day: {
      past: { one: "berî {0} rojê", other: "berî {0} rojan" },
      future: { one: "piştî {0} rojê", other: "piştî {0} rojan" },
    },
    week: {
      past: { one: "berî {0} hefteyê", other: "berî {0} hefteyan" },
      future: { one: "piştî {0} hefteyê", other: "piştî {0} hefteyan" },
      named: { "0": "ev hefte", "1": "hefteya were", "-1": "hefteya borî" },
    },
    month: {
      past: { one: "berî {0} mehê", other: "berî {0} mehan" },
      future: { one: "piştî {0} mehê", other: "piştî {0} mehan" },
      named: { "0": "ev meh", "1": "meha were", "-1": "meha borî" },
    },
    year: {
      future: { one: "di {0} salê de", other: "di {0} salan de" },
      named: { "0": "îsal", "1": "sala were", "-1": "sala borî" },
    },
  },
};
