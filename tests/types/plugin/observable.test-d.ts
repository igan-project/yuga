import { test } from "vitest";
import { yuga } from "yugajs";
import { observable } from "yugajs/plugin/observable";

yuga.plug(observable);

test("importing observable alone doesn't type the recurrence plugin", () => {
  // @ts-expect-error `recurrence` is the recurrence plugin's, observable doesn't import it.
  yuga.recurrence("FREQ=DAILY");
});
