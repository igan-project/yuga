// NOTE: An app's file, `package.test.ts` compiles it against the built types with an older `lib`.
import { yuga as base } from "yugajs";
import { format, observable } from "yugajs/addons";

const yuga = base.with(format, observable);

export const text: string = yuga("2024-05-15").format("YYYY");
export const stop = yuga.every("minute").subscribe(() => undefined);
