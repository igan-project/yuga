# yugajs playground

The pull request's build of [yugajs](https://github.com/igan-project/yuga): a modern date and time API on `Temporal` and `Intl`, with a Day.js-compatible core.

```sh
npm install
npm start          # runs index.ts with tsx
npm run typecheck  # tsc
```

Edit `index.ts` to try anything. Node.js 26 has `Temporal` built in (see `.nvmrc`); elsewhere, such as StackBlitz's in-browser Node.js, `index.ts` loads `temporal-polyfill` first.
