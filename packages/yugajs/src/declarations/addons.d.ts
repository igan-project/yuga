import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The ids `Ids` and the ids of the addons they depend on (the `Requires` kind of their
     * `AddonKinds` entry), so an addon's ids only have to name the addons it lists as
     * `dependencies`, not what those install in turn.
     */
    export type AddonIds<Ids extends string> =
      | Ids
      | {
          [I in Ids]: I extends keyof AddonKinds<Ids>
            ? AddonKinds<Ids>[I] extends Record<"Requires", infer Required extends string>
              ? Required
              : never
            : never;
        }[Ids];
    /**
     * An addon adds to a factory: methods on `yuga()` values (the class), functions on `yuga`
     * itself (the factory), hooks (`yuga.$`) or new types. Installed with `yuga.with`, made with
     * `defineAddon`.
     *
     * It is given its config, the class of the factory's instances (`yugaClass.prototype`, and
     * `yugaClass.create` for new ones) and the factory (`yugaFactory.$` for core's hooks), so it
     * needs no import of `yugajs` but its types. `Addon<undefined>` takes no config. It runs once
     * for each factory that has it, on that factory's own class and hooks.
     */
    export interface Context<TConfig, Ids extends string = never> {
      config: TConfig;
      Class: yuga.YugaClass<Ids>;
      yuga: yuga.Factory<Ids>;
    }

    export type Addon<TConfig, Ids extends string = never> = {
      readonly id?: string;
      readonly install: (context: Context<TConfig>) => void;
      readonly when?: { readonly [id: string]: ((context: never) => void) | undefined };
      /**
       * The brand of an addon, so a function that isn't one (the callback of `augment`) can't be
       * passed as one, and an addon can't be passed as it. It exists in types only.
       */
      readonly $addon: true;
      /**
       * The ids of the addons this one adds to the type of a factory (its own, and the ones it
       * installs), see `AddonKinds`. It exists in types only.
       */
      readonly $ids?: readonly AddonIds<Ids>[];
      /**
       * The addons this one needs, `with` installs the ones the factory lacks first, with their
       * default config.
       */
      readonly requires?: readonly Addon<never, string>[];
    };
  }
}
