import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export type Mutable<Ids extends string = never> = {
      -readonly [K in keyof yuga.Yuga<Ids>]: yuga.Yuga<Ids>[K];
    };
  }
}
