import { type yuga } from "yugajs";
import write from "../../shared/date-writer.js";

export default <yuga.DatePack>{
  kind: "date",
  tag: "fil",
  write,
  range: {
    ".Ff": "|||X, 6 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Lf": "|||6 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Mf": "|||5 D, 1, H:N:S P V – H:N:S P V|~|~|~",
    ".Sf": "|||3/D/2, H:N:S P V – H:N:S P V|~|~|~",
    Bj1: "||3/D/1, H P – 3/D/1, H P|H P – H P|H – H P",
    M3: "5 – 5|~",
    M4: "6 – 6|~",
    m2: "||||||O",
    "P.sH": ">",
    PBj1: "ng umaga>ng umaga|madaling-araw>madaling-araw|tanghaling-tapat>tanghaling-tapat|ng hapon>ng hapon|ng gabi>ng gabi|nang umaga>ng umaga|tanghali>ng hapon",
    t: "173373733330737371313773737373717121237377777777777777777777777377737777776767777777777777777777777777737373737777676777773377733773333773777333377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777333773777333377377737377777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777377733337737773737777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777f7f7f7fffffffff7f7f7f7fffffffff1f3f1f3fffffffff1f7f1f7fffffffff0f0f0f0fffffffff0f0f0f0fffffffff",
  },
};
