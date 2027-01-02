// NOTE: `intervals()` of a recurrence rule, and an interval as the range of its `between()`, are code
// of the `interval` addon that only runs when a factory has the `recurrence` addon too. As
// `plain-interval.ts`: `interval`'s module sets the variable and never reads it, only `recurrence`'s
// reads it, so a bundler drops the code from an app without `recurrence`.
export type RuleIntervals = (rule: object, factory: object) => void;

let wire: RuleIntervals | undefined;

export const setRuleIntervals = (of: RuleIntervals): void => {
  wire = of;
};

export const getRuleIntervals = (): RuleIntervals | undefined => wire;
