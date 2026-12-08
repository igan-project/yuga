import { type yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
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

export const definePlugin = <TConfig>(plugin: yugaType.Plugin<TConfig>): yugaType.Plugin<TConfig> =>
  plugin;
