// Everything 2D: title, whispers of guidance, subtitles, menu, touch glyphs. (base API; owned by the interface builder)
export class UI {
  constructor(root, ctx) { this.root = root; this.ctx = ctx; }
  /** resolves on the first click / tap / key: the moment sound may start */
  async gate() { return new Promise(r => { const go = () => { removeEventListener('pointerup', go); removeEventListener('keydown', go); r(); }; addEventListener('pointerup', go); addEventListener('keydown', go); }); }
  subtitle(text, seconds) {}
  hint(id) {}               // 'move','jump','glide','surge','call','dive' — shown once, fades when done
  realmTitle(name, title) {}
  fade(to, seconds, color) {}
  update(dt) {}
}
