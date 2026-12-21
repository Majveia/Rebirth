// Hold still in photo mode and the light settles: progressive path tracing. (base: off; owned by the light builder)
export class PathTracePass {
  constructor(engine) { this.engine = engine; this.active = false; this.samples = 0; }
  resize(w, h) {}
  render(t) { return false; }  // true = it replaced the lighting pass this frame
}
