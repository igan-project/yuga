import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: {
      y: { one: "всяка {unit}", other: "на всеки {unit}" },
      M: { one: "всеки {unit}", other: "на всеки {unit}" },
      w: { one: "всяка {unit}", other: "на всеки {unit}" },
      d: { one: "всеки {unit}", other: "на всеки {unit}" },
      h: { one: "всеки {unit}", other: "на всеки {unit}" },
      m: { one: "всяка {unit}", other: "на всеки {unit}" },
      s: { one: "всяка {unit}", other: "на всеки {unit}" },
    },
    weekday: "в работни дни",
    on: "в {days}",
    in: "през {months}",
    monthDay: "на {days} ден от месеца",
    yearDay: "на {days} ден от годината",
    weekNumber: "в седмица {weeks}",
    position: "{positions} от тях",
    skipBackward: "или на предходния съществуващ ден, ако няма такъв",
    skipForward: "или на следващия съществуващ ден, ако няма такъв",
    at: "в {times}",
    atMinute: "в минута {minutes}",
    atSecond: "в секунда {seconds}",
    from: "от {date}",
    until: "до {date}",
    count: { one: "общо {n} път", other: "общо {n} пъти" },
    nth: "{ordinal} {day}",
    last: { 0: "последна", 3: "последна", 6: "последна", other: "последен" },
    toLast: {
      2: { 0: "предпоследна", 3: "предпоследна", 6: "предпоследна", other: "предпоследен" },
      other: "{ordinal} от края",
    },
    weekStart: "седмицата започва в {day}",
    extraDates: { one: "с {n} допълнителна дата", other: "с {n} допълнителни дати" },
    exceptDates: { one: "без {n} дата", other: "без {n} дати" },
    and: "",
    ordinal: { 0: "{n}-та", 3: "{n}-та", 6: "{n}-та", other: "{n}-ти" },
    order:
      "{every} {on} {in} {monthDay} {yearDay} {weekNumber} {position} {skip} {at} {from} {until} {count} {weekStart} {extra} {except}",
  },
};
