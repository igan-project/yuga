import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      y: { one: "секоја {unit}", other: "на секои {unit}" },
      M: { one: "секој {unit}", other: "на секои {unit}" },
      w: { one: "секоја {unit}", other: "на секои {unit}" },
      d: { one: "секој {unit}", other: "на секои {unit}" },
      h: { one: "секој {unit}", other: "на секои {unit}" },
      m: { one: "секоја {unit}", other: "на секои {unit}" },
      s: { one: "секоја {unit}", other: "на секои {unit}" },
    },
    weekday: "во работни денови",
    on: "во {days}",
    in: "во {months}",
    monthDay: "на {days} ден од месецот",
    yearDay: "на {days} ден од годината",
    weekNumber: "во седмица {weeks}",
    position: "{positions} од нив",
    skipBackward: "или на претходниот постоечки ден, ако не постои",
    skipForward: "или на следниот постоечки ден, ако не постои",
    at: "во {times}",
    atMinute: "во минута {minutes}",
    atSecond: "во секунда {seconds}",
    from: "почнувајќи од {date}",
    until: "до {date}",
    count: { one: "вкупно {n} пат", other: "вкупно {n} пати" },
    nth: "{ordinal} {day}",
    last: { 0: "последна", 3: "последна", 6: "последна", other: "последен" },
    toLast: {
      2: { 0: "претпоследна", 3: "претпоследна", 6: "претпоследна", other: "претпоследен" },
      other: "{ordinal} од крајот",
    },
    weekStart: "седмицата почнува во {day}",
    extraDates: { one: "со {n} дополнителен датум", other: "со {n} дополнителни датуми" },
    exceptDates: { one: "без {n} датум", other: "без {n} датуми" },
    and: "",
    ordinal: { 0: "{n}-та", 3: "{n}-та", 6: "{n}-та", other: "{n}-ти" },
    order:
      "{every} {on} {in} {monthDay} {yearDay} {weekNumber} {position} {skip} {at} {from} {until} {count} {weekStart} {extra} {except}",
  },
};
