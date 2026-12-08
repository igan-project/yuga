import { type yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * An extension is used to extend the existing yuga structure.
     *
     * It is given its config, the class to patch (`yugaClass.prototype`, and `yugaClass.create` for
     * new instances) and the factory (`yugaFactory.$` for core's hooks), so it needs no import of
     * `yugajs` but its types. `Extension<undefined>` takes no config.
     */
    export type Extension<TConfig> = (
      extensionConfig: TConfig,
      yugaClass: yuga.YugaClass,
      yugaFactory: yuga.Factory
    ) => void;
  }
}

export const defineExtension = <TConfig>(
  extension: yugaType.Extension<TConfig>
): yugaType.Extension<TConfig> => extension;
