import { type yuga } from "yugajs";
import base from "./en-001.js";
import serves from "../serves/en-IN.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "en-IN",
  serves,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "DD/MM/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY[ at ]h:mm A",
    LLLL: "dddd, D MMMM YYYY[ at ]h:mm A",
  },
};
