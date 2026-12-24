import { type yuga } from "yugajs";

export default <yuga.RangePack>{
  range: {
    ".L": "1년 5 D일~1년 5 D일|1년 5 D일~5 D일|1년 3월 D일~D일",
    ".S": "2. 3. D. ~ 2. 3. D.|~|~|2. 3. D.|~",
    ".Sm": "2. 3. D. P H:N:S ~ 2. 3. D. P H:N:S|~|~|2. 3. D. P H:N:S ~ P H:N:S|~",
    ".Ss": "2. 3. D. P H:N ~ 2. 3. D. P H:N|~|~|2. 3. D. P H:N ~ P H:N|2. 3. D. P H:N~H:N",
    E4M4d1: "1년 5 D일 (X)~1년 5 D일 (X)|5 D일 (X)~5 D일 (X)|5 D일 (X)~D일 (X)",
    M3d1: "1년 5 D일~1년 5 D일|5 D일~5 D일",
    y1M4: "1년 5~1년 5|1년 5~5",
    y1M4d1: "1년 5 D일~1년 5 D일|1년 5 D일~5 D일|1년 3월 D일~D일",
    "P.sH": ">",
    PBj1: "밤>밤|아침>아침|정오>정오|저녁>저녁|새벽>아침",
    t: "00,M1@c:1,M1d@c:7,M3@c:3,M3d@c:3,M4@c:3,M4d@c:3,Sf@c:7,Sl@c:7,Sm@c:7,Ss@c:7,yM1@c:3,yM1d@c:7,yM3@c:3,yM3d@c:7,yM4@c:3,yM4d@c:7",
  },
};
