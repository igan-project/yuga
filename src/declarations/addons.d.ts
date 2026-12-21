import "yugajs";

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

    /**
     * A plugin is used to create separate structures to the yuga.
     *
     * It is given its config, the factory to add to and the class of the instances
     * (`yugaClass.create` for new ones), the arguments of an extension with the targets the other
     * way around. `Plugin<undefined>` takes no config.
     */
    export type Plugin<TConfig> = (
      pluginConfig: TConfig,
      yugaFactory: yuga.Factory,
      yugaClass: yuga.YugaClass
    ) => void;
  }
}
