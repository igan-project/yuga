import { type yuga as yugaType } from "yugajs";

/**
 * Makes an extension, one that adds to the instance class (`yuga.extend`): new methods on `yuga()`
 * values. It returns the extension as it is, the call types its arguments.
 */
export const defineExtension = <TConfig>(
  extension: yugaType.Extension<TConfig>
): yugaType.Extension<TConfig> => extension;

/**
 * Makes a plugin, one that adds to the factory (`yuga.plug`): functions on `yuga` itself, or new
 * types. It returns the plugin as it is, the call types its arguments.
 */
export const definePlugin = <TConfig>(plugin: yugaType.Plugin<TConfig>): yugaType.Plugin<TConfig> =>
  plugin;
