import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "bn",
  monthsShort: [
    "জানু",
    "ফেব",
    "মার্চ",
    "এপ্রিল",
    "মে",
    "জুন",
    "জুলাই",
    "আগস্ট",
    "সেপ্ট",
    "অক্টো",
    "নভেম্বর",
    "ডিসে",
  ],
  $monthsShort: ["জানু", "ফেব", "মার্চ", "এপ্রি", "মে", "জুন", "জুল", "আগ", "সেপ", "অক্টো", "নভে", "ডিসে"],
  relativeWords: {
    second: {
      past: { one: "{0} সেকেন্ড আগে", other: "{0} সেকেন্ড পূর্বে" },
      future: "{0} সেকেন্ডে",
      plain: "{0} সেকেন্ড",
    },
    minute: { past: "{0} মিনিট আগে", future: "{0} মিনিটে", plain: "{0} মিনিট" },
    hour: { past: "{0} ঘণ্টা আগে", future: "{0} ঘণ্টায়", plain: "{0} ঘণ্টা" },
    day: { past: "{0} দিন আগে", future: "{0} দিনের মধ্যে", plain: "{0} দিন" },
    week: { past: "{0} সপ্তাহ আগে", future: "{0} সপ্তাহে", plain: "{0} সপ্তাহ" },
    month: { past: "{0} মাস আগে", future: "{0} মাসে", plain: "{0} মাস" },
    year: { past: "{0} বছর পূর্বে", future: "{0} বছরে", plain: "{0} বছর" },
  },
};
