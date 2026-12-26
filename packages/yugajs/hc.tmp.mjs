
      import { yuga } from "yugajs";

      const kind = (instance) => {
        // NOTE: `year()` fills the lazy cache.
        instance.year();

        if (%HasSmiElements(instance.$c)) return "smi";

        return %HasDoubleElements(instance.$c) ? "double" : "tagged";
      };
      const valid = () => [yuga("2024-05-15T10:20:30"), yuga.tz("2024-05-15 10:20", "Asia/Tokyo"), yuga.utc("2024-05-15T10:20:30")];
      const existing = valid();
      const invalid = [yuga(null), yuga("garbage"), yuga.tz("garbage", "Asia/Tokyo"), yuga.utc("garbage")];

      // NOTE: Valid ones before and after invalid ones, through the same getters, a few times (V8
      // records what a function reads after its first few calls).
      for (let round = 0; round < 20; round++) {
        for (const instance of [...existing, ...invalid, ...existing]) {
          instance.date(); instance.hour(); instance.quarter(); instance.utcOffset();
        }
      }

      console.log(JSON.stringify({ existing: existing.map(kind), fresh: valid().map(kind), invalid: invalid.map(kind) }));
    