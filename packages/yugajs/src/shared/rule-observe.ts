// NOTE: `observe()` of a recurrence rule is code of the `observable` addon that only runs when a
// factory has the `recurrence` addon too. As `plain-interval.ts`: `observable`'s module sets the
// variable and never reads it, only `recurrence`'s reads it, so a bundler drops the code from an app
// without `recurrence`.
let observe: Function | undefined;

export const setRuleObserve = (of: Function): void => {
  observe = of;
};

export const getRuleObserve = (): Function | undefined => observe;
