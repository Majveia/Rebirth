// How a realm shapes its own light: stained glass that colours the sun, walls that glow, vaults that shine back in polished floors.
// realm.roomGLSL may define any of these four (say which with a #define); realm.shaftGLSL is the short form for shaftTint alone.
//   #define ROOM_TINT   vec3 shaftTint(vec3 P)                                   colour of the sun at P
//   #define ROOM_IRR    vec3 roomIrr(vec3 sky, vec3 P, vec3 N)                   soft light arriving at a surface (irradiance / PI). sky = what the open sky would give
//   #define ROOM_SPEC   vec3 roomSpec(vec3 sky, vec3 P, vec3 R, float rough)     what a reflection sees where the screen has no answer
//   #define ROOM_AIR    vec3 roomAir(vec3 amb, vec3 P)                           soft light on the mist at P. amb = what the open sky would give
//   realm.roomUniforms = { name: { value } }                                    whatever these four read (textures, numbers)
export const room = { glsl: '', uniforms: {} };
export const ROOM_GLSL = () => /* glsl */`
#ifndef ROOM_ONCE
#define ROOM_ONCE
${room.glsl}
#ifndef ROOM_TINT
vec3 shaftTint(vec3 P){ return vec3(1); }
#endif
#ifndef ROOM_IRR
vec3 roomIrr(vec3 sky, vec3 P, vec3 N){ return sky; }
#endif
#ifndef ROOM_SPEC
vec3 roomSpec(vec3 sky, vec3 P, vec3 R, float rough){ return sky; }
#endif
#ifndef ROOM_AIR
vec3 roomAir(vec3 amb, vec3 P){ return amb; }
#endif
#endif
`;
/** called before anything of the realm is compiled */
export function setRoom(realm) { room.uniforms = realm.roomUniforms || {}; room.glsl = realm.roomGLSL || (realm.shaftGLSL ? '#define ROOM_TINT\n' + realm.shaftGLSL : ''); }
