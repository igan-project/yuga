---
"yugajs": patch
---

The hours, minutes and seconds next to a transition that doesn't move the clock by a whole unit (Lord Howe's 30 minutes, the offsets in seconds before standard time) are consistent: `startOf` and `endOf` contain the instance, the end of a unit is just before the start of the next one, and the start and end of a unit's own bounds are the same bounds.

- A unit whose start is skipped starts at the transition, the same as a day whose midnight is skipped. It started at the skipped start moved forward by the whole gap, sometimes after the instance: Africa/Abidjan went from 00:00:00 to 00:16:08 on 1912-01-01, and `startOf("minute")` of 00:16:30 was 00:32:08, now 00:16:08.
- A unit ends at a transition where the wall clock's unit changes: America/Creston's hour of 00:00 on 1944-04-01 ends at its jump from 00:01 to 01:01, not at 02:00, and the minute before Africa/Algiers went back from 00:00:00 to 23:57:09 in 1891 ends there.
