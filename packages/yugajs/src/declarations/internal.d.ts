import "yugajs";

// NOTE: Opt-in, `import type {} from "yugajs/declarations/internal"`: the members hidden from instances (see
// `yuga.Internals`) are typed again, as in apps that read them before they were hidden. Types only,
// nothing is imported at runtime.
declare module "yugajs" {
  export namespace yuga {
    export interface YugaMembers<Ids extends string = never> extends Internals {}
  }
}
