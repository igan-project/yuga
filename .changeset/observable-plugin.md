---
"yugajs": minor
---

Add the `observable` addon (`yugajs/addons/observable`): `yuga.every(unit, { zone, immediate, signal })` is a source that emits the time at each wall-clock boundary (second to year, DST-aware, no drift), and with the recurrence addon installed `rule.observe()` emits each future occurrence and completes when there are none. Sources work with `subscribe` (a function or an observer, disposable), `for await`, `once()`, `AbortSignal`, RxJS (`Symbol.observable`) and React and Svelte stores (`current`).

The same addon adds `day.subscribe((next, previous) => …, { deep })`: it calls its subscribers with every new instance a method makes from the instance (`add`, `startOf`, `tz`…), returns a function that unsubscribes (disposable with `using`), and accepts an observer object, so `from(day)` works with RxJS. Instances nobody subscribed to pay nothing.
