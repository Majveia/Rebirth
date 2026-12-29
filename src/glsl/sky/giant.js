// A ringed giant, painted once into one square: rgb (√) its cloud tops over half a turn of longitude (repeated) and latitude;
// alpha its rings over radius: how opaque (lower half), how pale (upper half).
export const GIANT_PAINT = /* glsl */`
const vec4 STORMS[9] = vec4[9](vec4(0.348,0.360,0.056,3.2), vec4(0.008,0.300,0.020,2.6), vec4(0.647,0.330,0.016,2.4), vec4(0.174,0.620,0.026,-3.0), vec4(0.613,0.600,0.018,-2.6), vec4(2.829,-0.420,0.020,2.4), vec4(0.002,-0.600,0.028,-3.0), vec4(0.745,0.120,0.014,2.4), vec4(0.179,0.130,0.013,-2.2));   // longitude, latitude, size, spin
void main(){ vec2 u = vec2(vUV.x*PI, (vUV.y-.5)*PI); float best = 9., pick = 0., turn = 0.;
  for (int i=0;i<9;i++){ vec4 s = STORMS[i]; vec2 a = vec2(s.z*2.1/max(cos(s.y), .3), s.z), e = vec2(mod(u.x-s.x+PI*.5, PI)-PI*.5, u.y-s.y)/a; float r = length(e); if (r < best){ best = r; pick = float(i); turn = atan(e.y, e.x); } u += (rot2(s.w*exp(-r*r*.8))*e-e)*a; }
  // shear: long eddies that carry shorter ones, wrapped around the axis
  vec3 C = vec3(cos(2.*u.x), sin(2.*u.x), 0.), Y = vec3(0., 0., u.y);
  vec3 a1 = vn3(C*.9+Y*4.6), a2 = vn3(C*1.9+Y*12.+a1*1.2+7.), a3 = vn3(C*4.3+Y*29.+a2*1.3+3.), a4 = vn3(C*9.5+Y*70.+a3*1.4+1.), a5 = vn3(C*21.+Y*150.+a4*1.3+5.), a6 = vn3(C*46.+Y*310.+a5*1.2+9.);
  // jets: broad zones, then belts within belts, down to threads. Their edges curl
  float y = u.y+.020*a1.x+.013*a2.y+.0085*a3.x+.0050*a4.y+.0026*a5.x+.0012*a6.y, t = .5+.24*sin(y*11.+.8)+.17*sin(y*23.+2.1+a1.z*.8)+.13*sin(y*47.+.3+a2.z)+.10*sin(y*91.+a3.z*1.2)+.07*sin(y*173.+a3.x*1.6)+.045*sin(y*331.+a4.z*2.);
  vec3 c = mix(vec3(.40,.17,.10), vec3(.76,.46,.27), smoothstep(.10, .42, t)); c = mix(c, vec3(.93,.77,.57), smoothstep(.38, .66, t)); c = mix(c, vec3(1.,.94,.85), smoothstep(.68, .96, t));
  c *= 1.+.10*a3.z+.14*a4.z+.12*a5.z+.08*a6.z; c = mix(c, vec3(.44,.46,.52)*(.72+.42*t), smoothstep(.78, 1.30, abs(y)));
  float sp = .5+.5*sin(6.*log(best+.10)+turn+a3.x*2.); vec3 tint = pick < .5 ? vec3(.72,.27,.15) : mod(pick, 3.) < .5 ? vec3(.38,.19,.13) : vec3(1.,.93,.82);
  c = mix(c, tint*(.76+.36*sp), smoothstep(1.05, .62, best)*.86); c = mix(c, vec3(1.,.93,.80), smoothstep(.30, .0, abs(best-1.18))*(pick < .5 ? .60 : .22)*(.6+.8*a4.x));
  // some forty ringlets, none like its neighbour, and true gaps between them
  float x = vUV.x, ring = 0., pale = .5; for (int i=0;i<46;i++){ vec3 h = vec3(pcg3(uvec3(i, 9, 77)))*U2F; float m = (float(i)+.12+.76*h.x)/46., w = mix(.0024, .0150, h.y*h.y), k = smoothstep(w, w*.78, abs(x-m)); if (k*h.z >= ring*.5 && k > 0.){ ring = max(ring, k*mix(.30, 1., h.z)); pale = fract(h.z*7.7); } }
  ring = max(ring, .30*smoothstep(.17, .20, x)*smoothstep(.565, .55, x)); ring *= x < .155 ? .34 : x < .575 ? 1. : x < .640 ? .05 : x < .935 ? .80 : 0.; ring = max(ring, .7*smoothstep(.0042, .0028, abs(x-.972))); ring *= smoothstep(.0022, .0040, abs(x-.872));
  o = vec4(sqrt(saturate(c)), vUV.y < .5 ? ring*smoothstep(0., .02, x) : pale); }`;
