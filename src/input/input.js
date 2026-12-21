// Intent, not keys. (base; owned by the controls builder)
export class Input {
  constructor(el) { this.el = el; this.move = { x: 0, y: 0 }; this.look = { x: 0, y: 0 }; this.jump = false; this.jumpPressed = false; this.surge = false; this.dive = false; this.callPressed = false; this.keys = new Set(); this.wheel = 0;
    const d = e => { if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space') this.jumpPressed = true; if (e.code === 'KeyE') this.callPressed = true; }, u = e => this.keys.delete(e.code); addEventListener('keydown', d); addEventListener('keyup', u);
    el.addEventListener('click', () => el.requestPointerLock?.()?.catch?.(() => {})); addEventListener('mousemove', e => { if (document.pointerLockElement === el) { this.look.x += e.movementX * .0022; this.look.y += e.movementY * .0022; } }); }
  poll() { const k = c => this.keys.has(c) ? 1 : 0; this.move.x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'); this.move.y = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'); this.jump = !!k('Space'); this.surge = !!(k('ShiftLeft') || k('ShiftRight')); this.dive = !!(k('KeyC') || k('ControlLeft')); }
  endFrame() { this.look.x = this.look.y = 0; this.jumpPressed = this.callPressed = false; this.wheel = 0; }
}
