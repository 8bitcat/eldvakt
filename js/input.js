// ELDVAKT — styrning. Tangenter (WASD/pilar) flyttar figuren, klick eller mellanslag använder det man står vid.
// På pekskärm: dra med vänster tumme för att gå, knappen till höger för att använda.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.use = false;         // hålls nere
    this.eat = false;         // ett tryck
    this.stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 };
    this.touch = matchMedia('(pointer:coarse)').matches;
    const el = document.getElementById('stick'), knob = el.firstElementChild;
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      this.keys.add(e.code);
      if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) this.tap = true;
      if (e.code === 'KeyF') this.eat = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.use = false; });

    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { if (e.button === 0) { this.use = true; this.tap = true; } return; }
      if (this.stick.id === null && e.clientX < innerWidth * 0.55) {
        this.stick.id = e.pointerId; this.stick.ox = e.clientX; this.stick.oy = e.clientY;
        el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; el.classList.add('on');
        knob.style.transform = 'translate(-50%,-50%)';
      }
    });
    addEventListener('pointermove', e => {
      if (e.pointerId !== this.stick.id) return;
      let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
      const d = Math.hypot(dx, dy), max = 56;
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.stick.x = dx / max; this.stick.z = dy / max;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const up = e => {
      if (e.pointerType === 'mouse') { this.use = false; return; }
      if (e.pointerId === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.z = 0; el.classList.remove('on'); }
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('contextmenu', e => e.preventDefault());

    const bu = document.getElementById('btnUse'), be = document.getElementById('btnEat');
    bu.addEventListener('pointerdown', e => { e.preventDefault(); this.btnUse = true; this.tap = true; });
    const off = () => { this.btnUse = false; };
    bu.addEventListener('pointerup', off); bu.addEventListener('pointercancel', off); bu.addEventListener('pointerleave', off);
    be.addEventListener('pointerdown', e => { e.preventDefault(); this.eat = true; });
  }
  axis() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (!x && !z) { x = this.stick.x; z = this.stick.z; if (Math.hypot(x, z) < 0.18) x = z = 0; }
    const d = Math.hypot(x, z);
    if (d > 1) { x /= d; z /= d; }
    return { x, z };
  }
  using() { const t = this.tap; this.tap = false; return t || this.use || this.btnUse || this.keys.has('Space') || this.keys.has('KeyE') || this.keys.has('Enter'); }
  takeEat() { const e = this.eat; this.eat = false; return e; }
}
