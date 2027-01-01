---
"yugajs": minor
---

**Breaking:** `defineAddon` takes one object instead of a function and a list of addons. There is no alias for the old form, so every addon made with `defineAddon` has to change.

```ts
// Before
export const shifts = defineAddon<undefined, "shifts" | "diff">(
  (config, Class, yuga) => {
    // …
  },
  [diff]
);

// After
export const shifts = defineAddon<undefined, "shifts" | "diff">({
  id: "shifts",
  requires: [diff],
  install({ config, Class, yuga }) {
    // …
  },
  when: {
    interval({ yuga }) {
      // runs when `interval` is in the factory too
    },
  },
});
```

- `id` is required: other addons ask for it in their `when`. Two addons of one factory with the same id give a warning during development.
- `requires` was the second argument, and `addon.dependencies` is now `addon.requires`. It is optional, as is `when`.
- An addon is an object: to install it by hand, call `addon.install({ config, Class, yuga })`.
- A part of `when` runs once for each factory that has both addons, in any order, with the types of a factory with both.
