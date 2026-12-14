---
"yugajs": patch
---

fix(diff): an exact day diff (`diff(…, "d", { exact: true })`) is finite when a day back falls in a day the zone skips (Pacific/Apia, 2011-12-30), rather than `Infinity`: the day is measured on the other side (1 ms apart is `0`, `-1.1574074074074074e-8` as a float), and an exact float day diff across a wall time the zone skips (2024-03-10T02:00 in New York) divides the leftover by a 24-hour day, not 23 (`-1095.0000000810185`, not `-1095.0000000845412`).
