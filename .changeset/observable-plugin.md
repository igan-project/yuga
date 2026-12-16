---
"yugajs": minor
---

Add the `observable` plugin (`yugajs/plugin/observable`): `yuga.every(unit, { zone, immediate, signal })` is a source that emits the time at each wall-clock boundary (second to year, DST-aware, no drift), and with the recurrence plugin installed `rule.observe()` emits each future occurrence and completes when there are none. Sources work with `subscribe` (a function or an observer, disposable), `for await`, `once()`, `AbortSignal`, RxJS (`Symbol.observable`) and React and Svelte stores (`current`).
