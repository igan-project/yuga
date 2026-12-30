// NOTE: An app's file with a real `AbortSignal` (`DOM`'s or `@types/node`'s), see `package.test.ts`.
import { yuga as base } from "yugajs";
import { observable, recurrence } from "yugajs/addons";

const yuga = base.with(observable, recurrence);
const { signal } = new AbortController();

export const clock = yuga.every("minute", { signal });
export const rule = yuga.recurrence("FREQ=DAILY", "2024-05-15").or(null)?.observe({ signal });
