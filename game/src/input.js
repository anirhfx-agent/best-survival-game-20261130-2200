// Emberfall Isle — input.js
// Keyboard + mouse, with a keyboard-only fallback for every action:
//   WASD / arrows — move        E or Space (hold) — gather / chop / mine
//   F — eat a berry             B — build campfire    N — build shelter
//   G — feed the fire wood      T — craft a torch   U — upgrade to bonfire
//   X or left click near a wolf — drive it off
//   P or Esc — pause            R — restart           Enter — start
// Clicking a resource within reach gathers it; HUD buttons are clickable too.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    mx: 0,
    my: 0,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: false, // consumed by the game loop once per frame
    interactHeld: false,
    justPressed: new Set(), // edge-triggered keys, consumed once per frame
  };

  const keyName = (e) => e.key.length === 1 ? e.key.toLowerCase() : e.key;

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) state.justPressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    keys.clear();
    state.mouseDown = false;
  });

  const toGameCoords = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toGameCoords(e);
    state.mouseX = p.x;
    state.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGameCoords(e);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseDown = true;
    state.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    state.mouseDown = false;
  });

  // Reads the current frame's intent and clears edge-triggered state.
  state.poll = () => {
    let mx = 0;
    let my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    state.mx = mx;
    state.my = my;
    state.interactHeld = keys.has('e') || keys.has(' ') || state.mouseDown;
    const out = {
      mx,
      my,
      interact: state.interactHeld,
      attack: state.justPressed.has('x') || state.clicked,
      clicked: state.clicked,
      eat: state.justPressed.has('f'),
      buildFire: state.justPressed.has('b'),
      buildShelter: state.justPressed.has('n'),
      feedFire: state.justPressed.has('g'),
      craftTorch: state.justPressed.has('t'),
      upgradeFire: state.justPressed.has('u'),
      pause: state.justPressed.has('p') || state.justPressed.has('escape'),
      restart: state.justPressed.has('r'),
      start: state.justPressed.has('enter') || state.clicked,
    };
    state.justPressed.clear();
    state.clicked = false;
    return out;
  };

  return state;
}
