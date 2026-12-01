// Emberwood Survival — keyboard + mouse. One shared state object; the game
// reads it, the screenshots never need it.
export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    interact: false, attackPressed: false,
    mouseX: 0, mouseY: 0, aimAngle: 0,
    buildMenu: false, craftKey: null, eatPressed: false, mutePressed: false,
  };
  const keys = {};
  const setDir = () => {
    input.up = keys['KeyW'] || keys['ArrowUp'] || false;
    input.down = keys['KeyS'] || keys['ArrowDown'] || false;
    input.left = keys['KeyA'] || keys['ArrowLeft'] || false;
    input.right = keys['KeyD'] || keys['ArrowRight'] || false;
    input.interact = keys['KeyE'] || false;
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.code] = true; setDir();
    if (e.code === 'Space') { input.attackPressed = true; e.preventDefault(); }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyB') input.buildMenu = !input.buildMenu;
    if (e.code === 'KeyQ') input.eatPressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) input.craftKey = e.code.slice(-1);
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; setDir(); });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left; input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left; input.mouseY = e.clientY - r.top;
    input.attackPressed = true;
  });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; setDir(); });
  return input;
}
