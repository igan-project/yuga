// NOTE: An app's file that imports a pack and no addon, see `package.test.ts`.
import zones from "yugajs/zones/windows";

export const windows: string | undefined = zones["UTC"];
