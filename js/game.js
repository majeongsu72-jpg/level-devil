"use strict";
(() => {
  // ---------------------------------------------------------------- 상수
  const VW = 1280, VH = 720;
  const FLOOR = 640;          // 기본 바닥 윗면
  const GRAV = 2400;          // 중력 (px/s^2)
  const MAX_FALL = 1200;
  const RUN = 320;            // 최고 수평 속도
  const JUMP_V = 820;         // 점프 초기 속도 (최고 ~140px)

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  // ---------------------------------------------------------------- DOM
  const dom = {
    hud: document.getElementById("hud"),
    levelNum: document.getElementById("levelNum"),
    levelName: document.getElementById("levelName"),
    deaths: document.getElementById("deaths"),
    levelDeaths: document.getElementById("levelDeaths"),
    progressFill: document.getElementById("progressFill"),
    timer: document.getElementById("timer"),
    pauseBtn: document.getElementById("pauseBtn"),
    pausescreen: document.getElementById("pausescreen"),
    resumeBtn: document.getElementById("resumeBtn"),
    restartLvlBtn: document.getElementById("restartLvlBtn"),
    intro: document.getElementById("intro"),
    introNum: document.getElementById("introNum"),
    introName: document.getElementById("introName"),
    taunt: document.getElementById("taunt"),
    title: document.getElementById("title"),
    startBtn: document.getElementById("startBtn"),
    win: document.getElementById("winscreen"),
    winDeaths: document.getElementById("winDeaths"),
    winTime: document.getElementById("winTime"),
    winBest: document.getElementById("winBest"),
    againBtn: document.getElementById("againBtn"),
    muteBtn: document.getElementById("muteBtn"),
  };

  // ---------------------------------------------------------------- 유틸
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function inset(r, d) { return { x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d }; }

  // ---------------------------------------------------------------- 상태
  const Game = {
    state: "title",      // title | playing | dead | clearing | win
    level: null,
    index: 0,
    deaths: 0,
    levelDeaths: 0,
    paused: false,
    elapsed: 0,
    shake: 0,
    flash: 0,
    flashColor: "255,66,66",
    freeze: 0,
    deathTimer: 0,
    clearTimer: 0,
    clearTo: { x: 0, y: 0 },
    particles: [],
    zoom: 1,
    t: 0,
  };

  const player = {
    x: 0, y: 0, w: 30, h: 38,
    vx: 0, vy: 0,
    onGround: false, ground: null,
    coyote: 0, jumpBuf: 0,
    facing: 1, squash: 1, look: 0,
    blink: 0, blinkT: 2,
    visible: true, scale: 1, spin: 0,
    trail: [],
  };

  // ---------------------------------------------------------------- 레벨 로드
  function rect(a, kind) { return { x: a[0], y: a[1], w: a[2], h: a[3], kind }; }

  function loadLevel(i, intro) {
    const def = LEVELS[i];
    Game.index = i;

    const L = { name: def.name, solids: [], crumbles: [], phantoms: [], spikes: [], traps: [], mplats: [], fakeDoors: [], door: null };

    // 화면 밖 벽 + 천장으로 가둔다 (아래로 떨어지면 죽음).
    L.solids.push({ x: -90, y: -600, w: 90, h: 2000, kind: "wall" });
    L.solids.push({ x: VW, y: -600, w: 90, h: 2000, kind: "wall" });
    L.solids.push({ x: -600, y: -90, w: VW + 1200, h: 90, kind: "wall" });

    (def.solids || []).forEach((a) => L.solids.push(rect(a, "solid")));
    (def.crumble || []).forEach((a) =>
      L.crumbles.push({ ...rect(a, "crumble"), state: "solid", timer: 0, vy: 0, ox: 0, alpha: 1 }));
    (def.phantom || []).forEach((a) => L.phantoms.push(rect(a, "phantom")));
    (def.spikes || []).forEach((s) => L.spikes.push({ ...s }));
    (def.rise || []).forEach((s) =>
      L.traps.push({ ...s, kind: "rise", state: "hidden", off: s.h, triggered: false }));
    (def.fall || []).forEach((s) =>
      L.traps.push({ ...s, kind: "fall", state: "hanging", vy: 0, triggered: false }));
    (def.pulse || []).forEach((s) =>
      L.traps.push({ ...s, kind: "pulse", clock: s.phase || 0, ph: 0 }));
    (def.mover || []).forEach((s) =>
      L.traps.push({ ...s, kind: "mover", x: s.x, y: s.y, dir: 1 }));
    (def.lasers || []).forEach((s) =>
      L.traps.push({ ...s, kind: "laser", clock: s.phase || 0 }));
    (def.orbits || []).forEach((s) =>
      L.traps.push({ ...s, kind: "orbit", clock: s.phase || 0, x: s.cx, y: s.cy }));
    (def.mplats || []).forEach((a) =>
      L.mplats.push({ ...a, kind: "mplat", dir: 1, prevX: a.x, prevY: a.y }));
    (def.fakeDoors || []).forEach((d) =>
      L.fakeDoors.push({ x: d.x, y: d.y, w: 58, h: 92, kind: "fakeDoor", glow: 0 }));

    const d = def.door;
    L.door = { x: d.x, y: d.y, w: 58, h: 92, kind: "door", flee: d.flee || null, glow: 0 };

    Game.level = L;
    Game.state = "playing";

    // 플레이어 리셋
    Object.assign(player, {
      x: def.spawn.x, y: def.spawn.y, vx: 0, vy: 0,
      onGround: false, ground: null, coyote: 0, jumpBuf: 0,
      facing: 1, squash: 1, look: 0, visible: true, scale: 1, spin: 0,
    });
    Game.particles.length = 0;
    Game.paused = false;
    dom.pausescreen.classList.add("hidden");
    Input.reset();

    if (intro) { Game.levelDeaths = 0; showIntro(i, def); }
    updateHUD();
  }

  // 충돌 가능한 발판 목록 (벽 + solid + 멀쩡한 crumble + 움직이는 발판).
  function solidList() {
    const arr = Game.level.solids.slice();
    for (const c of Game.level.crumbles) {
      if (c.state === "solid" || c.state === "shaking") arr.push(c);
    }
    for (const m of Game.level.mplats) arr.push(m);
    return arr;
  }

  // 움직이는 발판 갱신 (물리 직전에 호출 → 플레이어가 타고 같이 움직인다).
  function updatePlatforms(dt) {
    for (const m of Game.level.mplats) {
      m.prevX = m.x; m.prevY = m.y;
      if (m.axis === "y") {
        m.y += m.dir * m.speed * dt;
        if (m.y >= m.max) { m.y = m.max; m.dir = -1; } else if (m.y <= m.min) { m.y = m.min; m.dir = 1; }
      } else {
        m.x += m.dir * m.speed * dt;
        if (m.x >= m.max) { m.x = m.max; m.dir = -1; } else if (m.x <= m.min) { m.x = m.min; m.dir = 1; }
      }
    }
  }

  // ---------------------------------------------------------------- 물리
  function physics(dt) {
    // 발판 위에 서 있었다면 그 발판의 이동량만큼 같이 옮긴다.
    if (player.onGround && player.ground && player.ground.kind === "mplat") {
      player.x += player.ground.x - player.ground.prevX;
      player.y += player.ground.y - player.ground.prevY;
    }

    const accel = player.onGround ? 2600 : 1800;
    const fric = player.onGround ? 2600 : 700;

    let dir = 0;
    if (Input.left) dir -= 1;
    if (Input.right) dir += 1;

    if (dir !== 0) {
      player.vx = clamp(player.vx + dir * accel * dt, -RUN, RUN);
      player.facing = dir;
    } else if (player.vx > 0) {
      player.vx = Math.max(0, player.vx - fric * dt);
    } else if (player.vx < 0) {
      player.vx = Math.min(0, player.vx + fric * dt);
    }

    // 점프 버퍼 + 코요테 타임
    if (Input.pollJump()) player.jumpBuf = 0.12;
    player.jumpBuf -= dt;
    player.coyote -= dt;
    if (player.onGround) player.coyote = 0.08;

    if (player.jumpBuf > 0 && player.coyote > 0) {
      player.vy = -JUMP_V;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuf = 0;
      player.squash = 0.68;
      Sound.jump();
      spawnDust(player.x + player.w / 2, player.y + player.h, 6);
    }
    // 짧게 누르면 낮게 (가변 점프)
    if (!Input.jumpHeld && player.vy < -300) player.vy = -300;

    player.vy = Math.min(player.vy + GRAV * dt, MAX_FALL);

    // 축 분리 충돌
    player.x += player.vx * dt;
    collide("x");

    const wasGround = player.onGround;
    player.y += player.vy * dt;
    player.onGround = false;
    player.ground = null;
    collide("y");

    if (player.onGround && !wasGround) {
      Sound.land();
      player.squash = 1.32;
      spawnDust(player.x + player.w / 2, player.y + player.h, 8);
    }
    // crumble 위에 올라서면(착지든 걸어서든) 무너지기 시작.
    if (player.onGround && player.ground && player.ground.kind === "crumble" && player.ground.state === "solid") {
      player.ground.state = "shaking";
      player.ground.timer = player.ground.delay != null ? player.ground.delay : 0.18;
      Sound.trap();
    }
  }

  function collide(axis) {
    for (const s of solidList()) {
      if (!aabb(player, s)) continue;
      if (axis === "x") {
        if (player.vx > 0) player.x = s.x - player.w;
        else if (player.vx < 0) player.x = s.x + s.w;
        player.vx = 0;
      } else {
        if (player.vy > 0) { player.y = s.y - player.h; player.onGround = true; player.ground = s; }
        else if (player.vy < 0) player.y = s.y + s.h;
        player.vy = 0;
      }
    }
  }

  // ---------------------------------------------------------------- 함정 업데이트
  function triggered(t) {
    const tr = t.trigger;
    if (!tr) return true;
    if (tr.type === "zone") return aabb(player, tr);
    if (tr.type === "cross") {
      const cx = player.x + player.w / 2;
      return tr.dir === "right" ? cx > tr.x : cx < tr.x;
    }
    return false;
  }

  function updateTraps(dt) {
    for (const t of Game.level.traps) {
      // 트리거형(rise/fall)만 발동 판정.
      if ((t.kind === "rise" || t.kind === "fall") && !t.triggered && triggered(t)) {
        t.triggered = true;
        Sound.trap();
        if (t.kind === "fall") Game.shake = Math.max(Game.shake, 5);
      }
      if (t.kind === "rise" && t.triggered && t.off > 0) {
        t.off = Math.max(0, t.off - (t.h / 0.11) * dt); // ~0.11초 만에 솟음(빠르게)
      }
      if (t.kind === "fall" && t.triggered && t.state !== "landed") {
        t.vy += GRAV * 1.5 * dt; // 더 빠르게 낙하
        t.y += t.vy * dt;
        if (t.y + t.h >= FLOOR) {
          t.y = FLOOR - t.h;
          t.state = "landed";
          Game.shake = Math.max(Game.shake, 11);
          Sound.land();
          spawnDust(t.x + t.w / 2, FLOOR, 12);
        }
      }
      // 주기 가시: 솟음↔들어감 반복.
      if (t.kind === "pulse") {
        t.clock += dt;
        const cyc = t.clock % t.period;
        const upDur = t.period * (t.upRatio == null ? 0.45 : t.upRatio);
        t.ph = lerp(t.ph, cyc < upDur ? 1 : 0, Math.min(1, dt * 16));
      }
      // 톱날: 축을 따라 왕복 이동.
      if (t.kind === "mover") {
        if (t.axis === "y") {
          t.y += t.dir * t.speed * dt;
          if (t.y >= t.max) { t.y = t.max; t.dir = -1; }
          else if (t.y <= t.min) { t.y = t.min; t.dir = 1; }
        } else {
          t.x += t.dir * t.speed * dt;
          if (t.x >= t.max) { t.x = t.max; t.dir = -1; }
          else if (t.x <= t.min) { t.x = t.min; t.dir = 1; }
        }
      }
      // 레이저 / 궤도 톱날: 시계만 돌린다 (상태는 함수로 계산).
      if (t.kind === "laser" || t.kind === "orbit") t.clock += dt;
      if (t.kind === "orbit") {
        const a = t.clock * t.speed + (t.base || 0);
        t.x = t.cx + Math.cos(a) * t.radius - t.w / 2;
        t.y = t.cy + Math.sin(a) * t.radius - t.h / 2;
      }
    }
  }

  // 레이저 주기: [0,warn)=경고, [warn,warn+on)=발사(즉사), 그 외=꺼짐.
  function laserPhase(t) {
    const c = t.clock % t.period;
    if (c < t.warn) return "warn";
    if (c < t.warn + t.on) return "on";
    return "off";
  }

  function updateCrumbles(dt) {
    for (const c of Game.level.crumbles) {
      if (c.state === "shaking") {
        c.timer -= dt;
        c.ox = rnd(-2.2, 2.2);
        if (c.timer <= 0) { c.state = "falling"; c.vy = 30; c.ox = 0; }
      } else if (c.state === "falling") {
        c.vy += GRAV * dt;
        c.y += c.vy * dt;
        c.alpha -= dt * 1.3;
        if (c.alpha <= 0 || c.y > VH + 120) c.state = "gone";
      }
    }
  }

  function updateDoor(dt) {
    const door = Game.level.door;
    door.glow = lerp(door.glow, dist(player, door) < 150 ? 1 : 0.35, Math.min(1, dt * 6));
    // 가짜 문도 진짜 문과 똑같이 빛난다 → 겉보기로는 구별 불가.
    for (const f of Game.level.fakeDoors)
      f.glow = lerp(f.glow, dist(player, f) < 150 ? 1 : 0.35, Math.min(1, dt * 6));
    if (door.flee) {
      const pc = player.x + player.w / 2;
      const dc = door.x + door.w / 2;
      if (Math.abs(pc - dc) < door.flee.dist && pc < door.flee.to) {
        door.x = Math.min(door.flee.to, door.x + door.flee.speed * dt);
      }
    }
  }
  function dist(p, d) {
    const dx = (p.x + p.w / 2) - (d.x + d.w / 2);
    const dy = (p.y + p.h / 2) - (d.y + d.h / 2);
    return Math.hypot(dx, dy);
  }

  // ---------------------------------------------------------------- 판정
  function deadlyHit() {
    const ph = inset(player, 5);
    for (const s of Game.level.spikes) {
      if (aabb(ph, inset({ x: s.x, y: s.y, w: s.w, h: s.h }, 6))) return true;
    }
    for (const t of Game.level.traps) {
      if (t.kind === "rise") {
        const vh = t.h - t.off;
        if (vh > 6 && aabb(ph, inset({ x: t.x, y: FLOOR - vh, w: t.w, h: vh }, 5))) return true;
      } else if (t.kind === "pulse") {
        const vh = t.h * t.ph;
        if (vh > 6 && aabb(ph, inset({ x: t.x, y: FLOOR - vh, w: t.w, h: vh }, 5))) return true;
      } else if (t.kind === "fall" && t.triggered) {
        if (aabb(ph, inset({ x: t.x, y: t.y, w: t.w, h: t.h }, 4))) return true;
      } else if (t.kind === "mover" || t.kind === "orbit") {
        if (aabb(ph, inset({ x: t.x, y: t.y, w: t.w, h: t.h }, 9))) return true; // 원형 톱날 → 넉넉한 inset
      } else if (t.kind === "laser" && laserPhase(t) === "on") {
        if (aabb(ph, inset({ x: t.x, y: t.y, w: t.w, h: t.h }, 3))) return true;
      }
    }
    for (const f of Game.level.fakeDoors) {
      if (aabb(inset(player, 8), inset(f, 10))) return true;
    }
    return false;
  }

  function doorReached() {
    return aabb(inset(player, 4), inset(Game.level.door, 12));
  }

  // ---------------------------------------------------------------- 죽음 / 클리어
  function die() {
    if (Game.state !== "playing") return;
    Game.deaths++;
    Game.levelDeaths++;
    Game.state = "dead";
    Game.deathTimer = 0.5;
    Game.freeze = 0.09;
    Game.shake = 24;
    Game.flash = 0.62;
    Game.flashColor = "255,66,66";
    Game.zoom = 1.1;
    player.visible = false;
    player.trail.length = 0;
    spawnDeath(player.x + player.w / 2, player.y + player.h / 2);
    Sound.death();
    if (Math.random() < 0.6) showTaunt();
    updateHUD();
    dom.levelDeaths.classList.remove("bump");
    void dom.levelDeaths.offsetWidth;
    dom.levelDeaths.classList.add("bump");
  }

  function clearLevel() {
    if (Game.state !== "playing") return;
    Game.state = "clearing";
    Game.clearTimer = 0.55;
    Game.clearTo = { x: Game.level.door.x + Game.level.door.w / 2, y: Game.level.door.y + Game.level.door.h / 2 };
    Sound.clear();
    spawnSpark(Game.clearTo.x, Game.clearTo.y, 20);
  }

  function nextLevel() {
    if (Game.index + 1 >= LEVELS.length) doWin();
    else loadLevel(Game.index + 1, true);
  }

  function doWin() {
    Game.state = "win";
    player.visible = false;
    Sound.win();
    dom.winDeaths.textContent = Game.deaths;
    dom.winTime.textContent = fmtTime(Game.elapsed);
    dom.win.classList.remove("hidden");
    dom.hud.classList.add("hidden");
    saveBest();
  }

  // ---------------------------------------------------------------- 파티클
  function spawnDust(x, y, n) {
    for (let i = 0; i < n; i++)
      Game.particles.push({ x, y, vx: rnd(-70, 70), vy: rnd(-130, -20), g: 320, life: rnd(0.3, 0.55), max: 0.55, r: rnd(2, 4), c: "205,200,180", type: "dust" });
  }
  function spawnDeath(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(90, 380);
      Game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, g: 760, life: rnd(0.5, 1.0), max: 1, r: rnd(3, 6), c: "255,210,63", type: "chunk", rot: rnd(0, 6.28), vr: rnd(-12, 12) });
    }
  }
  function spawnSpark(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(60, 260);
      Game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 120, life: rnd(0.4, 0.8), max: 0.8, r: rnd(2, 4), c: "120,240,150", type: "dust" });
    }
  }
  function updateParticles(dt) {
    const p = Game.particles;
    for (let i = p.length - 1; i >= 0; i--) {
      const o = p[i];
      o.vy += o.g * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.life -= dt;
      if (o.type === "chunk") o.rot += o.vr * dt;
      if (o.life <= 0) p.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- 메인 루프 (고정 타임스텝)
  let last = 0, acc = 0;
  function frame(ts) {
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.1) dt = 0.1;
    Game.t += dt;
    acc += dt;
    const step = 1 / 120;
    let guard = 0;
    while (acc >= step && guard++ < 8) { tick(step); acc -= step; }
    render();
    requestAnimationFrame(frame);
  }

  function tick(dt) {
    if (Game.shake > 0) Game.shake = Math.max(0, Game.shake - dt * 60);
    if (Game.flash > 0) Game.flash = Math.max(0, Game.flash - dt * 2.2);
    Game.zoom = lerp(Game.zoom, Game.state === "clearing" ? 1.12 : 1, Math.min(1, dt * 6));
    updateBackground(dt);
    updateParticles(dt);

    if (Game.state === "playing") {
      if (Game.paused) return;
      if (Game.freeze > 0) { Game.freeze -= dt; return; }
      Game.elapsed += dt;
      if (Input.pollRestart()) { loadLevel(Game.index, false); return; }
      updatePlatforms(dt);
      physics(dt);
      updateCrumbles(dt);
      updateTraps(dt);
      updateDoor(dt);
      updateVisual(dt);
      if (doorReached()) { clearLevel(); return; }
      if (deadlyHit()) { die(); return; }
      if (player.y > VH + 140) { die(); return; }
      updateHUD();
    } else if (Game.state === "dead") {
      Game.deathTimer -= dt;
      if (Game.deathTimer <= 0) loadLevel(Game.index, false);
    } else if (Game.state === "clearing") {
      Game.clearTimer -= dt;
      player.scale = clamp(Game.clearTimer / 0.55, 0, 1);
      player.spin += dt * 17;
      player.x = lerp(player.x, Game.clearTo.x - player.w / 2, Math.min(1, dt * 11));
      player.y = lerp(player.y, Game.clearTo.y - player.h / 2, Math.min(1, dt * 11));
      if (Game.clearTimer <= 0) nextLevel();
    }
  }

  function updateVisual(dt) {
    player.squash = lerp(player.squash, 1, Math.min(1, dt * 12));
    player.blinkT -= dt;
    if (player.blinkT <= 0) { player.blink = 0.11; player.blinkT = rnd(1.8, 4.5); }
    if (player.blink > 0) player.blink -= dt;
    const dc = Game.level.door.x;
    const want = clamp((dc - player.x) / 320, -1, 1);
    player.look = lerp(player.look, want, Math.min(1, dt * 6));
    // 잔상 기록
    player.trail.unshift({ x: player.x, y: player.y });
    if (player.trail.length > 7) player.trail.pop();
  }

  // ---------------------------------------------------------------- 배경(동적)
  const Bg = { embers: [], orbs: [] };
  function initBackground() {
    Bg.embers = [];
    for (let i = 0; i < 46; i++)
      Bg.embers.push({
        x: rnd(0, VW), y: rnd(0, VH), r: rnd(1.2, 3.4),
        spd: rnd(10, 34), drift: rnd(-16, 16),
        tw: rnd(0, 6.3), tws: rnd(1.4, 3.4), hue: rnd(20, 70), depth: rnd(0.02, 0.13),
      });
    Bg.orbs = [
      { x: 300, y: 230, r: 380, hue: 268, a: 0.20, sp: 0.11, ph: 0, depth: 0.05 },
      { x: 1000, y: 540, r: 460, hue: 348, a: 0.17, sp: 0.08, ph: 2, depth: 0.10 },
      { x: 690, y: 110, r: 300, hue: 205, a: 0.14, sp: 0.14, ph: 4, depth: 0.04 },
    ];
  }
  function updateBackground(dt) {
    for (const e of Bg.embers) {
      e.y -= e.spd * dt;
      e.x += Math.sin(Game.t * 0.6 + e.tw) * e.drift * dt;
      e.tw += e.tws * dt;
      if (e.y < -14) { e.y = VH + 14; e.x = rnd(0, VW); }
    }
  }

  // ---------------------------------------------------------------- 렌더
  function render() {
    // 네이티브 해상도로 매핑(선명)
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    drawBackground();

    ctx.save();
    // 카메라: 미세한 숨쉬기 + 흔들림 + 사망/클리어 줌
    let ox = Math.sin(Game.t * 0.9) * 1.6, oy = Math.cos(Game.t * 0.7) * 1.1;
    if (Game.shake > 0) { ox += rnd(-1, 1) * Game.shake; oy += rnd(-1, 1) * Game.shake; }
    ctx.translate(VW / 2, VH / 2);
    ctx.scale(Game.zoom, Game.zoom);
    ctx.translate(-VW / 2 + ox, -VH / 2 + oy);

    if (Game.level && Game.state !== "title") {
      // 고정 가시는 발판 "뒤"에 그린다 → 멀쩡한 발판이 가시를 가리고, 무너져야 드러난다.
      for (const s of Game.level.spikes) drawSpikes(s.x, s.y, s.w, s.h, s.dir);
      Game.level.phantoms.forEach((p) => drawBlock(p, 1, 0));
      for (const s of Game.level.solids) if (s.kind !== "wall") drawBlock(s, 1, 0);
      for (const c of Game.level.crumbles) if (c.state !== "gone") drawBlock(c, c.alpha, c.ox);
      for (const m of Game.level.mplats) drawMPlat(m);
      drawTraps();
      Game.level.fakeDoors.forEach((f) => drawDoor(f, f.glow));
      drawDoor(Game.level.door, Game.level.door.glow);
      if (player.visible) { drawTrail(); drawPlayer(); }
      drawParticles();
    }
    ctx.restore();

    if (Game.flash > 0) {
      ctx.fillStyle = `rgba(${Game.flashColor},${Game.flash})`;
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  function drawBackground() {
    // 베이스 그라데이션
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, "#16131f");
    g.addColorStop(0.55, "#100e1b");
    g.addColorStop(1, "#08070f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    const px = (Game.level && player) ? (player.x + player.w / 2 - VW / 2) : Math.sin(Game.t * 0.3) * 120;

    // 떠다니는 거대 글로우 오브 (시차 + 가산 합성)
    ctx.globalCompositeOperation = "lighter";
    for (const o of Bg.orbs) {
      const oX = o.x + Math.sin(Game.t * o.sp + o.ph) * 42 - px * o.depth;
      const oY = o.y + Math.cos(Game.t * o.sp * 0.8 + o.ph) * 30;
      const rg = ctx.createRadialGradient(oX, oY, 0, oX, oY, o.r);
      rg.addColorStop(0, `hsla(${o.hue},72%,58%,${o.a})`);
      rg.addColorStop(1, "hsla(0,0%,0%,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(oX - o.r, oY - o.r, o.r * 2, o.r * 2);
    }
    ctx.globalCompositeOperation = "source-over";

    // 미세한 시차 격자
    ctx.strokeStyle = "rgba(255,255,255,0.02)";
    ctx.lineWidth = 1;
    const gs = 58, gx = -(((Game.t * 6) + px * 0.05) % gs), gy = (Game.t * 4) % gs;
    ctx.beginPath();
    for (let x = gx; x < VW; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, VH); }
    for (let y = gy; y < VH; y += gs) { ctx.moveTo(0, y); ctx.lineTo(VW, y); }
    ctx.stroke();

    // 떠다니는 불씨
    ctx.globalCompositeOperation = "lighter";
    for (const e of Bg.embers) {
      const tw = 0.45 + 0.55 * Math.sin(e.tw);
      const eX = e.x - px * e.depth, R = e.r * 4;
      const rg = ctx.createRadialGradient(eX, e.y, 0, eX, e.y, R);
      rg.addColorStop(0, `rgba(255,${(150 + e.hue) | 0},90,${0.55 * tw})`);
      rg.addColorStop(1, "rgba(255,110,40,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(eX - R, e.y - R, R * 2, R * 2);
    }
    ctx.globalCompositeOperation = "source-over";

    // 비네팅
    const v = ctx.createRadialGradient(VW / 2, VH / 2 - 30, 230, VW / 2, VH / 2, 920);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.64)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VW, VH);
  }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBlock(r, alpha, ox) {
    const x = r.x + (ox || 0), y = r.y, w = r.w, h = r.h;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;

    // 부드러운 드롭 섀도
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 9;
    roundRect(x, y, w, h, 9);
    ctx.fillStyle = "#11101a";
    ctx.fill();
    ctx.restore();

    // 본체 그라데이션
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#f1edde");
    g.addColorStop(0.14, "#ddd7c1");
    g.addColorStop(1, "#aca691");
    roundRect(x, y, w, h, 9);
    ctx.fillStyle = g;
    ctx.fill();

    // 윗면 광택
    ctx.save();
    roundRect(x + 1.5, y + 1.5, w - 3, Math.max(2, Math.min(15, h - 3)), 8);
    ctx.clip();
    const hl = ctx.createLinearGradient(0, y, 0, y + 16);
    hl.addColorStop(0, "rgba(255,255,255,0.9)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl;
    ctx.fillRect(x, y, w, 17);
    ctx.restore();

    // 하단 내부 음영
    ctx.save();
    roundRect(x, y, w, h, 9);
    ctx.clip();
    const sd = ctx.createLinearGradient(0, y + h - 18, 0, y + h);
    sd.addColorStop(0, "rgba(34,28,22,0)");
    sd.addColorStop(1, "rgba(34,28,22,0.45)");
    ctx.fillStyle = sd;
    ctx.fillRect(x, y + h - 18, w, 18);
    ctx.restore();

    // 외곽선
    roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 9);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(58,50,78,0.5)";
    ctx.stroke();
    ctx.restore();
  }

  function drawSpikes(x, y, w, h, dir) {
    const n = Math.max(1, Math.round(w / 20));
    const sw = w / n;
    ctx.save();
    ctx.shadowColor = "rgba(255,46,46,0.5)";
    ctx.shadowBlur = 9;
    for (let i = 0; i < n; i++) {
      const sx = x + i * sw;
      const g = ctx.createLinearGradient(0, dir === "up" ? y + h : y, 0, dir === "up" ? y : y + h);
      g.addColorStop(0, "#7c1414");
      g.addColorStop(0.55, "#e22b2b");
      g.addColorStop(1, "#ff9170");
      ctx.fillStyle = g;
      ctx.beginPath();
      if (dir === "up") { ctx.moveTo(sx, y + h); ctx.lineTo(sx + sw / 2, y); ctx.lineTo(sx + sw, y + h); }
      else { ctx.moveTo(sx, y); ctx.lineTo(sx + sw / 2, y + h); ctx.lineTo(sx + sw, y); }
      ctx.closePath();
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // 광택 줄 (각 가시 한 면)
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    for (let i = 0; i < n; i++) {
      const sx = x + i * sw;
      ctx.beginPath();
      if (dir === "up") { ctx.moveTo(sx + sw * 0.5, y); ctx.lineTo(sx + sw * 0.5, y + h); ctx.lineTo(sx + sw * 0.26, y + h); }
      else { ctx.moveTo(sx + sw * 0.5, y + h); ctx.lineTo(sx + sw * 0.5, y); ctx.lineTo(sx + sw * 0.26, y); }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTraps() {
    for (const t of Game.level.traps) {
      if (t.kind === "rise") {
        const vh = t.h - t.off;
        if (vh > 1) drawSpikes(t.x, FLOOR - vh, t.w, vh, "up");
      } else if (t.kind === "pulse") {
        const vh = t.h * t.ph;
        if (vh > 1) drawSpikes(t.x, FLOOR - vh, t.w, vh, "up");
        // 가시 구멍(언제 솟을지 보이는 받침대)
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(t.x, FLOOR - 4, t.w, 4);
      } else if (t.kind === "mover") {
        drawSaw(t);
      } else if (t.kind === "orbit") {
        // 궤도 팔 + 톱날
        ctx.strokeStyle = "rgba(170,180,205,0.25)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(t.cx, t.cy);
        ctx.lineTo(t.x + t.w / 2, t.y + t.h / 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(120,128,150,0.5)";
        ctx.beginPath(); ctx.arc(t.cx, t.cy, 5, 0, 6.3); ctx.fill();
        drawSaw(t);
      } else if (t.kind === "laser") {
        drawLaser(t);
      } else if (t.kind === "fall") {
        const bx = t.x, by = t.y, bw = t.w, bh = t.h - 12;
        if (t.state === "hanging") {
          ctx.strokeStyle = "rgba(150,160,185,0.35)";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(bx + bw / 2, -40);
          ctx.lineTo(bx + bw / 2, by + 4);
          ctx.stroke();
        }
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        roundRect(bx, by, bw, bh, 5);
        const mg = ctx.createLinearGradient(0, by, 0, by + bh);
        mg.addColorStop(0, "#565a78");
        mg.addColorStop(0.5, "#3a3d54");
        mg.addColorStop(1, "#2a2c3e");
        ctx.fillStyle = mg;
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(bx + 5, by + 4, bw - 10, 4);
        ctx.fillStyle = "rgba(15,16,26,0.8)";
        for (const rx of [bx + 9, bx + bw - 9]) { ctx.beginPath(); ctx.arc(rx, by + 11, 2.4, 0, 6.3); ctx.fill(); }
        drawSpikes(bx, by + t.h - 14, bw, 14, "down");
      }
    }
  }

  // 움직이는 발판 (금속 + 이동축 화살표).
  function drawMPlat(m) {
    const x = m.x, y = m.y, w = m.w, h = m.h;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 7;
    roundRect(x, y, w, h, 7);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#6a6f93");
    g.addColorStop(0.5, "#474c69");
    g.addColorStop(1, "#33374d");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x + 4, y + 3, w - 8, 3);
    // 이동축 화살표
    ctx.fillStyle = "rgba(255,210,80,0.85)";
    const ax = x + w / 2, ay = y + h / 2;
    ctx.beginPath();
    if (m.axis === "y") { ctx.moveTo(ax - 6, ay + 4); ctx.lineTo(ax, ay - 5); ctx.lineTo(ax + 6, ay + 4); ctx.moveTo(ax - 6, ay - 1); ctx.lineTo(ax, ay + 8); ctx.lineTo(ax + 6, ay - 1); }
    else { ctx.moveTo(ax - 5, ay - 6); ctx.lineTo(ax + 5, ay); ctx.lineTo(ax - 5, ay + 6); }
    ctx.closePath();
    ctx.fill();
    roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 7);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(20,22,34,0.6)";
    ctx.stroke();
  }

  // 레이저 (경고 점멸 → 발사).
  function drawLaser(t) {
    const phase = laserPhase(t);
    const horiz = t.w >= t.h;
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    // 이미터 캡
    ctx.fillStyle = "#3a3d52";
    if (horiz) { ctx.fillRect(t.x - 9, t.y - 5, 9, t.h + 10); ctx.fillRect(t.x + t.w, t.y - 5, 9, t.h + 10); }
    else { ctx.fillRect(t.x - 5, t.y - 9, t.w + 10, 9); ctx.fillRect(t.x - 5, t.y + t.h, t.w + 10, 9); }
    if (phase === "off") return;
    if (phase === "warn") {
      ctx.save();
      ctx.globalAlpha = Math.sin(Game.t * 28) > 0 ? 0.55 : 0.12;
      ctx.fillStyle = "#ff5a5a";
      if (horiz) ctx.fillRect(t.x, cy - 1, t.w, 2);
      else ctx.fillRect(cx - 1, t.y, 2, t.h);
      ctx.restore();
      return;
    }
    // 발사
    ctx.save();
    ctx.shadowColor = "rgba(255,60,60,0.9)";
    ctx.shadowBlur = 18;
    const g = horiz
      ? ctx.createLinearGradient(0, t.y, 0, t.y + t.h)
      : ctx.createLinearGradient(t.x, 0, t.x + t.w, 0);
    g.addColorStop(0, "rgba(255,120,120,0.45)");
    g.addColorStop(0.5, "#ff3030");
    g.addColorStop(1, "rgba(255,120,120,0.45)");
    ctx.fillStyle = g;
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    if (horiz) ctx.fillRect(t.x, cy - 1.5, t.w, 3);
    else ctx.fillRect(cx - 1.5, t.y, 3, t.h);
    ctx.restore();
  }

  // 회전하는 톱날.
  function drawSaw(t) {
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2, R = Math.min(t.w, t.h) / 2;
    const teeth = 12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = "rgba(190,205,235,0.5)";
    ctx.shadowBlur = 14;
    // 모션 블러: 살짝 다른 각도로 반투명 한 겹 더
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      ctx.rotate(Game.t * 9 - pass * 0.14);
      ctx.globalAlpha = pass === 0 ? 1 : 0.3;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? R : R * 0.72;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      const g = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
      g.addColorStop(0, "#f5f7fb");
      g.addColorStop(0.6, "#bcc0cc");
      g.addColorStop(1, "#6b6e7e");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#54576a";
      ctx.stroke();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    // 허브
    const hg = ctx.createRadialGradient(-R * 0.15, -R * 0.15, 1, 0, 0, R * 0.34);
    hg.addColorStop(0, "#9ca2b4");
    hg.addColorStop(1, "#363949");
    ctx.beginPath(); ctx.arc(0, 0, R * 0.32, 0, 6.3); ctx.fillStyle = hg; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.1, 0, 6.3); ctx.fillStyle = "#1e2030"; ctx.fill();
    ctx.restore();
  }

  function drawDoor(d, glow) {
    const x = d.x, y = d.y, w = d.w, h = d.h;
    const gl = clamp(glow, 0, 1);
    const pulse = 0.6 + 0.4 * Math.sin(Game.t * 3);

    // 초록 오라(발광)
    ctx.save();
    ctx.shadowColor = "rgba(124,242,160,0.95)";
    ctx.shadowBlur = 28 * gl * pulse;
    ctx.globalAlpha = (0.1 + 0.14 * pulse) * gl;
    roundRect(x - 9, y - 9, w + 18, h + 18, 13);
    ctx.fillStyle = "#7cf2a0";
    ctx.fill();
    ctx.restore();

    // 프레임(섀도 포함)
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 7;
    roundRect(x - 6, y - 6, w + 12, h + 12, 9);
    ctx.fillStyle = "#2c2216";
    ctx.fill();
    ctx.restore();

    // 문짝 나무 그라데이션
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "#5c4327");
    g.addColorStop(0.5, "#83633c");
    g.addColorStop(1, "#5c4327");
    roundRect(x, y, w, h, 5);
    ctx.fillStyle = g;
    ctx.fill();

    // 나뭇결 + 패널 음각
    ctx.save();
    roundRect(x, y, w, h, 5);
    ctx.clip();
    ctx.strokeStyle = "rgba(40,28,15,0.3)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + (w / 5) * i, y); ctx.lineTo(x + (w / 5) * i, y + h); ctx.stroke(); }
    ctx.strokeStyle = "rgba(18,11,5,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, y + 9, w - 16, h * 0.4);
    ctx.strokeRect(x + 8, y + h * 0.5, w - 16, h * 0.42);
    // 좌측 하이라이트
    ctx.fillStyle = "rgba(255,240,210,0.12)";
    ctx.fillRect(x + 3, y + 3, 4, h - 6);
    ctx.restore();

    // 손잡이(금빛 발광)
    ctx.save();
    ctx.shadowColor = "rgba(255,210,63,0.85)";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x + w - 13, y + h / 2, 4.5, 0, 6.3);
    ctx.fillStyle = "#ffd23f";
    ctx.fill();
    ctx.restore();
  }

  function drawTrail() {
    const spd = Math.abs(player.vx) + Math.abs(player.vy);
    if (spd < 250 || player.trail.length < 2) return;
    for (let i = player.trail.length - 1; i >= 1; i--) {
      const t = player.trail[i];
      ctx.globalAlpha = 0.13 * (1 - i / player.trail.length);
      roundRect(t.x, t.y, player.w, player.h, 10);
      ctx.fillStyle = "#ffd24a";
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const sx = player.squash, sy = 2 - sx; // 부피 보존 근사
    const w = player.w, h = player.h;

    // 바닥 그림자
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(cx, player.y + h + 3, w * 0.55, 6, 0, 0, 6.3);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    if (Game.state === "clearing") { ctx.rotate(player.spin); ctx.scale(player.scale, player.scale); }

    // 몸통
    ctx.save();
    ctx.scale(sx, sy);
    ctx.shadowColor = "rgba(255,180,40,0.55)";
    ctx.shadowBlur = 16;
    roundRect(-w / 2, -h / 2, w, h, 10);
    const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, "#fff0a8");
    g.addColorStop(0.5, "#ffd24a");
    g.addColorStop(1, "#f5a417");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    // 상단 림 하이라이트
    ctx.beginPath();
    ctx.ellipse(0, -h / 2 + 6, w * 0.34, 4.5, 0, 0, 6.3);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fill();
    roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(150,80,0,0.5)";
    ctx.stroke();
    ctx.restore();

    // 눈 (몸통보다 덜 찌그러짐)
    ctx.save();
    ctx.scale(1 + (sx - 1) * 0.35, 1 + (sy - 1) * 0.35);
    const blink = player.blink > 0 ? 0.12 : 1;
    const px = player.look * 2 + player.facing * 0.6;
    const py = clamp(player.vy * 0.004, -1.4, 2.2);
    drawEye(-6, -4, blink, px, py);
    drawEye(7, -4, blink, px, py);
    ctx.restore();

    ctx.restore();
  }

  function drawEye(ox, oy, blink, px, py) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(ox, oy, 4.6, 5.6 * blink, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#241703";
    ctx.beginPath();
    ctx.ellipse(ox + px, oy + py, 2.4, 2.9 * blink, 0, 0, 6.3);
    ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(ox + px - 1, oy + py - 1.4, 0.9, 0, 6.3);
      ctx.fill();
    }
  }

  function drawParticles() {
    for (const o of Game.particles) {
      ctx.globalAlpha = clamp(o.life / o.max, 0, 1);
      ctx.fillStyle = `rgb(${o.c})`;
      if (o.type === "chunk") {
        ctx.save();
        ctx.shadowColor = `rgba(${o.c},0.8)`;
        ctx.shadowBlur = 8;
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        roundRect(-o.r, -o.r, o.r * 2, o.r * 2, 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, 6.3);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- HUD / 배너
  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec < 10 ? "0" : ""}${sec}`;
  }
  function updateHUD() {
    dom.levelNum.textContent = `STAGE ${Game.index + 1} / ${LEVELS.length}`;
    dom.levelName.textContent = Game.level ? Game.level.name : "";
    dom.deaths.textContent = Game.deaths;
    dom.levelDeaths.textContent = Game.levelDeaths;
    dom.timer.textContent = fmtTime(Game.elapsed);
    dom.progressFill.style.width = ((Game.index + 1) / LEVELS.length) * 100 + "%";
  }
  function showIntro(i, def) {
    dom.introNum.textContent = `STAGE ${i + 1}`;
    dom.introName.textContent = def.name;
    dom.intro.classList.remove("show");
    void dom.intro.offsetWidth; // 애니메이션 재시작
    dom.intro.classList.add("show");
  }
  function showTaunt() {
    dom.taunt.textContent = TAUNTS[Math.floor(Math.random() * TAUNTS.length)];
    dom.taunt.classList.remove("show");
    void dom.taunt.offsetWidth;
    dom.taunt.classList.add("show");
  }

  // ---------------------------------------------------------------- 최고 기록
  function saveBest() {
    try {
      const prev = JSON.parse(localStorage.getItem("leveldevil.best") || "null");
      const cur = { deaths: Game.deaths, time: Game.elapsed };
      let best = cur;
      if (prev && (prev.deaths < cur.deaths || (prev.deaths === cur.deaths && prev.time < cur.time))) best = prev;
      localStorage.setItem("leveldevil.best", JSON.stringify(best));
      dom.winBest.textContent = `최고 기록 — 💀 ${best.deaths} · ${fmtTime(best.time)}`;
    } catch (e) {
      dom.winBest.textContent = "";
    }
  }

  // ---------------------------------------------------------------- 시작 / 재시작
  function startGame() {
    Sound.init();
    Game.deaths = 0;
    Game.elapsed = 0;
    dom.title.classList.add("hidden");
    dom.win.classList.add("hidden");
    dom.hud.classList.remove("hidden");
    loadLevel(0, true);
  }

  function setPause(p) {
    if (Game.state !== "playing") return;
    Game.paused = p;
    dom.pausescreen.classList.toggle("hidden", !p);
  }

  dom.startBtn.addEventListener("click", startGame);
  dom.againBtn.addEventListener("click", startGame);
  dom.resumeBtn.addEventListener("click", () => setPause(false));
  dom.restartLvlBtn.addEventListener("click", () => { setPause(false); loadLevel(Game.index, false); });
  dom.pauseBtn.addEventListener("click", () => setPause(!Game.paused));
  window.addEventListener("keydown", (e) => {
    if (Game.state === "title" && (e.code === "Space" || e.code === "Enter" || e.code === "ArrowUp")) startGame();
    if (Game.state === "win" && e.code === "Enter") startGame();
    if ((e.code === "Escape" || e.code === "KeyP") && Game.state === "playing") setPause(!Game.paused);
  });
  dom.muteBtn.addEventListener("click", () => {
    const m = Sound.toggle();
    dom.muteBtn.textContent = m ? "🔇" : "🔊";
  });

  // ---------------------------------------------------------------- 화면 맞춤
  // 논리 좌표는 1280x720이지만, 백버퍼는 기기 픽셀 밀도(dpr)에 맞춰 키워
  // 네이티브 해상도로 선명하게 그린다.
  let viewScale = 1;
  function resize() {
    const aspect = VW / VH;
    let w = window.innerWidth, h = window.innerHeight;
    if (w / h > aspect) w = h * aspect;
    else h = w / aspect;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = Math.round(w) + "px";
    canvas.style.height = Math.round(h) + "px";
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    viewScale = canvas.width / VW;
  }
  window.addEventListener("resize", resize);
  resize();

  initBackground();
  requestAnimationFrame(frame);
})();
