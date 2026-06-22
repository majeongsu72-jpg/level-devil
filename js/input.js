// 키보드 + 터치 입력. 점프/리스타트는 "눌린 순간"을 따로 잡아 버퍼링에 쓴다.
const Input = (() => {
  const down = new Set();
  let jumpEdge = false;
  let restartEdge = false;

  const LEFT = ["ArrowLeft", "KeyA"];
  const RIGHT = ["ArrowRight", "KeyD"];
  const JUMP = ["ArrowUp", "KeyW", "Space"];
  const RESTART = ["KeyR"];
  const handled = new Set([...LEFT, ...RIGHT, ...JUMP, ...RESTART]);

  function anyDown(codes) {
    for (const c of codes) if (down.has(c)) return true;
    return false;
  }

  window.addEventListener("keydown", (e) => {
    if (handled.has(e.code)) e.preventDefault();
    if (down.has(e.code)) return; // 오토리핏 무시
    down.add(e.code);
    if (JUMP.includes(e.code)) jumpEdge = true;
    if (RESTART.includes(e.code)) restartEdge = true;
  });
  window.addEventListener("keyup", (e) => down.delete(e.code));
  window.addEventListener("blur", () => down.clear());

  // 가상 키를 누르고 떼는 헬퍼(터치 버튼용).
  function press(code, on) {
    if (on) {
      if (!down.has(code) && JUMP.includes(code)) jumpEdge = true;
      down.add(code);
    } else {
      down.delete(code);
    }
  }

  function bindButton(id, code) {
    const el = document.getElementById(id);
    if (!el) return;
    const set = (on) => (e) => {
      e.preventDefault();
      press(code, on);
      el.classList.toggle("active", on);
    };
    el.addEventListener("touchstart", set(true), { passive: false });
    el.addEventListener("touchend", set(false), { passive: false });
    el.addEventListener("touchcancel", set(false), { passive: false });
    el.addEventListener("mousedown", set(true));
    window.addEventListener("mouseup", set(false));
  }

  window.addEventListener("DOMContentLoaded", () => {
    bindButton("btnLeft", "ArrowLeft");
    bindButton("btnRight", "ArrowRight");
    bindButton("btnJump", "Space");
  });

  return {
    get left() { return anyDown(LEFT); },
    get right() { return anyDown(RIGHT); },
    get jumpHeld() { return anyDown(JUMP); },
    pollJump() { const v = jumpEdge; jumpEdge = false; return v; },
    pollRestart() { const v = restartEdge; restartEdge = false; return v; },
    reset() { down.clear(); jumpEdge = false; restartEdge = false; },
  };
})();
