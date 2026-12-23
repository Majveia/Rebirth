// A ringed giant, painted once into one square: rgb (√) its cloud tops over half a turn of longitude (repeated) and latitude;
// alpha its rings over radius: how opaque (lower half), how pale (upper half).
export const GIANT_PAINT = /* glsl */`
const vec4 STORMS[9] = vec4[9](vec4(0.385,-0.300,0.120,5.0), vec4(1.005,-0.330,0.040,3.4), vec4(3.007,-0.290,0.034,3.2), vec4(1.535,0.460,0.060,-4.0), vec4(2.577,0.440,0.036,-3.2), vec4(0.685,0.520,0.030,-3.0), vec4(1.985,-0.620,0.052,3.6), vec4(0.085,-0.680,0.036,3.0), vec4(1.335,0.100,0.030,2.6));   // longitude, latitude, size, spin
void main(){ vec2 u = vec2(vUV.x*PI, (vUV.y-.5)*PI); float best = 9., pick = 0., turn = 0.;
  for (int i=0;i<9;i++){ vec4 s = STORMS[i]; vec2 a = vec2(s.z*1.75/max(cos(s.y), .3), s.z), e = vec2(mod(u.x-s.x+PI*.5, PI)-PI*.5, u.y-s.y)/a; float r = length(e); if (r < best){ best = r; pick = float(i); turn = atan(e.y, e.x); } u += (rot2(s.w*exp(-r*r*.8))*e-e)*a; }
  // shear: long eddies that carry shorter ones, wrapped around the axis
  vec3 C = vec3(cos(2.*u.x), sin(2.*u.x), 0.), Y = vec3(0., 0., u.y);
  vec3 a1 = vn3(C*.9+Y*4.6), a2 = vn3(C*1.9+Y*11.+a1*1.2+7.), a3 = vn3(C*4.3+Y*25.+a2*1.3+3.), a4 = vn3(C*9.5+Y*56.+a3*1.4+1.), a5 = vn3(C*21.+Y*120.+a4*1.3+5.), a6 = vn3(C*46.+Y*250.+a5*1.2+9.);
  float y = u.y+.034*a1.x+.024*a2.y+.016*a3.x+.009*a4.y+.0045*a5.x+.002*a6.y, t = .5+.30*sin(y*13.+.8)+.20*sin(y*24.+2.1+a1.z)+.12*sin(y*43.+.3)+.08*sin(y*81.+a2.z*2.);
  vec3 c = mix(vec3(.36,.15,.09), vec3(.78,.47,.26), smoothstep(.05, .42, t)); c = mix(c, vec3(.96,.81,.60), smoothstep(.40, .72, t)); c = mix(c, vec3(1.,.95,.87), smoothstep(.74, .98, t));
  c *= 1.+.12*a3.z+.17*a4.z+.13*a5.z+.08*a6.z; c = mix(c, vec3(.40,.43,.50)*(.75+.4*t), smoothstep(.80, 1.35, abs(y)));
  float sp = .5+.5*sin(7.*log(best+.10)+turn+a3.x*2.5); vec3 tint = pick < .5 ? vec3(.80,.29,.15) : mod(pick, 3.) < .5 ? vec3(.34,.16,.11) : vec3(1.,.93,.82);
  c = mix(c, tint*(.74+.42*sp), smoothstep(1.08, .70, best)*.92); c = mix(c, vec3(1.,.93,.80), smoothstep(.26, .0, abs(best-1.16))*(pick < .5 ? .75 : .35)*(.6+.8*a4.x));
  // some forty ringlets, none like its neighbour, and true gaps between them
  float x = vUV.x, ring = 0., pale = .5; for (int i=0;i<46;i++){ vec3 h = vec3(pcg3(uvec3(i, 9, 77)))*U2F; float m = (float(i)+.12+.76*h.x)/46., w = mix(.0024, .0150, h.y*h.y), k = smoothstep(w, w*.78, abs(x-m)); if (k*h.z >= ring*.5 && k > 0.){ ring = max(ring, k*mix(.30, 1., h.z)); pale = fract(h.z*7.7); } }
  ring = max(ring, .30*smoothstep(.17, .20, x)*smoothstep(.565, .55, x)); ring *= x < .155 ? .34 : x < .575 ? 1. : x < .640 ? .05 : x < .935 ? .80 : 0.; ring = max(ring, .7*smoothstep(.0042, .0028, abs(x-.972))); ring *= smoothstep(.0022, .0040, abs(x-.872));
  o = vec4(sqrt(saturate(c)), vUV.y < .5 ? ring*smoothstep(0., .02, x) : pale); }`;
