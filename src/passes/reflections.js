// Reflections beyond the sky cube: screen space first, then rays through the solid world. (base: off; owned by the light builder)
export class ReflectionPass {
  constructor(engine) { this.engine = engine; this.enabled = false; this.texture = null; } // rgb radiance, a confidence. lighting mixes it over tEnv
  resize(w, h) {}
  render(t) {}
}
