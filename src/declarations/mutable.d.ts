import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export type Mutable = { -readonly [K in keyof yuga.Yuga]: yuga.Yuga[K] };
  }
}
