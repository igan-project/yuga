---
"yugajs": minor
---

New `yugajs/extension/fiscal` for fiscal years and quarters that don't start in January: `yuga.extend(fiscal, { startMonth: 9 })` (0 is January, 9 is October for the US federal government, 3 is April, 6 is July) and `fiscalYear()` and `fiscalQuarter()` getters and setters, `startOf` and `endOf` of `"fiscalYear"` and `"fiscalQuarter"`, the same units in `add`, `subtract` and `diff`, and the `FY` and `FQ` format tokens (`"[FY]FY FQ"` is `FY2025 1`). The fiscal year is named after the calendar year it ends in by default (October 2024 is FY2025), `yearNamedBy: "start"` names it after the one it starts in, and a locale can carry its own `fiscalStartMonth`. `fquarter(startMonth?)` returns the `{ quarter, year, nextYear }` of moment-fquarter for code moving from it, checked against it for every start month.
