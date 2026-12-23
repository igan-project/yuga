import { type yuga } from "yugajs";

export default <yuga.RecurrencePack>{
  recurrence: {
    every: "a cada {unit}",
    weekday: "todos os dias úteis",
    on: "{days}",
    in: "em {months}",
    monthDay: "no dia {days} do mês",
    yearDay: "no dia {days} do ano",
    weekNumber: "na semana {weeks}",
    position: "no elemento {positions}",
    skipBackward: "ou a data válida anterior se ela não existir",
    skipForward: "ou a data válida seguinte se ela não existir",
    at: { 1: "à {times}", other: "às {times}" },
    atMinute: "no minuto {minutes}",
    atSecond: "no segundo {seconds}",
    from: "a partir de {date}",
    until: "até {date}",
    count: { one: "por {n} vez", other: "por {n} vezes" },
    nth: "{ordinal} {day}",
    last: { 0: "no último", 6: "no último", D: "último", other: "na última" },
    toLast: {
      2: { 0: "no penúltimo", 6: "no penúltimo", D: "penúltimo", other: "na penúltima" },
      other: "{n}º a partir do fim",
    },
    weekStart: "a semana começa em {day}",
    extraDates: { one: "com {n} data adicional", other: "com {n} datas adicionais" },
    exceptDates: { one: "exceto {n} data", other: "exceto {n} datas" },
    and: "",
    ordinal: { 0: "no {n}º", 6: "no {n}º", D: "{n}", other: "na {n}ª" },
  },
};
