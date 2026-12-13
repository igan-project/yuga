<a href="https://yuga.igan.dev"><img src="https://yuga.igan.dev/og.png" alt="yuga: dates and times on Temporal, with the Day.js API" width="100%"></a>

<p align="center">
  <a href="https://yuga.igan.dev"><b>DOCS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://vitest.igan.dev/yuga/"><b>METRICS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://www.npmjs.com/package/yugajs"><b>NPM</b></a>
</p>

yuga is the [Day.js](https://day.js.org) API on the native [`Temporal`](https://tc39.es/proposal-temporal/) API, with time zones and every `Intl` locale built in. Immutable, ESM only.

```sh
pnpm add yugajs
```

```ts
import { yuga } from "yugajs";

yuga("2024-01-31").add(1, "month").format("dddd, MMMM D"); // "Thursday, February 29"
yuga().tz("Asia/Tokyo").locale("fr").format("dddd D MMMM, HH:mm");
```

**Why not just use Temporal?** Temporal has no format tokens, throws on loose strings, and its only start of a unit is `startOfDay()`. yuga adds those, makes calendars and durations easier to work with, and keeps the Day.js API, so moving from Day.js takes far less work than a rewrite. [More on when each fits](https://yuga.igan.dev/about/why-not-temporal/).

[Start here](https://yuga.igan.dev/start/install/), or [move from Day.js](https://yuga.igan.dev/migrate/from-dayjs/). Every push's tests, benchmarks and bundle size are on [vitest.igan.dev/yuga](https://vitest.igan.dev/yuga/).

<br>

<a href="https://igan.dev"><img src="https://raw.githubusercontent.com/igan-project/atmospherics/main/brand/logo/igan-banner.svg" alt="igan" height="40"></a>

yuga is an [igan](https://igan.dev) library, MIT licensed.
