// Things that hang in the sky. All return light to be added behind the air; a = how much of what is behind them they hide.
export const SKY_BODIES = /* glsl */`
// d = where, R = angular radius, s = sun, px = radians per pixel
vec4 skMoon(vec3 rd, vec3 d, float R, vec3 s, float seed, float px){ float c = dot(rd, d); vec3 v = (rd-d*c)/R; float r = length(v), w = px/R; if (c < 0. || r > 1.+w*2.) return vec4(0);
  float z = sqrt(max(1.-r*r, 0.)); vec3 n = normalize(v-d*z), q = n*2.1+seed; float m = fbm(q+.6*fbm(q*1.7, 3), 5), k = fbm(q*4.3+m, 4); vec3 cr = worley(n.xy*5.+n.z*3.+seed); float pit = smoothstep(.34, .26, cr.x)*step(.45, cr.z);
  float l = dot(n, s), g = l+(k*.16+pit*(cr.x*3.-.8)*.30)*(1.-l*l); return vec4(vec3(.98,.95,.90)*(mix(.30, .62, smoothstep(-.22, .28, m))+.14*k+.10*pit)*smoothstep(0., .10, g)*1.5*max(g, 0.)/(max(g, 0.)+z*.8+.12), 1.)*smoothstep(1.+w, 1.-w, r); }

// the full moon, near and enormous (painted, see luna.js). d = where, R = angular radius
vec4 skLuna(vec3 rd, vec3 d, float R, float px){ float c = dot(rd, d); vec3 v = (rd-d*c)/R; float r = length(v), w = px/R; if (c < 0. || r > 1.+w*2.) return vec4(0); vec3 e = normalize(cross(d, vec3(0,1,0))), f = cross(e, d); vec2 q = rot2(-.32)*vec2(dot(v, e), dot(v, f));
  vec3 a = textureLod(tLuna, q*.4902+.5, max(log2(w*.4902*float(textureSize(tLuna, 0).x)), 0.)).rgb; return vec4(a*a*a*1.65*mix(.72, 1., sqrt(max(1.-r*r, 0.))), 1.)*smoothstep(1.+w, 1.-w, r); }   // a full moon is lit from behind you: flat, bright to the very edge. The third power keeps its seas dark in all that light

// rings at r planet radii through a footprint of foot radii: x how opaque, y how pale (painted, see giant.js)
vec2 skRing(float r, float foot){ float x = (r-1.24)/1.06; if (x <= 0. || x >= 1.) return vec2(0); float l = max(log2(foot*float(textureSize(tGiant, 0).x)/1.06), 0.); return vec2(textureLod(tGiant, vec2(x, .25), l).a, textureLod(tGiant, vec2(x, .75), l).a); }
// a ringed giant. ax = its axis. skBow: how deep the rings' shadow lies on its lit face here
float skBow = 0., skSink = 1.;   // skSink: how much of the globe the haze before it lets through
vec4 skGiant(vec3 rd, vec3 d, float R, vec3 ax, vec3 s, float px){ float D = 1./sin(R), b = dot(rd, d)*D, h2 = D*D-b*b, w = px*D; if (b < 0. || h2 > 5.6) return vec4(0); vec3 C = d*D; float h = sqrt(h2), t0 = 1e9, sa = dot(s, ax); vec4 P = vec4(0), O = vec4(0);
  if (h < 1.+w*2.){ t0 = b-sqrt(max(1.-h2, 0.)); vec3 n = normalize(rd*t0-C), e = normalize(cross(ax, vec3(.31,.12,.94))), f = cross(ax, e); float y = dot(n, ax), l = dot(n, s), mu = max(-dot(n, rd), .05), sb = -sign(sa)*.150, u = -y/sb; vec3 s2 = s-ax*(sa-sb);   // the rings' shadow falls as if the sun stood just on their other side: a dark bow across the lit face, where the true one would hide behind the ring
    vec3 c = textureLod(tGiant, vec2((atan(dot(n, f), dot(n, e))+uTime*.004)/PI, asin(clamp(y, -1., 1.))/PI+.5), max(log2(w*float(textureSize(tGiant, 0).x)/(PI*mu))-.5, 0.)).rgb; c *= c;
    c = mix(dot(c, vec3(.35,.45,.20))*vec3(1.,.80,.62), c, smoothstep(.0, .46, l));   // the storms die at the terminator
    float dim = u > 0. ? smoothstep(.08, .52, skRing(length(n+s2*u), w/abs(sb)+.02).x) : 0.; skBow = dim*smoothstep(-.02, .30, l); c *= smoothstep(-.12, .30, l)*pow(saturate((l+.12)/1.12), .95)*1.10*mix(vec3(1.,.50,.31), vec3(1), smoothstep(-.04, .40, l))*(1.-.96*dim)*(.60+.40*sqrt(mu));   // day ends slowly, as on every world with air: through gold and red-brown into a night that stays dark
    c += vec3(1.,.74,.52)*(.16*pow(1.-mu, 5.)*smoothstep(-.10, .5, l) + .30*exp(-sq((1.-h)/(.008+w*.8)))*smoothstep(-1.15, .10, l)*smoothstep(.30, -.10, l));   // a thread of lit air runs on round the night and thins out
    float disc = smoothstep(1.+w, 1.-w, h)*skSink; P = vec4(c, 1.)*disc; skBow *= disc; }
  float k = dot(rd, ax); if (abs(k) > 1e-4){ float t = dot(C, ax)/k; vec3 p = rd*t-C; float r = length(p); if (t > 0. && r > 1.23 && r < 2.31){ float v = dot(p, rd-ax*k)/(r*sqrt(max(1.-k*k, 1e-4))); vec2 a = skRing(r, w*sqrt(1.-v*v+v*v/(k*k)));
    if (a.x > .002){ float g = -dot(p, s), sh = g > 0. ? smoothstep(-.05-w, .09+w, length(p+s*g)-1.)*.95+.05 : 1., lit = k*sa < 0. ? 1. : .38*(1.-a.x*.6);   // the giant's shadow lies across them, but they go on through it, dark against the sky
      O = vec4(mix(vec3(.66,.47,.31), vec3(1.,.92,.78), a.y)*(.62+.5*a.y)*lit*sh, 1.)*a.x; if (t > t0) O *= 1.-P.a; else { P *= 1.-a.x; skBow *= 1.-a.x; } } } }
  return P+O; }

// The sun, and the moon that may stand before it. R = its radius, T = colour the air leaves it, m = centre of the moon, k = radius of the moon in solar radii (0: none, -1: none, and the sky around it is dark enough to let it blaze)
vec3 skSun(vec3 rd, vec3 s, float R, vec3 T, vec3 m, float k, float px){ float mu = dot(rd, s); if (mu < .7) return vec3(0); vec3 v = rd-s*mu; float r = length(v)/R, w = px/R, q = length(rd-m*dot(rd, m))/R, limb = sqrt(max(1.-r*r, 0.));
  float gone = k > 0. ? 1.-smoothstep(k-1., k+.6, length(s-m)/R) : 0., open = k > 0. ? smoothstep(k-w, k+w, q) : 1.; vec3 c = sqrt(max(T, T.r*vec3(1.,.80,.56)))*vec3(1., mix(.70, 1., limb), mix(.45, 1., limb))*(k < 0. ? mix(9., 260., smoothstep(.10, .92, limb)) : 260.)*smoothstep(1.+w*1.5, 1.-w*1.5, r);
  c += (1.-gone)*uSunColor*(k < 0. ? skBlaze(mu, R) : vec3(skHalo(mu, R)));
  if (gone > .001 && r > .9){ float a = atan(dot(v, normalize(vec3(-s.z, 0., s.x))), v.y), lr = log(max(r, 1.)); vec3 u = vec3(cos(a), sin(a), 0.); float n = fbm(vec3(u.xy*1.9, lr*.7+uTime*.01), 5), st = fbm(vec3(u.xy*13., lr*1.1-uTime*.012), 4);   // streamers drawn out by the field: long at the equator, brushes at the poles
    float reach = 1.5+1.3*sq(sin(a+.5))+2.6*max(n, 0.); c += gone*(vec3(1.,.90,.80)*(1.5*exp(-(r-1.)*7.)+.42*exp(-(r-1.)*2.6/reach)*(.65+1.1*n+.9*st)+.050/(r*r)) + vec3(1.,.16,.20)*3.*exp(-sq((r-1.02)/.022))*smoothstep(-.12, .5, st)); }
  return c*open; }
`;
