// Takes the camera when a story must be told, and gives it back without a cut. (base API; owned by the cinema builder)
export class Director {
  constructor(ctx) { this.ctx = ctx; this.active = null; }
  /** ids: 'prologue', 'dive', 'finale'. resolves when control returns to the player. skippable */
  async play(id, opts) {}
  skip() {}
  update(dt) {}
}
