// What glass and shutter do: depth of field, motion blur, anamorphic flares. Runs on the anti-aliased HDR image. (base: pass-through; owned by the picture builder)
export class LensPass {
  constructor(engine) { this.engine = engine; this.focus = { distance: 0, aperture: 0, blades: 9 }; } // aperture 0 = off. cinema and photo mode drive it
  resize(W, H) {}
  render(src, t) { return src; }
}
