// 레벨 데이터. 좌표계 1280x720, 바닥 윗면 y=640.
// solids/crumble/phantom: [x, y, w, h]
//   solid=발판, crumble=밟으면 무너짐(겉모습은 solid와 동일), phantom=가짜 바닥(충돌 없음)
// spikes : {x,y,w,h,dir} 고정 가시 (dir:'up'/'down')
// rise   : 바닥에서 솟는 가시. trigger 영역에 닿으면 솟음.
// fall   : 천장에서 떨어지는 단두대. trigger 선을 넘으면 떨어짐.
// pulse  : 주기적으로 솟았다 들어가는 가시 {x,w,h,period,upRatio,phase}
// mover  : 왕복 회전 톱날 {x,y,w,h,axis,min,max,speed}
// orbits : 한 점을 도는 회전 톱날 {cx,cy,radius,w,h,speed,phase}
// lasers : 경고 후 발사되는 레이저 {x,y,w,h,period,warn,on,phase}  (세로 빔이면 w작고 h큼)
// mplats : 타고 이동하는 발판 {x,y,w,h,axis,min,max,speed}
// fakeDoors: 진짜 문과 똑같이 생긴 가짜 문(닿으면 죽음)
// door.flee: {dist,speed,to} 다가갈수록 to 까지 도망감
const LEVELS = [
  // 1 — 신뢰 구축
  { name: "워밍업", spawn: { x: 120, y: 602 }, door: { x: 1140, y: 548 }, solids: [[0, 640, 1280, 80]] },

  // 2 — 무너지는 발판 + 솟는 가시 맛보기
  {
    name: "첫 함정", spawn: { x: 110, y: 602 }, door: { x: 1160, y: 548 },
    solids: [[0, 640, 540, 80], [700, 640, 580, 80]],
    crumble: [[540, 640, 160, 80]],
    spikes: [{ x: 540, y: 690, w: 160, h: 30, dir: "up" }],
    rise: [{ x: 900, w: 84, h: 84, trigger: { type: "zone", x: 918, y: 600, w: 52, h: 54 } }],
  },

  // 3 — 솟구치는 가시 4연속
  {
    name: "솟구치는 가시", spawn: { x: 100, y: 602 }, door: { x: 1170, y: 548 },
    solids: [[0, 640, 1280, 80]],
    rise: [
      { x: 340, w: 84, h: 86, trigger: { type: "zone", x: 358, y: 600, w: 52, h: 54 } },
      { x: 580, w: 84, h: 86, trigger: { type: "zone", x: 598, y: 600, w: 52, h: 54 } },
      { x: 820, w: 84, h: 86, trigger: { type: "zone", x: 838, y: 600, w: 52, h: 54 } },
      { x: 1040, w: 84, h: 86, trigger: { type: "zone", x: 1058, y: 600, w: 52, h: 54 } },
    ],
  },

  // 4 — 단두대 5연속. 멈추면 끝.
  {
    name: "단두대", spawn: { x: 80, y: 602 }, door: { x: 1190, y: 548 },
    solids: [[0, 640, 1280, 80]],
    fall: [
      { x: 280, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 248, dir: "right" } },
      { x: 480, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 448, dir: "right" } },
      { x: 680, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 648, dir: "right" } },
      { x: 880, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 848, dir: "right" } },
      { x: 1060, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 1028, dir: "right" } },
    ],
  },

  // 5 — 무너지는 디딤돌. 리듬을 타라.
  {
    name: "무너지는 다리", spawn: { x: 90, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 340, 80], [1000, 640, 280, 80]],
    crumble: [[420, 640, 120, 80], [620, 640, 120, 80], [820, 640, 120, 80]],
    spikes: [{ x: 340, y: 694, w: 660, h: 26, dir: "up" }],
  },

  // 6 — 움직이는 발판 입문
  {
    name: "승강기", spawn: { x: 120, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 300, 80], [980, 640, 300, 80]],
    mplats: [{ x: 330, y: 600, w: 130, h: 22, axis: "x", min: 330, max: 850, speed: 135 }],
    spikes: [{ x: 300, y: 694, w: 680, h: 26, dir: "up" }],
  },

  // 7 — 주기 가시밭. 들어갈 때 건너라.
  {
    name: "박자를 맞춰", spawn: { x: 100, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 1280, 80]],
    pulse: [
      { x: 330, w: 170, h: 86, period: 1.3, upRatio: 0.52, phase: 0.0 },
      { x: 590, w: 170, h: 86, period: 1.3, upRatio: 0.52, phase: 0.45 },
      { x: 850, w: 170, h: 86, period: 1.3, upRatio: 0.52, phase: 0.9 },
    ],
  },

  // 8 — 좌우로 쓰는 톱날
  {
    name: "톱날 회랑", spawn: { x: 90, y: 602 }, door: { x: 1160, y: 548 },
    solids: [[0, 640, 1280, 80]],
    mover: [
      { x: 380, y: 558, w: 82, h: 82, axis: "x", min: 300, max: 620, speed: 290 },
      { x: 820, y: 558, w: 82, h: 82, axis: "x", min: 680, max: 1010, speed: 310 },
    ],
  },

  // 9 — 레이저 관문. 꺼질 때 통과.
  {
    name: "레이저 관문", spawn: { x: 90, y: 602 }, door: { x: 1170, y: 548 },
    solids: [[0, 640, 1280, 80]],
    lasers: [
      { x: 380, y: 280, w: 16, h: 360, period: 1.8, warn: 0.4, on: 0.6, phase: 0.0 },
      { x: 680, y: 280, w: 16, h: 360, period: 1.8, warn: 0.4, on: 0.6, phase: 0.9 },
      { x: 980, y: 280, w: 16, h: 360, period: 1.8, warn: 0.4, on: 0.6, phase: 0.45 },
    ],
  },

  // 10 — 회전 죽음. 톱날이 위에 있을 때 지나가라.
  {
    name: "회전 죽음", spawn: { x: 80, y: 602 }, door: { x: 1170, y: 548 },
    solids: [[0, 640, 1280, 80]],
    orbits: [
      { cx: 380, cy: 540, radius: 92, w: 76, h: 76, speed: 2.2, phase: 0.0 },
      { cx: 700, cy: 540, radius: 92, w: 76, h: 76, speed: 2.4, phase: 1.6 },
      { cx: 1010, cy: 540, radius: 92, w: 76, h: 76, speed: 2.2, phase: 3.0 },
    ],
  },

  // 11 — 도망가는 문 + 가시 + 무너지는 다리
  {
    name: "문이 도망가", spawn: { x: 100, y: 602 },
    door: { x: 700, y: 548, flee: { dist: 300, speed: 300, to: 1180 } },
    solids: [[0, 640, 980, 80], [1120, 640, 160, 80]],
    crumble: [[980, 640, 140, 80]],
    spikes: [{ x: 980, y: 690, w: 140, h: 30, dir: "up" }],
    rise: [
      { x: 470, w: 86, h: 84, trigger: { type: "zone", x: 488, y: 600, w: 52, h: 54 } },
      { x: 760, w: 86, h: 84, trigger: { type: "zone", x: 778, y: 600, w: 52, h: 54 } },
    ],
  },

  // 12 — 가짜 바닥. 진짜 길은 위에.
  {
    name: "가짜 바닥", spawn: { x: 90, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 360, 80], [920, 640, 360, 80], [400, 540, 96, 22], [560, 486, 96, 22], [720, 540, 96, 22]],
    phantom: [[360, 640, 560, 80]],
    spikes: [{ x: 360, y: 694, w: 560, h: 26, dir: "up" }],
    rise: [{ x: 1040, w: 84, h: 84, trigger: { type: "zone", x: 1058, y: 600, w: 52, h: 54 } }],
  },

  // 13 — 공중 정거장. 발판 갈아타며 톱날 피하기.
  {
    name: "공중 정거장", spawn: { x: 90, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 280, 80], [1000, 640, 280, 80], [620, 556, 100, 22]],
    mplats: [
      { x: 320, y: 560, w: 120, h: 22, axis: "x", min: 300, max: 500, speed: 150 },
      { x: 800, y: 560, w: 120, h: 22, axis: "x", min: 780, max: 980, speed: 165 },
    ],
    orbits: [{ cx: 670, cy: 430, radius: 86, w: 70, h: 70, speed: 2.5, phase: 0 }],
    spikes: [{ x: 280, y: 694, w: 720, h: 26, dir: "up" }],
  },

  // 14 — 레이저 미로. 레이저 사이로 가시까지.
  {
    name: "레이저 미로", spawn: { x: 80, y: 602 }, door: { x: 1180, y: 548 },
    solids: [[0, 640, 1280, 80]],
    lasers: [
      { x: 320, y: 260, w: 16, h: 380, period: 1.5, warn: 0.35, on: 0.55, phase: 0.0 },
      { x: 560, y: 260, w: 16, h: 380, period: 1.5, warn: 0.35, on: 0.55, phase: 0.5 },
      { x: 800, y: 260, w: 16, h: 380, period: 1.5, warn: 0.35, on: 0.55, phase: 1.0 },
      { x: 1020, y: 260, w: 16, h: 380, period: 1.5, warn: 0.35, on: 0.55, phase: 0.25 },
    ],
    rise: [
      { x: 440, w: 80, h: 84, trigger: { type: "zone", x: 456, y: 600, w: 50, h: 54 } },
      { x: 910, w: 80, h: 84, trigger: { type: "zone", x: 926, y: 600, w: 50, h: 54 } },
    ],
  },

  // 15 — 외나무다리. 정밀 점프 + 궤도 톱날.
  {
    name: "외나무다리", spawn: { x: 90, y: 602 }, door: { x: 1150, y: 548 },
    solids: [[0, 640, 300, 80], [440, 600, 92, 20], [640, 540, 92, 20], [840, 600, 92, 20], [980, 640, 300, 80]],
    orbits: [{ cx: 640, cy: 430, radius: 82, w: 68, h: 68, speed: 2.6, phase: 0 }],
    spikes: [{ x: 300, y: 694, w: 680, h: 26, dir: "up" }],
    rise: [{ x: 1050, w: 84, h: 84, trigger: { type: "zone", x: 1068, y: 600, w: 50, h: 54 } }],
  },

  // 16 — 톱니와 불꽃. 무너지는 다리 + 주기 가시 + 톱날.
  {
    name: "톱니와 불꽃", spawn: { x: 90, y: 602 }, door: { x: 1160, y: 548 },
    solids: [[0, 640, 360, 80], [560, 640, 280, 80], [1040, 640, 240, 80]],
    crumble: [[360, 640, 200, 80]],
    pulse: [{ x: 600, w: 200, h: 86, period: 1.2, upRatio: 0.5, phase: 0 }],
    mover: [{ x: 900, y: 558, w: 80, h: 80, axis: "x", min: 850, max: 1030, speed: 300 }],
    spikes: [{ x: 360, y: 694, w: 200, h: 26, dir: "up" }, { x: 840, y: 694, w: 200, h: 26, dir: "up" }],
  },

  // 17 — 승천. 발판을 타고 올라 꼭대기 문으로.
  {
    name: "승천", spawn: { x: 90, y: 602 }, door: { x: 1120, y: 158 },
    solids: [
      [0, 640, 380, 80],
      [240, 548, 120, 20],
      [470, 460, 120, 20],
      [700, 380, 120, 20],
      [1010, 250, 250, 22],
    ],
    mplats: [{ x: 850, y: 390, w: 120, h: 22, axis: "y", min: 250, max: 390, speed: 105 }],
    orbits: [{ cx: 585, cy: 462, radius: 80, w: 66, h: 66, speed: 2.4, phase: 1 }],
    spikes: [{ x: 380, y: 694, w: 900, h: 26, dir: "up" }],
  },

  // 18 — 지옥의 복도. 단두대→톱날→레이저→가시.
  {
    name: "지옥의 복도", spawn: { x: 70, y: 602 }, door: { x: 1190, y: 548 },
    solids: [[0, 640, 1280, 80]],
    fall: [
      { x: 240, y: 0, w: 80, h: 120, trigger: { type: "cross", x: 210, dir: "right" } },
      { x: 430, y: 0, w: 80, h: 120, trigger: { type: "cross", x: 400, dir: "right" } },
    ],
    mover: [{ x: 640, y: 558, w: 80, h: 80, axis: "x", min: 560, max: 760, speed: 320 }],
    lasers: [{ x: 900, y: 280, w: 16, h: 360, period: 1.4, warn: 0.3, on: 0.5, phase: 0 }],
    rise: [{ x: 1040, w: 84, h: 86, trigger: { type: "zone", x: 1058, y: 600, w: 52, h: 54 } }],
  },

  // 19 — 혼돈. 거의 전부.
  {
    name: "혼돈", spawn: { x: 80, y: 602 }, door: { x: 1160, y: 548 },
    solids: [[0, 640, 320, 80], [520, 640, 200, 80], [920, 640, 360, 80]],
    crumble: [[320, 640, 200, 80]],
    mplats: [{ x: 740, y: 600, w: 120, h: 22, axis: "x", min: 720, max: 900, speed: 175 }],
    pulse: [{ x: 560, w: 130, h: 84, period: 1.1, upRatio: 0.5, phase: 0.2 }],
    orbits: [{ cx: 1040, cy: 520, radius: 92, w: 72, h: 72, speed: 2.6, phase: 0 }],
    lasers: [{ x: 470, y: 300, w: 14, h: 340, period: 1.3, warn: 0.3, on: 0.45, phase: 0.6 }],
    spikes: [{ x: 320, y: 694, w: 200, h: 26, dir: "up" }, { x: 720, y: 694, w: 200, h: 26, dir: "up" }],
  },

  // 20 — 악마의 방. 가짜 문, 도망가는 문, 그리고 전부.
  {
    name: "악마의 방", spawn: { x: 70, y: 602 },
    door: { x: 840, y: 548, flee: { dist: 330, speed: 300, to: 1170 } },
    solids: [[0, 640, 500, 80], [660, 640, 620, 80]],
    crumble: [[500, 640, 160, 80]],
    fakeDoors: [{ x: 220, y: 548 }],
    fall: [{ x: 740, y: 0, w: 82, h: 120, trigger: { type: "cross", x: 706, dir: "right" } }],
    pulse: [{ x: 900, w: 120, h: 84, period: 1.1, upRatio: 0.5, phase: 0.3 }],
    orbits: [{ cx: 1070, cy: 520, radius: 90, w: 74, h: 74, speed: 2.7, phase: 1.2 }],
    lasers: [{ x: 600, y: 300, w: 14, h: 340, period: 1.5, warn: 0.35, on: 0.5, phase: 0 }],
    spikes: [{ x: 500, y: 692, w: 160, h: 28, dir: "up" }],
  },
];

// 죽을 때 가끔 뜨는 도발 멘트.
const TAUNTS = [
  "또?", "그럴 줄 알았어.", "바닥은 거짓말을 해.", "조금만 더 빨랐으면.",
  "악마는 웃고 있다.", "한 번 더?", "방심했지.", "이게 함정이야.",
  "거의 다 왔는데 말이지.", "천천히 가도 돼... 농담이야.", "문을 의심해.",
  "리듬을 잃었군.", "톱날은 기다려주지 않아.", "점프가 짧았어.",
  "레이저를 봤어야지.", "타이밍.", "발판을 믿었구나.", "30분은 걸릴 거야.",
];
