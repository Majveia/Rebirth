// Volumetric clouds. Realms opt in with realm.clouds = {...}. (base: off; owned by the sky builder)
export class CloudPass {
  constructor(engine) { this.engine = engine; this.enabled = false; }
  setRealm(realm) {}
  resize(w, h) {}
  render(t) {}                 // composites over t.hdr after the background sky, before water
}
