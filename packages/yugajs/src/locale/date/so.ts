import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "so",
  write,
  range: {
    x: "KE",
    "0": "May>Maayo|Luuliyo>Luulyo",
    "6": "Bisha Koobaad>Janaayo|Bisha Labaad>Febraayo|Bisha Saddexaad>Maarso|Bisha Afraad>Abriil|Bisha Shanaad>Maayo|Bisha Lixaad>Juun|Bisha Todobaad>Luulyo|Bisha Sideedaad>Agosto|Bisha Sagaalaad>Sebtembar|Bisha Tobnaad>Oktoobar|Bisha Kow iyo Tobnaad>Noofeembar|Bisha Laba iyo Tobnaad>Diseembar",
    ".F": "X, 6 E, 1 – X, 6 E, 1|X, 6 E – X, 6 E, 1|~|X, 6 D, 1|~|~|~",
    ".Ff":
      "X, 6 D, 1 ee H:N:S P Z – X, 6 D, 1 ee H:N:S P Z|~|~|X, 6 D, 1 H:N:S P V – H:N:S P V|~|~|~",
    ".Fl":
      "X, 6 D, 1 ee H:N:S P Z – X, 6 D, 1 ee H:N:S P Z|~|~|X, 6 D, 1 H:N:S P Z – H:N:S P Z|~|~|~",
    ".Fm": "X, 6 D, 1 ee H:N:S P – X, 6 D, 1 ee H:N:S P|~|~|X, 6 D, 1 H:N:S P – H:N:S P|~|~|~",
    ".Fs":
      "X, 6 D, 1 ee H:N P – X, 6 D, 1 ee H:N P|~|~|X, 6 D, 1 H:N P – H:N P|X, 6 D, 1 H:N–H:N P|~|X, 6 D, 1 ee H:N P",
    ".L": "E 6 1 – E 6 1|E 6 – E 6 1|E–E 6 1|6 D, 1|~|~|~",
    ".Lf": "6 D, 1 ee H:N:S P Z – 6 D, 1 ee H:N:S P Z|~|~|6 D, 1 H:N:S P V – H:N:S P V|~|~|~",
    ".Ll": "6 D, 1 ee H:N:S P Z – 6 D, 1 ee H:N:S P Z|~|~|6 D, 1 H:N:S P Z – H:N:S P Z|~|~|~",
    ".Lm": "6 D, 1 ee H:N:S P – 6 D, 1 ee H:N:S P|~|~|6 D, 1 H:N:S P – H:N:S P|~|~|~",
    ".Ls":
      "6 D, 1 ee H:N P – 6 D, 1 ee H:N P|~|~|6 D, 1 H:N P – H:N P|6 D, 1 H:N–H:N P|~|6 D, 1 ee H:N P",
    ".Mf": "|||5 D, 1 H:N:S P V – H:N:S P V|~|~|~",
    ".Sf": "|||3/D/2 H:N:S P V – H:N:S P V|~|~|~",
    E4M4d1: "X, 6 E, 1 – X, 6 E, 1|X, E 6 – X, E 6|X, 6 D – X, 6 D|X, 6 D|~|~|~",
    M3: "5 – 5|~",
    M4: "0 – 0|~|0|~|~|~|~",
    M4d1: "E 6 1 – E 6 1|E 6 – E 6|E–E 6|6 D|~|~|~",
    m2: "||||||O",
    y1M4: "6 1 – 6 1|6 – 6 1|6 1|~|~|~|~",
    y1M4d1: "E 6 1 – E 6 1|E 6 – E 6 1|E–E 6 1|6 D, 1|~|~|~",
    "P.sH": ">",
    t: "17337373333073737133377373737371737373737777777777777777777777737773777777777777777777777777777777777773737373777777777777337773777373777377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777737773737773777373777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777771717173777777777171717777777777707070707777777770707070777777777",
  },
  date: {
    ".F": "X, 6 D, 1",
    ".Ff": "X, 6 D, 1 ee H:N:S P Z",
    ".Fl": "X, 6 D, 1 ee H:N:S P Z",
    ".Fm": "X, 6 D, 1 ee H:N:S P",
    ".Fs": "X, 6 D, 1 ee H:N P",
    ".L": "6 D, 1",
    ".Lf": "6 D, 1 ee H:N:S P Z",
    ".Ll": "6 D, 1 ee H:N:S P Z",
    ".Lm": "6 D, 1 ee H:N:S P",
    ".Ls": "6 D, 1 ee H:N P",
    "6": "Bisha Afraad>Abriil|Bisha Koobaad>Janaayo|Bisha Kow iyo Tobnaad>Noofeembar|Bisha Laba iyo Tobnaad>Diseembar|Bisha Labaad>Febraayo|Bisha Lixaad>Juun|Bisha Saddexaad>Maarso|Bisha Sagaalaad>Sebtembar|Bisha Shanaad>Maayo|Bisha Sideedaad>Agosto|Bisha Tobnaad>Oktoobar|Bisha Todobaad>Luulyo",
    E4M4d1: "X, 6 D",
    E4y1M4d1: "X, 6 D, 1",
    M4d1: "6 D",
    y1M4: "6 1",
    y1M4d1: "6 D, 1",
  },
};
