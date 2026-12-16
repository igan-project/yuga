---
"yugajs": minor
---

Add the `subscribable` extension (`yugajs/extension/subscribable`): `day.subscribe((next, previous) => …, { deep })` calls its subscribers with every new instance a method makes from the instance (`add`, `startOf`, `tz`…), returns a function that unsubscribes (disposable with `using`), and accepts an observer object, so `from(day)` works with RxJS. Instances nobody subscribed to pay nothing.
