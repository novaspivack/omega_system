// Scenes composed on the fly. The game master describes a place as data (ground,
// walls, sky, light, things) and this turns it into a ray-marched shader. Only
// numbers, colours and names from the tables below ever reach the shader source.

import { airGLSL } from './air.js';
import { figure, LOOKS, measure, posed, scaleOf, solve, upright } from './body.js';

const F = (x) => { const s = String(Math.round((Number.isFinite(+x) ? +x : 0) * 1e4) / 1e4); const f = /[.e]/.test(s) ? s : `${s}.`; return f[0] === '-' ? `(${f})` : f; };
const V = (a) => `vec3(${a.map(F).join(',')})`;
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' && typeof v !== 'boolean' ? Math.min(hi, Math.max(lo, +v)) : d);
const vec = (v, lo, hi, d) => (Array.isArray(v) ? d.map((x, i) => num(v[i], lo, hi, x)) : [...d]);
const word = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const COLORS = { white: 'e8e8e4', black: '0b0b0d', grey: '7c7f82', gray: '7c7f82', red: 'b3261e', orange: 'd9782d', yellow: 'd8b63c', green: '4c7a45', teal: '2f8f8a', cyan: '6fd6e8', blue: '3565b0', purple: '6d4aa0', violet: '7a55c8', pink: 'c98a9a', brown: '6b4a30', tan: 'b59a72', gold: 'c79a3a', silver: 'b4b8bc' };
function color(v, d) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v ?? '').trim()) || /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(v ?? '').trim());
  const h = m ? (m[3] ? m.slice(1, 4).map((c) => c + c).join('') : m[1]) : COLORS[word(v)]; if (!h) return d;
  return [0, 2, 4].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.5));
}
const pick = (table, v, d) => { const w = word(v); if (!w) return d; if (w in table) return w; const k = Object.keys(table); return k.find((x) => w.includes(x)) || k.find((x) => w.length > 2 && x.startsWith(w)) || d; };

// name: [kind, default colour]
const MATS = {
  plain: [0, '8c8a84'], plaster: [0, 'b7b2a4'], plastic: [0, '9a9c98'], cloth: [11, '6e6a60'], fabric: [11, '6e6a60'], metal: [1, '8f9498'], steel: [1, '8f9498'], aluminium: [1, 'b4b8bc'], painted: [2, '6f7a70'],
  rust: [3, '7a4526'], concrete: [4, '85837c'], rock: [5, '5f5a53'], stone: [5, '77726a'], basalt: [5, '3a393b'], coral: [5, 'a8655c'], dirt: [6, '6a5440'], sand: [6, 'b0936a'], dust: [6, '7d7b77'], regolith: [6, '7d7b77'], ash: [6, '55524f'], mud: [6, '4a3c2c'], gravel: [5, '6e6a63'], seabed: [6, '6f7468'],
  wood: [7, '7a5636'], glass: [8, 'a9c8cc'], skin: [9, '8b8a80'], flesh: [9, '9a5a50'], organic: [9, '5a5648'], slime: [9, '5c7440'], bone: [10, 'c9bfa4'], ice: [12, '9fc4d6'], water: [13, '16323c'], ocean: [13, '10242e'], hull: [14, '6c7276'], glyphs: [15, '5a5a5e'], carved: [15, '6f6a60'], screen: [16, '0a1412'], display: [16, '0a1412'],
  windows: [17, '4c4f52'], light: [18, 'ffffff'], glow: [18, 'ffffff'], gold: [19, 'c79a3a'], black: [20, '0b0b0d'], obsidian: [20, '0d0d12'], tile: [21, 'b9bbb4'], grass: [22, '4d5b31'], leaf: [22, '3f5a2e'], moss: [22, '475a2c'], forest: [22, '2f4326'], snow: [23, 'dfe6ea'], lava: [24, '2a1712'], crystal: [25, '8fd0dc'], asphalt: [4, '3a3a3c'], waterfall: [26, '7fa6b4'], falls: [26, '7fa6b4'], biolume: [27, '16302e'], glowmoss: [27, '1b3524'], hologram: [32, '9fb0b4'], holographic: [32, '9fb0b4'], ghost: [32, '9fb0b4'], universe: [33, '7a86c8'], cosmos: [33, '7a86c8'], galaxy: [33, '7a86c8'], iridescent: [28, '8a8f9a'], pearl: [28, 'b9b6bd'], shell: [28, '9a8f8c'], scales: [29, '5d5648'], chitin: [31, '5a4330'], carapace: [31, '5a4330'], lattice: [30, '3a1f6a'], living: [30, '3a1f6a'], paper: [0, 'd8cfb6'], liquid: [13, '16323c'],
};
export const ROLES = { guard: 1, soldier: 1, scientist: 2, doctor: 2, worker: 3, engineer: 3, cook: 4, officer: 5, pilot: 5, captain: 5, cleaner: 6, crew: 6, sailor: 6, suit: 7, agent: 7, child: 8, civilian: 9, man: 9, woman: 9, prisoner: 3, robe: 9 };
const POSES = { stand: 0, walk: 1, raise: 2, wave: 2, carry: 3, down: 4, lie: 4, sit: 5, seat: 5 };
const BEINGS = { grey: 0, gray: 0, tall: 1, nordic: 3, mantid: 2, mantis: 2, insect: 2, hybrid: 3, human: 3, luminous: 4, light: 4, shadow: 5 };
const BPOSE = { stand: 0, sit: 1, raise: 2, wave: 2, glass: 2 };
const CRAFTS = { saucer: 0, disc: 0, triangle: 1, tictac: 2, orb: 3, bell: 4, cigar: 5, cylinder: 5, egg: 6, shard: 7 };
const CRAFT_BOX = [[5.4, 1.6, 5.4], [3, 0.6, 2.6], [4.4, 1.45, 1.45], [3.5, 3.5, 3.5], [2.8, 3.1, 2.8], [8.4, 1.2, 1.2], [2.9, 1.9, 1.9], [2, 4.7, 1.6]];

const LIB = {
  arm: `vec2 arm(vec3 p){vec3 a=vec3(0,2.6,0),b=vec3(.1,1.9,.2),c=vec3(-.45,1.15,.1),e=vec3(0,.42,0);float d=cyl(p-vec3(0,2.52,0),.2,.08);d=min(d,cap(p,a,b,.09));d=min(d,cap(p,b,c,.07));d=min(d,cap(p,c,e,.05));d=min(d,length(p-b)-.13);d=min(d,length(p-c)-.11);d=min(d,length(p-e)-.075);d=min(d,cap(p,e,vec3(0,.02,0),.012));d=min(d,cap(p,e,vec3(.12,.12,.05),.016));d=min(d,cap(p,e,vec3(-.11,.14,-.05),.016));float l=length(p-vec3(-.3,.98,.02))-.07;return l<d?vec2(l,3.):vec2(d,0.);}`,
  rift: `vec2 rift(vec3 p,float o){vec3 q=p-vec3(0,1.95,0);float l=length(q.xy),a=atan(q.y,q.x);float d=length(vec2(l-1.65,q.z))-.2;d=min(d,box(vec3((abs(fract(a*1.2732)-.5)-.0)*.9,l-1.72,q.z),vec3(.1,.22,.3))*.6);d=min(d,box(p-vec3(0,.12,0),vec3(1.5,.12,.65)));if(o<.5)return vec2(d,0.);float s=max(l-1.56,abs(q.z-.05*sin(l*7.-uT*2.))-.02)*.7;return s<d?vec2(s,1.):vec2(d,0.);}`,
  mother: `vec2 mother(vec3 p){float t=max(abs(p.x)*.866+p.z*.5,-p.z);float d=max(t-40.,abs(p.y-11.)-2.2);d=min(d,max(t-29.,abs(p.y-14.5)-2.));d=min(d,max(t-13.,abs(p.y-18.)-2.6));d=min(d,max(t-35.,abs(p.y-8.4)-1.));float l=length(p.xz);d=max(d,-max(l-13.,abs(p.y-6.)-4.6));d=min(d,max(abs(l-15.)-1.6,abs(p.y-7.6)-1.6));vec2 g=abs(fract(p.xz/6.)-.5);d+=.35*step(.44,max(g.x,g.y))*step(p.y,9.);float k=0.;if(abs(p.y-11.)<.5&&t>39.&&fract((p.x+p.z)*.16)>.55)k=3.;if(p.y<8.&&abs(l-15.)<.7&&fract(atan(p.z,p.x)*2.86)>.4)k=3.;if(abs(p.y-14.7)<.4&&t>28.&&fract((p.x-p.z)*.33)>.6)k=3.;return vec2(d*.75,k);}`,
  taper: `float taper(vec3 q,vec3 b,float k,float rd){float s=mix(1.,k,clamp((q.y+b.y)/(2.*b.y),0.,1.));vec2 h=b.xz*s;float d=rd>.5?(length(q.xz/h)-1.)*min(h.x,h.y):max(abs(q.x)-h.x,abs(q.z)-h.y);return max(d*.8,abs(q.y)-b.y);}`,
  ecyl: `float ecyl(vec3 q,vec3 b){float d=(length(q.xz/b.xz)-1.)*min(b.x,b.z);vec2 w=vec2(d,abs(q.y)-b.y);return min(max(w.x,w.y),0.)+length(max(w,0.));}`,
  car: `vec2 car(vec3 p,float big){float d;if(big<.5){d=box(p-vec3(0,.62,0),vec3(.86,.26,2.05))-.08;d=smin(d,box(p-vec3(0,1.1,.25),vec3(.62,.24,1.))-.1,.12);}else{d=box(p-vec3(0,1.7,.9),vec3(1.15,1.05,2.4))-.03;d=min(d,box(p-vec3(0,1.3,-2.2),vec3(1.05,.75,.6))-.1);}
 vec3 w=vec3(abs(p.x)-(big<.5?.84:1.05),p.y-(big<.5?.34:.45),abs(p.z)-(big<.5?1.3:2.));float wh=cyl(w.yxz,big<.5?.33:.44,.11);if(wh<d)return vec2(wh,1.);float k=0.;if(big<.5){if(p.y>.98&&p.y<1.3)k=2.;if(p.z<-1.9&&length(vec2(abs(p.x)-.62,p.y-.62))<.16)k=3.;}else{if(p.z<-2.6&&p.y>1.35&&p.y<1.9&&abs(p.x)<.92)k=2.;if(p.z<-2.6&&length(vec2(abs(p.x)-.8,p.y-.85))<.17)k=3.;}return vec2(d,k);}`,
  tree: `vec2 tree(vec3 p){float d=cap(p,vec3(0),vec3(.12,2.6,.05),.17-.03*p.y)*.9;d=min(d,cap(p,vec3(.08,1.7,0),vec3(.9,2.9,.3),.06));d=min(d,cap(p,vec3(.08,1.9,0),vec3(-.8,3.,-.3),.06));float l=smin(ell(p-vec3(.1,3.7,0),vec3(1.3,1.1,1.3)),smin(ell(p-vec3(1.,3.1,.3),vec3(.9,.7,.9)),ell(p-vec3(-.9,3.2,-.3),vec3(.9,.7,.9)),.4),.4);l=(l+.55*(n3(p*3.1)-.4)+.2*(n3(p*8.)-.5))*.55;return l<d?vec2(l,1.):vec2(d,0.);}`,
  plane: `vec2 plane(vec3 p){vec3 a=vec3(abs(p.x),p.yz);float d=ell(p-vec3(0,2.,0),vec3(.95,.95,9.));float z=a.z-.5-a.x*.45;d=smin(d,max(box(vec3(a.x-3.9,p.y-1.9,z),vec3(4.,.06,1.5-.16*a.x))*.7,a.x-8.),.3);z=a.z-7.-a.x*.5;d=min(d,box(vec3(a.x-1.6,p.y-2.4,z),vec3(1.7,.05,.6))*.8);d=min(d,box(vec3(p.x,p.y-3.4,p.z-7.2-(p.y-2.4)*.5),vec3(.06,1.4,.8))*.8);float e=min(cap(a,vec3(2.6,1.45,-.6),vec3(2.6,1.45,1.6),.42),cap(a,vec3(5.2,1.5,.9),vec3(5.2,1.5,2.6),.36));float k=0.;if(e<d){d=e;k=a.z<0.&&a.x<4.||a.z<1.2&&a.x>4.?1.:0.;}if(k<.5&&p.z<-6.3&&p.z>-7.5&&p.y>2.15)k=2.;return vec2(d,k);}`,
  wing: `vec2 wing(vec3 p){vec3 a=vec3(abs(p.x),p.yz);float z=a.z+3.-a.x*.62;float te=a.z-1.6-1.1*abs(fract(a.x*.18+.25)-.5)*2.;float d=max(max(-z*.85,te*.8),a.x-9.5);d=max(d,abs(p.y-1.)-.45*smoothstep(9.5,1.,a.x)-.05);d=smin(d,ell(p-vec3(0,1.25,-.9),vec3(1.1,.6,2.6)),.4);return vec2(d*.7,p.z<-2.1&&p.y>1.45?2.:0.);}`,
  sub: `vec2 sub(vec3 p){float d=ell(p-vec3(0,1.6,0),vec3(11.,1.6,1.6));d=smin(d,cap(p,vec3(-6.5,1.6,0),vec3(6.,1.6,0),1.5),.4);d=smin(d,box(p-vec3(-3.2,3.6,0),vec3(1.1,1.1,.22))-.12,.25);d=min(d,box(p-vec3(-3.2,4.2,0),vec3(.35,.05,1.2)));d=min(d,cap(p,vec3(-3.,4.6,0),vec3(-3.,5.8,0),.07));d=min(d,box(p-vec3(9.6,1.6,0),vec3(.5,1.7,.07)));d=min(d,box(p-vec3(9.6,1.6,0),vec3(.5,.07,1.7)));return vec2(d*.9,0.);}`,
  heli: `vec2 heli(vec3 p){float d=ell(p-vec3(0,1.6,-.6),vec3(.95,1.,2.1));d=smin(d,cap(p,vec3(0,2.,1.),vec3(0,2.3,5.6),.2),.5);d=min(d,box(p-vec3(0,2.9,5.6),vec3(.05,.7,.35)));vec3 a=vec3(abs(p.x),p.yz);d=min(d,cap(a,vec3(.9,.1,-2.),vec3(.9,.1,1.4),.06));d=min(d,cap(a,vec3(.4,.9,-.4),vec3(.9,.1,-.4),.05));d=min(d,cap(p,vec3(0,2.4,-.4),vec3(0,3.,-.4),.09));vec3 q=p-vec3(0,3.05,-.4);q.xz=rot(uT*19.)*q.xz;d=min(d,min(box(q,vec3(4.6,.02,.13)),box(q,vec3(.13,.02,4.6))));return vec2(d*.9,p.z<-1.2&&p.y>1.5&&p.y<2.5?2.:0.);}`,
  probe: `vec2 probe(vec3 p){p.y-=1.;float d=box(p,vec3(.45,.5,.45));float g=box(vec3(abs(p.x)-2.1,p.yz),vec3(1.4,.45,.02));d=min(d,cap(p,vec3(-1.,0,0),vec3(1.,0,0),.04));float s=max(abs(length(p-vec3(0,0,-1.4))-.9)-.02,p.z+.95);d=min(d,s);return g<d?vec2(g,1.):vec2(d,0.);}`,
  rover: `vec2 rover(vec3 p){vec3 a=vec3(abs(p.x),p.yz);float d=box(p-vec3(0,.72,0),vec3(.42,.16,.75))-.02;d=min(d,cap(p,vec3(.2,.85,-.5),vec3(.2,1.55,-.5),.035));d=min(d,box(p-vec3(.2,1.6,-.54),vec3(.17,.08,.09))-.01);d=min(d,cap(a,vec3(.4,.6,0),vec3(.62,.3,-.8),.03));d=min(d,cap(a,vec3(.4,.6,0),vec3(.62,.3,.8),.03));vec3 w=vec3(a.x-.66,p.y-.25,abs(abs(p.z)-.4)-.4);w.z=min(abs(p.z),abs(abs(p.z)-.8));float wh=cyl(w.yxz,.24,.1);float k=p.z<-.6&&length(vec2(abs(p.x-.2)-.09,p.y-1.6))<.05?3.:0.;return wh<d?vec2(wh,1.):vec2(d,k);}`,
  rocket: `vec2 rocket(vec3 p){float r=1.*smoothstep(12.5,8.5,p.y);float d=max((length(p.xz)-r)*.7,max(-p.y+.6,p.y-12.4));vec3 a=vec3(abs(p.x),p.y,abs(p.z));d=min(d,max(min(box(a-vec3(1.3,1.3,0),vec3(.6,1.2,.05)),box(a-vec3(0,1.3,1.3),vec3(.05,1.2,.6))),(a.x+a.z)*.6+p.y*.5-2.));return vec2(d,p.y<.75?1.:0.);}`,
  dish: `vec2 dish(vec3 p){float d=taperd(p);vec3 q=p-vec3(0,4.2,0);q.yz=rot(.6)*q.yz;float s=max(abs(length(q-vec3(0,0,-3.4))-3.4)-.05,length(q.xy)-2.6);s=max(s,q.z-1.);s=max(s,-q.z-2.);d=min(d,max(s,-(q.z+1.9)));d=min(d,cap(q,vec3(0),vec3(0,0,-2.4),.06));return vec2(d*.85,0.);}
`,
  tower: `vec2 tower(vec3 p){float y=clamp(p.y,0.,14.),w=mix(1.1,.2,y/14.);vec3 a=vec3(abs(p.x),p.y,abs(p.z));float d=max(length(a.xz-w)-.06,abs(p.y-7.)-7.);float c=abs(mod(p.y,1.4)-.7);float br=max(min(length(vec2(a.x-w,abs(p.z)/w*.7-c)),length(vec2(a.z-w,abs(p.x)/w*.7-c)))-.035,max(max(a.x,a.z)-w-.03,abs(p.y-7.)-7.));d=min(d,br*.7);float l=length(p-vec3(0,14.2,0))-.16;return l<d?vec2(l,3.):vec2(d,0.);}`,
  console: `vec2 console(vec3 p){float d=box(p-vec3(0,.42,.1),vec3(.85,.42,.32))-.02;vec3 q=p-vec3(0,.92,-.08);q.yz=rot(.45)*q.yz;d=min(d,box(q,vec3(.87,.03,.3)));float s=box(p-vec3(0,1.35,.28),vec3(.62,.36,.05))-.02;d=min(d,s);float k=0.;if(p.z<.235&&abs(p.x)<.57&&abs(p.y-1.35)<.31&&s<.05)k=4.;else if(q.y>.025&&abs(q.x)<.8&&abs(q.z)<.25)k=5.;return vec2(d,k);}`,
  chair: `vec2 chair(vec3 p){float d=box(p-vec3(0,.47,0),vec3(.25,.04,.25))-.02;d=min(d,box(p-vec3(0,.85,.25),vec3(.24,.3,.03))-.02);vec3 a=vec3(abs(p.x),p.y,abs(p.z));d=min(d,cap(a,vec3(.22,.45,.22),vec3(.24,0,.24),.02));return vec2(d,0.);}`,
  table: `vec2 table(vec3 p){float d=box(p-vec3(0,.86,0),vec3(1.1,.035,.5))-.01;vec3 a=vec3(abs(p.x),p.y,abs(p.z));return vec2(min(d,box(a-vec3(1.,.42,.4),vec3(.035,.42,.035))),0.);}`,
  bed: `vec2 bed(vec3 p){float d=box(p-vec3(0,.3,0),vec3(.48,.06,1.))-.01;vec3 a=vec3(abs(p.x),p.y,abs(p.z));d=min(d,box(a-vec3(.45,.3,.98),vec3(.03,.32,.03)));float m=box(p-vec3(0,.46,0),vec3(.42,.08,.92))-.03;m=min(m,ell(p-vec3(0,.6,.7),vec3(.3,.09,.18)));return m<d?vec2(m,1.):vec2(d,0.);}`,
  shelf: `vec2 shelf(vec3 p){vec3 a=vec3(abs(p.x),p.y,abs(p.z));float d=box(a-vec3(1.,1.,.24),vec3(.03,1.,.03));float y=mod(p.y,.6)-.1;d=min(d,max(box(vec3(p.x,y,p.z),vec3(1.,.02,.26)),p.y-2.));float i=floor((p.x+1.)/.4),j=floor(p.y/.6);vec3 q=vec3(mod(p.x+1.,.4)-.2,mod(p.y,.6)-.12,p.z);float s=.1+.1*h2(vec2(i,j));float b=max(box(q-vec3(0,s,0),vec3(.15,s,.17)),max(abs(p.x)-.98,abs(p.y-.95)-.95));b=max(b,.02*step(h2(vec2(j,i+3.)),.25));return b<d?vec2(b*.8,1.):vec2(d*.8,0.);}`,
  door: `vec2 door(vec3 p){float f=max(box(p-vec3(0,1.1,0),vec3(.62,1.12,.09)),-box(p-vec3(0,1.03,0),vec3(.5,1.05,.3)));float d=box(p-vec3(0,1.03,.03),vec3(.49,1.02,.03));d=min(d,length(p-vec3(.38,1.02,-.05))-.04);return f<d?vec2(f,1.):vec2(d,0.);}`,
  hatch: `vec2 hatch(vec3 p){p.y-=1.;float r=length(p.xy);float d=max(r-.85,abs(p.z)-.06);d=min(d,length(vec2(r-.92,p.z))-.11);float a=atan(p.y,p.x);d=min(d,length(vec2(length(p.xy)-.32,p.z+.16))-.03);vec2 q=rot(.5)*p.xy;d=min(d,max(min(abs(q.x),abs(q.y))-.02,max(r-.32,abs(p.z+.16)-.02)));float b=length(vec3((fract(a*1.9099)-.5)*.48,r-.92,p.z+.1))-.035;return b*.7<d?vec2(b*.7,1.):vec2(d,0.);}`,
  ribs: `vec2 ribs(vec3 p){float z=mod(p.z,.9)-.45;float k=1.-.35*abs(p.z)/3.6;vec2 q=vec2(abs(p.x),p.y)/k;float r=length((q-vec2(0,.9))*vec2(1.,.75));float d=length(vec2(r-1.35,z+.12*sin(q.y*2.)))-.07-.03*q.y*.4;d=max(d*.65,abs(p.z)-3.6);d=min(d,(cap(p,vec3(0,2.65,-3.6),vec3(0,2.65,4.4),.13)-.04*sin(p.z*14.))*.7);return vec2(d,0.);}`,
  tentacle: `vec2 tentacle(vec3 p){float d=9.;vec3 a=vec3(0);for(int i=0;i<9;i++){float f=float(i)/9.;vec3 b=a+vec3(.34*f*sin(uT*.7+f*5.),.42-.1*f,.34*f*cos(uT*.53+f*4.));d=smin(d,cap(p,a,b,.24*(1.-f)+.025),.06);a=b;}return vec2(d*.85,0.);}`,
  jelly: `vec2 jelly(vec3 p){float b=.06*sin(uT*1.6);vec3 q=p-vec3(0,2.4,0);float d=max(abs(ell(q,vec3(1.+b,.75-b,1.+b)))-.03,-q.y-.12);float a=atan(q.z,q.x)*1.2732;vec2 r=vec2(length(q.xz)-.75+.12*sin(q.y*2.5+uT*1.4),(fract(a)-.5)*.6);float t=max(length(r)-.03,max(q.y,-q.y-2.3));d=min(d,t*.6);d=min(d,ell(q+vec3(0,.5,0),vec3(.2,.9,.2)));return vec2(d*.8,0.);}`,
  beast: `vec2 beast(vec3 p,float n,float nk){float w=sin(uT*.8)*.02;float d=ell(p-vec3(0,1.25+w,0),vec3(.42,.42,.95));vec3 a=vec3(abs(p.x),p.yz);float s=1.5/max(n-1.,1.);float z=clamp(floor((a.z+.75)/s+.5),0.,n-1.)*s-.75;vec3 q=a-vec3(0,0,z);float gs=gWk*.3*sin(uT*4.2+z*2.3+(p.x>0.?0.:3.14));d=smin(d,cap(q,vec3(.28,1.15,0),vec3(.42,.65,.08+gs*.5),.09),.1);d=smin(d,cap(q,vec3(.42,.65,.08+gs*.5),vec3(.36,.03+max(0.,cos(uT*4.2+z*2.3+(p.x>0.?0.:3.14)))*.12*gWk,-.03+gs),.05),.05);vec3 h=vec3(.12*sin(uT*.4),1.4+nk,-1.05-nk*.35);d=smin(d,cap(p,vec3(0,1.35,-.7),h,.15),.15);d=smin(d,ell(p-h-vec3(0,.02,-.2),vec3(.15,.15,.32)),.1);d=smin(d,cap(p,vec3(0,1.3,.85),vec3(.2*sin(uT*.9),.9,1.8),.06),.15);float e=length(vec3(abs(p.x-h.x)-.12,p.y-h.y-.07,p.z-h.z+.3))-.035;return e<d?vec2(e,6.):vec2(d*.9,0.);}`,
  whale: `vec2 whale(vec3 p){p.y-=1.5;p.y+=.25*sin(uT*.7-p.z*.35)*smoothstep(-2.,6.,p.z);float d=ell(p,vec3(1.2,1.3,5.2));vec3 a=vec3(abs(p.x),p.yz);d=smin(d,ell(a-vec3(1.6,-.5,-1.6),vec3(1.3,.12,.45)),.3);d=smin(d,ell(a-vec3(.8,0,5.4),vec3(1.1,.1,.5)),.4);d=min(d,length(a-vec3(.95,.1,-3.1))-.09);return vec2(d*.75,0.);}`,
  suit: `vec2 suit(vec3 p,float pose){vec2 r=vec2(person(p,9.,pose).x-.045,0.);if(pose>3.5&&pose<4.5)p=vec3(p.x,p.z+.85,.14-p.y);if(pose>4.5)p.y+=.4;float h=length(p-vec3(0,1.68,0))-.175;if(h<r.x)r=vec2(h,p.z<-.02&&p.y>1.58?2.:0.);float b=box(p-vec3(0,1.25,.25),vec3(.17,.27,.09))-.03;return b<r.x?vec2(b,1.):r;}`,
  column: `float column(vec3 q,vec3 b){float a=atan(q.z,q.x);float r=b.x*.8*(1.-.06*abs(sin(a*8.)));float d=max((length(q.xz)-r)*.9,abs(q.y)-b.y);return min(d,box(vec3(q.x,abs(q.y)-b.y*.95,q.z),vec3(b.x,b.y*.05,b.x)));}`,
  stairs: `float stairs(vec3 q,vec3 b){float n=max(3.,floor(b.y*2./.18)),s=2.*b.z/n;float i=clamp(floor((q.z+b.z)/s),0.,n-1.);float h=(i+1.)/n*2.*b.y-b.y;return max(max(q.y-h,-q.y-b.y),max(abs(q.x)-b.x,abs(q.z)-b.z))*.6;}`,
  ramp: `float ramp(vec3 q,vec3 b){return max(max(q.y-q.z*b.y/b.z,-q.y-b.y),max(abs(q.x)-b.x,abs(q.z)-b.z))*.7;}`,
  ladder: `float ladder(vec3 q,vec3 b){float d=max(length(vec2(abs(q.x)-b.x,q.z))-.03,abs(q.y)-b.y),y=mod(q.y+.15,.3)-.15;return min(d,max(max(length(vec2(y,q.z))-.02,abs(q.x)-b.x),abs(q.y)-b.y));}`,
  arch: `float arch(vec3 q,vec3 b){float w=b.x*.7,y=q.y-(b.y*.86-w);float o=y>0.?length(vec2(q.x,y))-w:abs(q.x)-w;return max(box(q,b),-o);}`,
  crystal: `float crystal(vec3 q,vec3 b){vec3 a=abs(q);float s=clamp(1.-max(q.y-b.y*.3,0.)/(b.y*.7),0.,1.);return max(max(a.x*.866+a.z*.5,a.z)-min(b.x,b.z)*s,a.y-b.y)*.7;}`,
};
LIB.flora = `vec2 flora(vec3 p,float k){float w=.05*sin(uT*.8+p.y*.7)*p.y;p.x+=w;p.z+=w*.5;float r=length(p.xz),a=atan(p.z,p.x),d=9.,g=9.;
 if(k<.5){d=cap(p,vec3(0),vec3(0,1.7,0),.12-.03*p.y);float s=.7854,i=floor(a/s+.5),b=a-i*s;vec2 q=vec2(r*cos(b),r*sin(b));float x=clamp(q.x,0.,2.3),y=1.7+1.2*x-.62*x*x-.3*abs(q.y);float v=.36*sin(clamp(x/2.3,0.,1.)*2.9)*(.72+.28*cos(x*24.))+.015;d=min(d,length(vec3(max(q.x-2.25,0.),max(abs(q.y)-v,0.),max(abs(p.y-y)*.6-.015,0.)))*.75);g=length(vec3(q.x-2.2,q.y,p.y-1.34))-.055;}
 else if(k<1.5){d=cap(p,vec3(0),vec3(.12,2.9,0),.2-.04*p.y+.05*sin(p.y*7.)*.3);vec3 q=p-vec3(.12,2.85,0);float e=ell(q,vec3(1.55,.85,1.55));d=min(d,max(e,-q.y+.05+.12*sin(a*9.)*.3)*.85);g=max(max(abs(q.y+.03)-.05,length(q.xz)-1.38),.05-abs(fract(a*4.4563)-.5)*length(q.xz)*.3);}
 else if(k<2.5){for(int i=0;i<5;i++){float f=float(i);vec3 e=vec3((.35+.1*f)*sin(f*2.4),1.5+.5*f,(.35+.1*f)*cos(f*2.4));d=min(d,cap(p,vec3(0),e,.035));g=min(g,ell(p-e-vec3(0,.12,0),vec3(.16,.24,.16)+.02*sin(uT*1.1+f)));}}
 else if(k<3.5){d=cap(p,vec3(0),vec3(0,1.75,0),.13-.02*p.y);vec3 q=p-vec3(.0,2.5,0);float l=length(q.xy),b=atan(q.x,-q.y)/6.2832;float t=.2,m=l+b*t;m=abs(mod(m+t*.5,t)-t*.5);float c=length(vec2(m,q.z))-.055*(.4+l);d=min(d,max(c,l-.82)*.8);g=length(q)-.09;}
 else if(k<4.5){vec3 q=p-vec3(0,1.9,0);float l=length(q.xy);float n=abs(n3(vec3(q.xy*2.6,3.))-.5)*.34;d=max(max(abs(q.z+.18*sin(q.x*1.8))-.04,l-1.85+.2*sin(a*0.+q.x*6.)),n-.055);d=max(d,-(l-.1))*.7;d=min(d,cap(p,vec3(0),vec3(0,1.,0),.12));}
 else if(k<5.5){vec2 c=clamp(floor(p.xz/.34+.5),-3.,3.);float o=h2(c+3.);vec2 u=p.xz-c*.34-(vec2(o,fract(o*7.))-.5)*.16;float H=(1.4+1.9*o)*smoothstep(1.5,.3,length(c*.34));u.x+=.12*p.y*p.y*(o-.5);d=max((length(u)-.05*(1.-p.y/max(H,.1)))*.7,p.y-H);g=length(vec3(u.x,p.y-H,u.y))-.05+.35*(1.-step(.55,o)*step(.4,H));g=max(g,d-.25);}
 else{float s=1.0472,i=floor(a/s+.5),b=a-i*s;vec2 q=vec2(r*cos(b),r*sin(b));float o=.8+.2*sin(uT*.35),x=clamp(q.x,0.,1.5);float y=.7+(1.55-o*.55)*x*x*.75;float v=.55*sin(clamp(x/1.5,0.,1.)*2.8+.25);d=length(vec3(max(q.x-1.45,0.),max(abs(q.y)-v,0.),max(abs(p.y-y-.25*q.y*q.y)*.55-.02,0.)))*.7;d=min(d,cap(p,vec3(0),vec3(0,.7,0),.1));g=ell(p-vec3(0,1.,0),vec3(.2,.38,.2));}
 return g<d?vec2(g,1.):vec2(d,0.);}`;
LIB.manta = `vec2 manta(vec3 p){p.y-=1.4;vec3 a=vec3(abs(p.x),p.yz);float f=.34*sin(uT*1.7-a.x*.9)*a.x*.55;float d=ell(p-vec3(0,0,-.1),vec3(.55,.28,1.45));float w=max(max(abs(p.y-f)-.07*(1.-a.x/3.2)-.012,a.x-3.1),max(-(p.z+1.05-.34*a.x),p.z-.75+.12*a.x+.2*sin(a.x*2.)));d=smin(d,w*.7,.22);d=min(d,cap(p,vec3(0,0,1.2),vec3(.25*sin(uT*1.1),.1,3.9),.045));float e=length(a-vec3(.36,.1,-1.1))-.07;return e<d?vec2(e,1.):vec2(d*.8,0.);}`;
LIB.strider = `vec2 strider(vec3 p){float s=1.2566;vec3 h=p-vec3(0,6.9+.15*sin(uT*.6),0);float d=ell(h,vec3(1.15,.75,1.5));d=smin(d,ell(h-vec3(0,.35,-1.5),vec3(.4,.35,.8)),.4);float a=atan(p.z,p.x),i=floor(a/s+.5),b=a-i*s;vec3 q=vec3(length(p.xz)*cos(b),p.y,length(p.xz)*sin(b));float ph=uT*1.5+i*2.5,l=max(0.,sin(ph))*.8*gWk;vec3 go=gWk*1.05*cos(ph)*vec3(sin(i*s),0,cos(i*s)),k=vec3(1.9,8.3+l*.3,0)+go*.45,f=vec3(2.7,l,0)+go;d=smin(d,cap(q,vec3(.7,6.9,0),k,.13),.15);d=smin(d,cap(q,k,mix(k,f,.5)+vec3(.35,0,0),.09),.06);d=min(d,cap(q,mix(k,f,.5)+vec3(.35,0,0),f,.055));vec3 t=h+vec3(.12*sin(uT*.7+h.y),1.3,0);float c=length(vec2(length(t.xz)-.35,(fract(atan(t.z,t.x)*1.1141)-.5)*.35))-.025;d=min(d,max(c,abs(t.y)-1.1)*.7);float g=ell(h+vec3(0,.62,0),vec3(.5,.22,.7));return g<d?vec2(g,1.):vec2(d*.85,0.);}`;
LIB.crawler = `vec2 crawler(vec3 p){vec3 h=p-vec3(0,1.08+.05*sin(uT*1.3),0);h.x+=.05*sin(uT*.9+p.z);vec3 a=vec3(abs(h.x),h.yz);float d=ell(h-vec3(0,.12,1.2),vec3(.66,.52,1.2));d+=.055*abs(sin(h.z*4.6))*step(.1,h.z);d=smin(d,ell(h-vec3(0,.08,-.3),vec3(.52,.42,.62)),.1);d=min(d,ell(h-vec3(0,-.02,-1.1),vec3(.42,.32,.44)));
 float j=.09*sin(uT*3.1)*step(.2,sin(uT*.7));d=min(d,cap(a,vec3(.27,-.16,-1.38),vec3(.46+j,-.26,-1.8),.075));d=min(d,cap(a,vec3(.46+j,-.26,-1.8),vec3(.07+j,-.34,-2.12),.045));d=min(d,cap(a,vec3(.15,.2,-1.35),vec3(.5,.9,-1.9),.024));d=min(d,cap(a,vec3(.5,.9,-1.9),vec3(.95,.8+.12*sin(uT*2.),-2.35),.016));d=min(d,cap(a,vec3(0,.35,.4),vec3(.12,.95,.75),.05));d=min(d,cap(a,vec3(.2,.5,1.2),vec3(.42,1.,1.6),.05));
 float s=h.x<0.?-1.:1.;for(int i=0;i<4;i++){float f=float(i),w=sin(uT*3.4+f*3.1416+s*1.57),z=-.6+f*.42,o=(f-1.5);vec3 k=vec3(1.2,.72+.12*max(w,0.),z+o*.4),t=vec3(1.95,-1.02+.28*max(w,0.),z+o*.85+.16*cos(uT*3.4+f*3.1416+s*1.57));d=min(d,cap(a,vec3(.38,-.08,z),k,.08));d=min(d,cap(a,k,t,.05));d=min(d,cap(a,mix(k,t,.35),mix(k,t,.35)+vec3(.16,.1,0),.022));}
 float g=min(length(a-vec3(.19,.16,-1.42))-.1,length(a-vec3(.33,.06,-1.33))-.07);g=min(g,length(a-vec3(.07,.24,-1.4))-.05);return g<d?vec2(g,1.):vec2(d*.8,0.);}`;
LIB.swarm = `vec2 swarm(vec3 p){vec2 c=clamp(floor(p.xz/.72+.5),-8.,8.);float o=h2(c+31.),e=h2(c*1.3+7.);if(length(c)>5.5+3.*e)return vec2(max(length(p.xz-c*.72)-.36,.12),0.);vec2 u=p.xz-c*.72-.1*vec2(sin(uT*(2.+o)+o*6.),cos(uT*(1.7+e)+e*6.));u=rot(o*6.28+.5*sin(uT*1.1+e*9.))*u;vec3 q=vec3(u.x,p.y-.11-.02*sin(uT*9.+o*9.),u.y),a=vec3(abs(q.x),q.yz);float d=ell(q-vec3(0,.02,.07),vec3(.085,.07,.14));d=min(d,ell(q-vec3(0,0,-.1),vec3(.055,.045,.06)));float z=clamp(floor(q.z/.07+.5),-1.,1.)*.07,w=.02*sin(uT*14.+z*40.+o*6.);d=min(d,cap(a,vec3(.05,0,z),vec3(.15,.07,z*1.7),.012));d=min(d,cap(a,vec3(.15,.07,z*1.7),vec3(.22,-.1+w,z*2.2),.009));return vec2(d*.75,0.);}`;
LIB.unfolder = `float ufo1(vec3 q,float t,float R){const vec3 n=vec3(-.5,-.80902,.30902);for(int i=0;i<4;i++){q=abs(q);q-=2.*min(0.,dot(q,n))*n;}vec3 a=vec3(0,0,1),b=normalize(vec3(.30902,0,.5)),c=normalize(vec3(0,.30902,.80902));a*=R*(.78+.22*sin(t));b*=R*(.62+.3*sin(t*.73+2.));c*=R*(.55+.25*sin(t*.57+4.));
 float d=cap(q,a*.3,a,.05*R*(1.25-.9*clamp(length(q)/R,0.,1.)));d=min(d,cap(q,a,b,.017*R));d=min(d,cap(q,b,c,.017*R));d=min(d,cap(q,c,a,.012*R));d=min(d,length(q-a)-.05*R);d=min(d,length(q-b)-.075*R);d=min(d,(abs(q.x-c.x)+abs(q.y-c.y)+abs(q.z-c.z)-.12*R)*.577);return d;}
vec2 unfolder(vec3 p){vec3 q=p-vec3(0,1.75,0);float l=length(q);if(l>2.4)return vec2(l-1.9,0.);q.xz=rot(uT*.19)*q.xz;q.yz=rot(uT*.11)*q.yz;float d=ufo1(q,uT*.8,1.72);vec3 r=q;r.xy=rot(-uT*.37)*r.xy;r.yz=rot(uT*.29)*r.yz;d=min(d,ufo1(r,uT*1.1+2.,.95));float g=l-.26-.05*sin(uT*1.9);return g<d?vec2(g,1.):vec2(d*.8,0.);}`;
LIB.worm = `vec2 worm(vec3 p){float d=9.;vec3 a=vec3(0);for(int i=0;i<11;i++){float f=float(i)/10.;vec3 b=vec3(sin(f*6.+uT*.5)*.7,.35+1.25*max(0.,sin(f*9.-uT*.25)),(f-.5)*8.);if(i>0)d=smin(d,cap(p,a,b,.1+.36*sin(clamp(f*2.9+.25,0.,3.1))),.12);a=b;}d-=.03*sin(p.z*9.);return vec2(d*.75,0.);}`;
LIB.flock = `float bird1(vec3 p,float t){float a=abs(p.x),y=sin(t)*a*.7;float d=ell(p,vec3(.09,.08,.34));return min(d,max(max(abs(p.y-y)-.015,a-.85),abs(p.z+.05+a*.25)-.17*(1.-a*.7))*.7);}
vec2 flock(vec3 p){float d=9.;for(int k=0;k<3;k++){float K=float(k),R=4.+3.*K,n=5.+2.*K,s=6.2832/n;vec3 q=p-vec3(0,2.+1.7*K,0);float v=uT*(.42-.07*K);q.xz=rot(v+K)*q.xz;float a=atan(q.z,q.x),i=floor(a/s+.5),b=a-i*s;float o=h2(vec2(i+20.,K));vec3 u=vec3(length(q.xz)*cos(b)-R-(o-.5)*1.6,q.y-(o-.5)*1.5-.3*sin(uT+i),length(q.xz)*sin(b));d=min(d,bird1(u,uT*(7.+2.*o)+i*2.));}return vec2(d*.8,0.);}`;
LIB.city = `vec2 city(vec3 p,float st){vec2 c=clamp(floor(p.xz/11.+.5),vec2(-7.,-4.),vec2(7.,4.)),m=p.xz-c*11.;float o=h2(c+9.),e=h2(c*1.7+5.),f=1.-length(c/vec2(8.5,5.5)),H=max((5.+58.*o*o)*(.25+.95*f),2.);if(e<.14)H=1.5;vec2 u=m+(vec2(e,o)-.5)*2.6;float w=2.+1.9*e,r=length(u),y=clamp(p.y/H,0.,1.),d;
 if(st<.5){d=box(vec3(u.x,p.y-H*.5,u.y),vec3(w*.8,H*.5,w*.7));d=min(d,box(vec3(u.x,p.y-H*.3,u.y),vec3(w*1.2,H*.3,w)));d=min(d,cap(vec3(u.x,p.y,u.y),vec3(0,H,0),vec3(0,H*1.12+1.,0),.12));}
 else if(st<1.5){float s=w*(1.-.93*y*y)*(.82+.2*sin(y*8.+o*6.));d=max((r-s)*.6,p.y-H);d=min(d,length(vec2(r-s-.5,(p.y-H*.62)*1.5))-.35);}
 else if(st<2.5){H=min(H,22.);d=ell(vec3(u.x,p.y-H*.45,u.y),vec3(w*1.45,H*.55,w*1.45));d=max(d,-p.y);d=min(d,cap(vec3(u.x,p.y,u.y),vec3(0,H,0),vec3(0,H*1.35,0),.18));}
 else if(st<3.5){float s=floor(y*7.)/7.;d=max(max(abs(u.x),abs(u.y))-w*1.55*(1.-s*.82),p.y-H)*.55;}
 else{d=max(r-.5-.25*(1.-y),p.y-H);d=min(d,ell(vec3(u.x,p.y-H,u.y),vec3(w*1.45,1.3,w*1.45)));if(o>.35)d=min(d,ell(vec3(u.x,p.y-H*.6,u.y),vec3(w*1.1,.9,w*1.1)));d*=.75;}
 float b=5.5-max(abs(m.x),abs(m.y));if(b>0.)d=min(d,b+1.1);return vec2(d,0.);}`;
LIB.isle = `vec2 isle(vec3 p){float r=length(p.xz),n=n3(p*.35+4.);float t=p.y-11.-.5*vn(p.xz*.5);float u=r-9.5*sqrt(clamp(p.y/11.,.01,1.))*(.72+.55*n);float d=max(max(t,u*.6),-p.y);d+=.5*(n3(p*1.1)-.5)*step(t,-.3);return vec2(d*.7,t>-.25&&t>u*.6-.3?1.:0.);}`;
LIB.dish = 'float taperd(vec3 p){return min(cap(p,vec3(0),vec3(0,4.,.3),.22),box(p-vec3(0,.2,0),vec3(.9,.2,.9)));}\n' + LIB.dish;

const D1 = (d) => `vec2(${d},0.)`;
// Simple solids: size is [width, height, depth]; b is half of it, q is measured from the centre.
const SOLID = {
  box: (b, t) => D1(`box(q,${V(b.map((x) => x * (1 - 0.35 * num(t.round, 0, 1, 0.06))))})-${F(Math.min(...b) * 0.35 * num(t.round, 0, 1, 0.06))}`),
  ball: (b) => D1(`ell(q,${V(b)})`),
  cylinder: (b) => [D1(`ecyl(q,${V(b)})`), 'ecyl'],
  cone: (b, t) => [D1(`taper(q,${V(b)},${F(num(t.top, 0.02, 1, 0.03))},1.)`), 'taper'],
  pyramid: (b, t) => [D1(`taper(q,${V(b)},${F(num(t.top, 0.02, 1, 0.02))},0.)`), 'taper'],
  dome: (b) => D1(`max(ell(q+vec3(0,${F(b[1])},0),${V([b[0], b[1] * 2, b[2]])}),-q.y-${F(b[1])})`),
  ring: (b, t) => { const r = num(t.tube, 0.01, 0.9, 0.12) * Math.max(b[0], b[1]) * 0.5; return b[1] > b[2] ? D1(`tor(q.xzy,vec2(${F(Math.max(b[0] - r, r))},${F(r)}))`) : D1(`tor(q,vec2(${F(Math.max(b[0] - r, r))},${F(r)}))`); },
  arch: (b) => [D1(`arch(q,${V(b)})`), 'arch'],
  frame: (b) => D1(`max(box(q,${V(b)}),-box(q,${V([b[0] * 0.86, b[1] - b[0] * 0.14, b[2] * 2])}))`),
  column: (b) => [D1(`column(q,${V(b)})`), 'column'],
  stairs: (b) => [D1(`stairs(q,${V(b)})`), 'stairs'],
  ramp: (b) => [D1(`ramp(q,${V(b)})`), 'ramp'],
  ladder: (b) => [D1(`ladder(q,${V(b)})`), 'ladder'],
  crystal: (b) => [D1(`crystal(q,${V(b)})`), 'crystal'],
  rock: (b) => D1(`(ell(q,${V(b.map((x) => x * 0.86))})+${F(Math.min(...b))}*(.5*(n3(q*${F(1.7 / Math.min(...b))}+${F(b[0])})-.5)+.16*(n3(q*${F(5 / Math.min(...b))})-.5)))*.62`),
};
// Ready-made things: [natural width, height, depth], call, library functions, part materials.
const FLORA = { fern: [0, [4.8, 2.6, 4.8]], palm: [0, [4.8, 2.6, 4.8]], frond: [0, [4.8, 2.6, 4.8]], mushroom: [1, [3.2, 3.8, 3.2]], fungus: [1, [3.2, 3.8, 3.2]], cap: [1, [3.2, 3.8, 3.2]], lantern: [2, [1.9, 3.9, 1.9]], bulb: [2, [1.9, 3.9, 1.9]], pod: [2, [1.9, 3.9, 1.9]], coil: [3, [1.9, 3.4, 0.5]], spiral: [3, [1.9, 3.4, 0.5]], fan: [4, [3.9, 3.9, 0.7]], coral: [4, [3.9, 3.9, 0.7]], reed: [5, [2.8, 3.4, 2.8]], grass: [5, [2.8, 3.4, 2.8]], flower: [6, [3.4, 2.6, 3.4]], petal: [6, [3.4, 2.6, 3.4]] };
const flora = (t) => pick(FLORA, t.kind, 'fern');
const STYLE = { towers: 0, modern: 0, spires: 1, grown: 1, organic: 1, domes: 2, hive: 2, terraces: 3, ziggurat: 3, stepped: 3, stalks: 4, mushroom: 4, discs: 4 };
// Drawn freely: an outline cut from a sheet, a profile turned on a wheel, a line with thickness. Whatever has no name can be made of these.
const FREE = /^(outline|lathe|path)$/;
const curve = (p, closed, most) => { const n = p.length, k = Math.min(4, Math.floor(most / n)), at = (i) => p[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))], out = []; if (k < 2) return p; for (let i = 0; i < (closed ? n : n - 1); i++) for (let s = 0; s < k; s++) { const u = s / k, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push(b.map((x, j) => 0.5 * (2 * x + (c[j] - a[j]) * u + (2 * a[j] - 5 * x + 4 * c[j] - d[j]) * u * u + (3 * x - a[j] - 3 * c[j] + d[j]) * u * u * u))); } if (!closed) out.push(p[n - 1]); return out; };
function free(t, shape) { // its points and its size, measured from the middle of its base
  const dim = shape === 'path' ? 3 : 2; let p = (Array.isArray(t.points) ? t.points : []).filter((x) => Array.isArray(x) && x.length >= dim).slice(0, 40).map((x) => vec(x, -200, 200, dim === 3 ? [0, 0, 0] : [0, 0])); if (p.length < (dim === 3 || shape === 'lathe' ? 2 : 3)) p = dim === 3 ? [[0, 0, 0], [0, 1, 0]] : shape === 'lathe' ? [[0.3, 0], [0.3, 1], [0.1, 1.2]] : [[-0.5, 0], [0.5, 0], [0, 1]];
  if (shape === 'lathe') p = p.map(([r, y]) => [Math.abs(r), y]); let r = null; if (shape === 'path') { const s = Array.isArray(t.size) ? t.size : [t.size]; r = p.map((_, i) => num(s[Math.round((i / Math.max(p.length - 1, 1)) * (s.length - 1))], 0.005, 40, 0.1) / 2); p = p.map((x, i) => [...x, r[i]]); }
  if (t.smooth ?? shape === 'path') p = curve(p, shape === 'outline', 40); const lo = (i) => Math.min(...p.map((x) => x[i] - (x[3] || 0))), hi = (i) => Math.max(...p.map((x) => x[i] + (x[3] || 0))), big = (i) => Math.max(Math.abs(lo(i)), Math.abs(hi(i))) * 2;
  const low = lo(1), box = shape === 'lathe' ? [hi(0) * 2, hi(1) - low, hi(0) * 2] : [big(0), hi(1) - low, shape === 'path' ? big(2) : num(t.deep, 0.005, 200, 0.1)]; return { p, low, box: box.map((x) => Math.max(x, 0.005)) };
}
function drawn(t, shape, id) {
  const { p, low, box } = free(t, shape), y = low + box[1] / 2, P = (a) => `vec2(${F(a[0])},${F(a[1] - y)})`, n = p.length; let src;
  if (shape === 'path') src = `vec2 o${id}(vec3 q){float d=9e3;vec3 a,b;float h;${p.slice(1).map((b, i) => { const a = p[i]; return `a=q-${V([a[0], a[1] - y, a[2]])};b=${V([b[0] - a[0], b[1] - a[1], b[2] - a[2] + 1e-4])};h=clamp(dot(a,b)/dot(b,b),0.,1.);d=min(d,length(a-b*h)-mix(${F(Math.max(a[3], 0.002))},${F(Math.max(b[3], 0.002))},h));`; }).join('')}return vec2(d*.92,0.);}`;
  else { const q = shape === 'lathe' ? [[0, p[0][1]], ...p, [0, p[n - 1][1]]] : p, m = q.length; src = `vec2 o${id}(vec3 q){vec2 p=${shape === 'lathe' ? 'vec2(length(q.xz),q.y)' : 'q.xy'},e,w,b;float d=9e5,s=1.;bvec3 c;${q.map((a, i) => { const j = q[(i + m - 1) % m]; if (Math.hypot(a[0] - j[0], a[1] - j[1]) < 1e-5) return ''; return `w=p-${P(a)};e=${P([j[0] - a[0], j[1] - a[1] + y])};b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);${shape === 'lathe' && a[0] < 1e-6 && j[0] < 1e-6 ? '' : 'd=min(d,dot(b,b));'}c=bvec3(p.y>=${F(a[1] - y)},p.y<${F(j[1] - y)},e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;`; }).join('')}d=s*sqrt(d);${shape === 'lathe' ? 'return vec2(d*.95,0.);' : `vec2 k=vec2(d,abs(q.z)-${F(box[2] / 2)});return vec2(min(max(k.x,k.y),0.)+length(max(k,0.)),0.);`}}`; }
  return src;
}
const KIT = {
  person: { box: (t) => posed(t) ? measure(t, t.joints || solve(t)).map((x) => x * (pick(ROLES, t.role, 'civilian') === 'child' ? 0.66 : 1)) : (pick(ROLES, t.role, 'civilian') === 'child' ? [0.5, 1.2, 0.5] : [0.7, 1.85, 0.7]), call: (t) => `person(q,${F(ROLES[pick(ROLES, t.role, 'civilian')])},${F(POSES[pick(POSES, t.pose, 'stand')])})`, person: true, mat: 'cloth' },
  astronaut: { box: (t) => posed(t) ? measure(t, t.joints || solve(t)).map((x, i) => x + (i === 1 ? 0.1 : 0.2)) : [0.8, 1.95, 0.9], call: (t) => `suit(q,${F(POSES[pick(POSES, t.pose, 'stand')])})`, lib: ['suit'], person: true, mat: 'cloth', color: 'd8d8d2', parts: { 1: 'metal', 2: 'gold' }, heat: 0.45 },
  being: { box: (t) => { if (posed(t)) { const k = (LOOKS[pick(BEINGS, t.kind, 'grey')] || LOOKS.grey)[0] / 1.78; return measure(t, t.joints || solve(t)).map((x) => x * k); } const h = [1.35, 2.2, 1.95, 1.42, 1.9, 1.9][BEINGS[pick(BEINGS, t.kind, 'grey')]]; return [0.8, h, 0.8]; }, call: (t) => `being(q,${F(BEINGS[pick(BEINGS, t.kind, 'grey')])})`, pre: (t) => `gPose=${F(BPOSE[pick(BPOSE, t.pose, 'stand')])};gRaise=gPose>1.5?1.:0.;`, mat: 'skin', heat: 0.55 },
  craft: { box: (t) => CRAFT_BOX[CRAFTS[pick(CRAFTS, t.kind, 'saucer')]], call: (t) => { const k = CRAFTS[pick(CRAFTS, t.kind, 'saucer')]; return `vec2(craft(q-vec3(0,${F(CRAFT_BOX[k][1] / 2)},0),${F(k)})*.9,0.)`; }, mat: 'hull', color: '8d9296' },
  car: { box: [1.9, 1.5, 4.4], call: () => 'car(q,0.)', lib: ['car'], mat: 'painted', color: '2f3336', parts: { 1: 'black', 2: 'black', 3: 'light' } },
  truck: { box: [2.5, 2.9, 6.4], call: () => 'car(q,1.)', lib: ['car'], mat: 'painted', color: '4b5140', parts: { 1: 'black', 2: 'black', 3: 'light' } },
  tree: { box: [4, 5, 4], call: () => 'tree(q)', lib: ['tree'], mat: 'wood', color: '4a3a2a', parts: { 1: 'leaf' }, leaf: true },
  plane: { box: [16, 5, 18], call: () => 'plane(q)', lib: ['plane'], mat: 'hull', color: '7b8084', parts: { 1: 'black', 2: 'black' } },
  bomber: { box: [19, 2, 9], call: () => 'wing(q)', lib: ['wing'], mat: 'hull', color: '3a3d42', parts: { 2: 'black' } },
  submarine: { box: [22, 6, 3.4], call: () => 'sub(q)', lib: ['sub'], mat: 'hull', color: '2c3134' },
  helicopter: { box: [9.4, 3.7, 9.4], call: () => 'heli(q)', lib: ['heli'], mat: 'painted', color: '3c4238', parts: { 2: 'black' } },
  satellite: { box: [7, 2, 3], call: () => 'probe(q)', lib: ['probe'], mat: 'gold', parts: { 1: 'panel' } },
  rover: { box: [1.7, 1.75, 2.2], call: () => 'rover(q)', lib: ['rover'], mat: 'painted', color: 'b9b9b2', parts: { 1: 'black', 3: 'light' } },
  rocket: { box: [3.8, 12.5, 3.8], call: () => 'rocket(q)', lib: ['rocket'], mat: 'painted', color: 'c9c9c4', parts: { 1: 'black' } },
  dish: { box: [5.6, 7, 6], call: () => 'dish(q)', lib: ['dish'], mat: 'painted', color: 'c4c6c2' },
  tower: { box: [2.4, 14.5, 2.4], call: () => 'tower(q)', lib: ['tower'], mat: 'metal', parts: { 3: 'beacon' } },
  console: { box: [1.8, 1.8, 0.9], call: () => 'console(q)', lib: ['console'], mat: 'painted', parts: { 4: 'screen', 5: 'buttons' } },
  chair: { box: [0.6, 1.2, 0.6], call: () => 'chair(q)', lib: ['chair'], mat: 'cloth', color: '3a3c3e' },
  table: { box: [2.3, 0.92, 1.1], call: () => 'table(q)', lib: ['table'], mat: 'metal' },
  bed: { box: [1.1, 0.75, 2.1], call: () => 'bed(q)', lib: ['bed'], mat: 'metal', parts: { 1: 'cloth' } },
  shelf: { box: [2.1, 2, 0.6], call: () => 'shelf(q)', lib: ['shelf'], mat: 'metal', parts: { 1: 'box' } },
  door: { box: [1.3, 2.25, 0.3], call: () => 'door(q)', lib: ['door'], mat: 'painted', color: '5a636a', parts: { 1: 'metal' } },
  hatch: { box: [2.1, 2.1, 0.5], call: () => 'hatch(q)', lib: ['hatch'], mat: 'painted', color: '7d8078', parts: { 1: 'metal' } },
  ribs: { box: [3.6, 3, 8.2], call: () => 'ribs(q)', lib: ['ribs'], mat: 'bone' },
  tentacle: { box: [1.8, 3.8, 1.8], call: () => 'tentacle(q)', lib: ['tentacle'], mat: 'organic' },
  jelly: { box: [2.3, 3.2, 2.3], call: () => 'jelly(q)', lib: ['jelly'], mat: 'crystal' },
  beast: { box: (t) => [1.1, 1.8 + num(t.neck, 0, 3, 0.4), 3.4], call: (t) => `beast(q,${F(Math.round(num(t.legs, 2, 8, 4) / 2))},${F(num(t.neck, 0, 3, 0.4))})`, lib: ['beast'], mat: 'skin', parts: { 6: 'eye' }, heat: 0.8 },
  arm: { box: [1.1, 2.65, 0.8], call: () => 'arm(q)', lib: ['arm'], mat: 'metal', color: 'b9bcb8', parts: { 3: 'light' } },
  portal: { box: [3.9, 3.9, 1.3], call: (t) => `rift(q,${t.open === false ? '0.' : '1.'})`, lib: ['rift'], mat: 'metal', color: '6a6f74', parts: { 1: 'rift' } },
  mothership: { box: [138, 21, 120], call: () => 'mother(q)', lib: ['mother'], mat: 'hull', color: '4a5056', parts: { 3: 'light' } },
  plant: { box: (t) => FLORA[flora(t)][1], call: (t) => `flora(q,${F(FLORA[flora(t)][0])})`, lib: ['flora'], mat: 'leaf', parts: { 1: 'bloom' }, heat: 0.3 },
  ray: { box: [6.2, 2.8, 5.2], call: () => 'manta(q)', lib: ['manta'], mat: 'skin', color: '5a6470', parts: { 1: 'bloom' }, heat: 0.6 },
  strider: { box: [6, 8.7, 6], call: () => 'strider(q)', lib: ['strider'], mat: 'skin', color: '7a7466', parts: { 1: 'bloom' }, heat: 0.6 },
  serpent: { box: [2.4, 2.2, 8.8], call: () => 'worm(q)', lib: ['worm'], mat: 'scales', color: '5d5648', heat: 0.5 },
  crawler: { box: [4.2, 2.25, 4.9], call: () => 'crawler(q)', lib: ['crawler'], mat: 'chitin', color: '5a4330', parts: { 1: 'bloom' }, heat: 0.5 },
  swarm: { box: [12.4, 0.36, 12.4], call: () => 'swarm(q)', lib: ['swarm'], mat: 'chitin', color: '523a2a', heat: 0.5 },
  unfolder: { box: [3.4, 3.5, 3.4], call: () => 'unfolder(q)', lib: ['unfolder'], mat: 'lattice', parts: { 1: 'bloom' }, heat: 0.4 },
  flock: { box: [23, 8, 23], call: () => 'flock(q)', lib: ['flock'], mat: 'skin', color: '2e3036', heat: 0.6 },
  city: { box: [160, 66, 96], call: (t) => `city(q,${F(STYLE[pick(STYLE, t.style || t.kind, 'towers')])})`, lib: ['city'], mat: 'windows' },
  island: { box: [21, 12, 21], call: () => 'isle(q)', lib: ['isle'], mat: 'rock', parts: { 1: 'turf' } },
  whale: { box: [5, 3, 11.8], call: () => 'whale(q)', lib: ['whale'], mat: 'skin', color: '4b545a', heat: 0.5 },
};
const ALIAS = {
  nordic: 'being', hybrid: 'being', mantis: 'being', insectoid: 'being', reptilian: 'being', occupant: 'being', ghost: 'being', chimera: 'beast', dinosaur: 'beast', triceratops: 'beast', stegosaurus: 'beast', reptile: 'beast', lizard: 'beast', cockroach: 'crawler', roach: 'crawler', sphinx: 'beast', cat: 'beast', wolf: 'beast', bird: 'ray', couch: 'bed', cot: 'bed', stool: 'chair', counter: 'table', altar: 'table', monitor: 'console', stairway: 'stairs', staircase: 'stairs', slope: 'ramp', incline: 'ramp', gangway: 'ramp',
  bug: 'crawler', insect: 'crawler', spider: 'crawler', beetle: 'crawler', centipede: 'crawler', scorpion: 'crawler', ant: 'crawler', bugs: 'swarm', insects: 'swarm', larvae: 'swarm', geometry: 'unfolder', fractal: 'unfolder', hyperobject: 'unfolder',
  flora: 'plant', fern: 'plant', palm: 'plant', mushroom: 'plant', fungus: 'plant', coral: 'plant', flower: 'plant', reeds: 'plant', reed: 'plant', manta: 'ray', flyer: 'ray', glider: 'ray', walker: 'strider', giant: 'strider', worm: 'serpent', snake: 'serpent', eel: 'serpent', birds: 'flock', skyline: 'city', town: 'city', floatingisland: 'island', waterfall: 'box',
  sphere: 'ball', egg: 'ball', pod: 'ball', orb: 'ball', globe: 'ball', blob: 'ball', ellipsoid: 'ball', cube: 'box', crate: 'box', wall: 'box', slab: 'box', panel: 'box', monolith: 'box', building: 'box', platform: 'box', plate: 'box', girder: 'box', block: 'box', sign: 'box', screen: 'box', container: 'box', disc: 'cylinder', disk: 'cylinder', barrel: 'cylinder', drum: 'cylinder', pillar: 'column', spire: 'cone', spike: 'cone', torus: 'ring', gate: 'arch', stargate: 'portal', gateway: 'portal', wormhole: 'portal', rift: 'portal', carrier: 'mothership', flagship: 'mothership', manipulator: 'arm', boulder: 'rock', asteroid: 'rock', iceberg: 'rock', debris: 'rock', wreck: 'rock', steps: 'stairs', skeleton: 'ribs', bones: 'ribs', human: 'person', guard: 'person', soldier: 'person', scientist: 'person', worker: 'person', figure: 'person', crew: 'person', diver: 'astronaut', spacesuit: 'astronaut', alien: 'being', grey: 'being', entity: 'being', mantid: 'being', ufo: 'craft', saucer: 'craft', ship: 'craft', jet: 'plane', aircraft: 'plane', b52: 'plane', b2: 'bomber', stealth: 'bomber', spyplane: 'bomber', sub: 'submarine', chopper: 'helicopter', spacecraft: 'satellite', station: 'satellite', antenna: 'dish', radar: 'dish', mast: 'tower', pylon: 'tower', desk: 'table', bench: 'table', bunk: 'bed', gurney: 'bed', seat: 'chair', throne: 'chair', terminal: 'console', computer: 'console', controls: 'console', robot: 'rover', plant: 'tree', kelp: 'tentacle', vine: 'tentacle', stalk: 'tentacle', worm: 'tentacle', jellyfish: 'jelly', animal: 'beast', creature: 'beast', cow: 'beast', horse: 'beast', dog: 'beast', spider: 'beast', fish: 'whale', shark: 'whale', leviathan: 'whale', cable: 'tube', pipe: 'tube', rope: 'tube', bus: 'truck', van: 'truck', jeep: 'car', vehicle: 'car', missile: 'rocket', airlock: 'hatch', opening: 'window', hole: 'window',
};
export const FROM = {
  cctv: { lens: 0 }, robot: { lens: 7, lamp: 1, h: 0.9, move: 'forward' }, drone: { lens: 7, h: 9, move: 'drift' }, helmet: { lens: 3, h: 1.7, lamp: 0.8, move: 'handheld' }, porthole: { lens: 1, move: 'drift' }, periscope: { lens: 2, h: 0.9, vision: 'mono', move: 'drift' }, cockpit: { lens: 4, move: 'drift' },
  satellite: { lens: 7, vision: 'mono', top: true }, telescope: { lens: 1, vision: 'clean' }, probe: { lens: 5, vision: 'clean' }, phone: { lens: 0, h: 1.6, vision: 'clean', move: 'handheld' }, film: { lens: 0, vision: 'film', move: 'handheld' }, photo: { lens: 0, vision: 'clean' }, alien: { lens: 8, vision: 'alien', move: 'drift' }, sonar: { lens: 0, vision: 'sonar', move: 'drift' }, dream: { lens: 0, h: 1.6, vision: 'dream', move: 'drift' },
};
export const viewpoint = (f) => FROM[pick(FROM, f.from, '')] || {};

const NOISE_DUST = { dust: 0, snow: 1, rain: 2, bubbles: 3, embers: 4, spores: 5, ash: 1 };

function matOf(name, col, dflt = 'plain') { const k = pick(MATS, name, dflt), m = MATS[k]; return [m[0], color(col, color(m[1]))]; }

function wearing(t) { // colours of a freely posed body, part by part; "none" is bare
  const w = t.wear && typeof t.wear === 'object' ? t.wear : {}, skin = color(t.skin, [0.72, 0.5, 0.38]), c = (v, d) => (word(v) === 'none' || word(v) === 'bare' ? V(skin) : v ? V(color(v, [0.3, 0.3, 0.3])) : d), sh = 'vec3(.07,.055,.05)';
  return `else if(k<2.5)cl=vec3(.02);else if(k>21.5)cl=${c(w.gloves, V(skin))};else if(k>14.5&&k<15.5)cl=${w.hat ? c(w.hat, 'cl') : 'cl'};else if(k>20.5)cl=${c(w.sleeves ?? w.top, 'cl')};else if(k>18.5&&k<19.5)cl=${c(w.left_shoe ?? w.shoes, sh)};else if(k>17.5&&k<18.5)cl=${c(w.right_shoe ?? w.shoes, sh)};${w.top ? `if(k>10.5&&k<11.5)cl=${c(w.top, 'cl')};` : ''}${w.legs ? `if(k>11.5&&k<12.5)cl=${c(w.legs, 'cl')};` : ''}${w.hair && word(w.hair) !== 'none' ? `if(k>13.5&&k<14.5)cl=${c(w.hair, sh)};` : ''}`;
}
export function compose(feed, HEAD, PERSON) {
  const f = feed || {}, sky = f.sky && typeof f.sky === 'object' ? f.sky : {}, lib = new Set(), setup = [], ripples = [], fns = [], calls = [], mats = []; let slope = 0.9, n = 0;
  const under = !!f.underwater, inside = f.inside && typeof f.inside === 'object' ? f.inside : typeof f.inside === 'string' ? { shape: f.inside } : null, things = [], beams = [], extra = [], travel = f.auto ? 0 : num(f.travel, -80, 80, 0);
  const accent = color(f.color, [0.35, 0.75, 1]);
  const motes = [], plumes = [];
  for (const t of (Array.isArray(f.things) ? f.things : []).filter((x) => x && typeof x === 'object')) {
    const w = word(t.shape), at = vec(t.at, -400, 400, [0, 0, 8]);
    if (/^(traffic|convoy|lightstream|procession)/.test(w)) { if (beams.length < 5) beams.push([at, vec(t.to, -400, 400, [at[0] + 60, at[1], at[2]]), color(t.light || t.color, [1, 0.8, 0.5]).map((x) => x * 1.4), num(Array.isArray(t.size) ? t.size[0] : t.size, 0.03, 10, 0.35) / 2, 0, 0, [Math.round(num(t.count, 2, 60, 14)), num(t.speed, 0.05, 10, 1) * 0.03]]); continue; }
    if (/^(firefl|motes|wisps|swarm|sparks|glowbugs|lights$)/.test(w)) { if (motes.length < 2) motes.push([at, Array.isArray(t.size) ? vec(t.size, 0.2, 200, [10, 4, 10]) : [num(t.size, 0.5, 200, 12), num(t.size, 0.5, 200, 12) * 0.35, num(t.size, 0.5, 200, 12)], color(t.light || t.color, accent), Math.round(num(t.count, 3, 16, 12)), num(t.speed, 0, 6, 1)]); continue; }
    if (/^(fire|flame|bonfire|campfire|blaze|smoke|steam|mist|vapou?r|gas|cloud)s?$/.test(w)) {
      const hot = /fire|flame|blaze/.test(w), z = Array.isArray(t.size) ? vec(t.size, 0.1, 80, [1, 2, 1]) : [num(t.size, 0.1, 80, hot ? 1.2 : 2.4) * (hot ? 0.6 : 0.7), num(t.size, 0.1, 80, hot ? 1.2 : 2.4), 1];
      if (plumes.length < 3) { plumes.push([at, z[0] / 2, z[1], color(t.color || t.light, hot ? [1, 0.42, 0.1] : /smoke/.test(w) ? [0.42, 0.42, 0.43] : [0.95, 0.98, 1]), hot, num(t.speed, 0, 5, 1), t.slide]); if (hot && extra.length < 3) extra.push({ at: [at[0], at[1] + z[1] * 0.5, at[2] - z[0] * 0.4], c: color(t.color || t.light, [1, 0.5, 0.18]), p: Math.min(2.4, 0.7 + z[1] * 0.4), fl: false, lick: true, sl: !!t.slide, r: 0 }); } continue;
    }
    if (/^(beam|laser|lightning|plasmabeam|energybeam|tractorbeam|lightbeam)|^(arc|bolt|plasma)$/.test(w) || (w === 'ray' && t.to)) {
      // Light with no surface: weapon beams, tractor beams, arcs. The far end lights what it strikes.
      if (beams.length > 4) continue; const to = vec(t.to, -400, 400, [at[0], at[1] + 30, at[2]]), c = color(t.light || t.color, accent), r = num(Array.isArray(t.size) ? t.size[0] : t.size, 0.01, 30, 0.15) / 2, g = num(t.glow, 0.1, 4, 1.2);
      beams.push([at, to, c.map((x) => x * g), r, /lightning|arc|bolt/.test(w) || t.jagged ? 1 : 0, t.pulse || t.flicker ? 1 : 0, 0, t.slide]); if (extra.length < 2) extra.push({ sl: !!t.slide, at: [to[0], to[1] + 0.4, to[2] - 0.5], c, p: Math.min(g * 1.2, 3), fl: false, r: 0 }); continue;
    }
    if (/tank$|^tank|vat$|specimentube|cryotube/.test(w)) {
      // A specimen tank: base, cap and lit glass, with something inside if asked.
      const s = Array.isArray(t.size) ? vec(t.size, 0.2, 60, [1.3, 2.7, 1.3]) : ((h) => [h * 0.48, h, h * 0.48])(num(t.size, 0.2, 60, 2.7)), at2 = (y) => [at[0], at[1] + y, at[2]], lit = color(t.light || t.color, [0.35, 0.75, 0.6]), b = Math.min(s[1] * 0.13, 0.6), rp = { repeat: t.repeat, slide: t.slide };
      things.push({ shape: 'cylinder', at: at2(0), size: [s[0] * 1.12, b, s[2] * 1.12], mat: t.mat || 'metal', ...rp }, { shape: 'cylinder', at: at2(s[1] - b), size: [s[0] * 1.12, b, s[2] * 1.12], mat: t.mat || 'metal', ...rp }, { shape: 'cylinder', at: at2(b), size: [s[0], s[1] - 2 * b, s[2]], mat: 'glass', color: t.color || '#7fc4b0', ...rp });
      const h = word(t.holds); if (h && h !== 'none' && h !== 'empty') { const known = pick(BEINGS, h, ''), kind = known ? { shape: 'being', kind: h, pose: t.pose } : { shape: h, role: 'prisoner', kind: h, pose: t.pose || 'stand' }; things.push({ ...kind, at: at2(b + (s[1] - 2 * b) * 0.1), size: (s[1] - 2 * b) * 0.8, turn: t.turn, move: 'sway', speed: 0.5, ...rp }); }
      if (extra.length < 2) extra.push({ sl: !!t.slide, at: [at[0], at[1] + s[1] * 0.75, at[2] - s[2] * 0.25], c: lit, p: num(t.glow, 0, 3, 0.7), fl: !!t.flicker, r: 0 }); continue;
    }
    if (w === 'waterfall') t.mat ??= 'waterfall';
    if (/portal|stargate|gateway|wormhole|rift/.test(w) && t.open !== false && extra.length < 2) { const k = num(Array.isArray(t.size) ? Math.max(...t.size.map((x) => num(x, 0, 400, 0))) : t.size, 0.1, 400, 3.9) / 3.9; extra.push({ sl: !!t.slide, at: [at[0], at[1] + 1.95 * k, at[2] - 0.9 * k], c: color(t.light, accent), p: 1.2 * Math.max(1, k * k * 0.5), fl: false, r: 0 }); }
    if ((ALIAS[w] || w) === 'craft' && at[1] > 4 && !Array.isArray(t.turn) && /triangle|saucer|disc/.test(word(t.kind || w))) {
      // Aloft and seen from below, a flat craft banks a little, so its shape can be read. Triangles carry the lamp everyone reports.
      const tri = /triangle/.test(word(t.kind)), s = Array.isArray(t.size) ? Math.max(...t.size.map((x) => num(x, 0, 400, 0))) : num(t.size, 0.1, 400, tri ? 3 : 5.4); things.push({ ...t, turn: [num(t.turn, -720, 720, 0) + (tri ? 24 : 0), tri ? 38 : 14, tri ? 7 : 5] });
      if (tri && beams.length < 5 && !/cross|fly|approach|pass/.test(word(t.move))) { const p = [at[0], at[1] - s * 0.02, at[2] - s * 0.15]; beams.push([p, [p[0], p[1] + 0.05, p[2]], t.light ? color(t.light, accent) : [1, 0.55, 0.3], s * 0.045, 0, 0]); } continue;
    }
    if ((ALIAS[w] || w) === 'being' && /down|lie|lying|table/.test(word(t.pose))) { const h = num(t.size, 0.1, 60, 1.5), y = Array.isArray(t.turn) ? num(t.turn[0], -720, 720, 0) : num(t.turn, -720, 720, 0); things.push({ ...t, pose: 'stand', at: [at[0], at[1] - h / 2 + 0.16 * h, at[2]], turn: [y, -90, 0] }); continue; }
    if ((ALIAS[word(t.shape)] || word(t.shape)) === 'window') { const s = vec(t.size, 0.05, 80, [2, 1.4, 0.3]); things.push({ ...t, shape: 'box', size: [s[0], s[1], 3], cut: true, round: 0, dz: 0 }, { ...t, shape: 'frame', size: [s[0] * 1.06, s[1] * 1.06, 0.45], mat: t.mat || 'metal', cut: false }); } else things.push(t);
  }
  for (const t of things.slice(0, 30)) {
    let shape = word(t.shape); shape = FREE.test(shape) || shape in SOLID || shape in KIT || shape === 'tube' ? shape : ALIAS[shape] || pick(KIT, shape, '') || pick(SOLID, shape, '') || ALIAS[Object.keys(ALIAS).find((k) => k.length > 2 && shape.includes(k))] || 'box';
    if (t.shape && KIT[shape]) t.kind ??= word(t.shape); if (KIT[shape]?.person) t.role ??= word(t.shape);
    const at = vec(t.at, -400, 400, [0, 0, 8]), kit = KIT[shape], id = ++n; let box, expr, scale = 1, cy, grown = 1;
    if (shape === 'tube') {
      const to = vec(t.to, -400, 400, [at[0], at[1] + 2, at[2]]), r = num(Array.isArray(t.size) ? t.size[0] : t.size, 0.01, 60, 0.16) / 2, mid = at.map((x, i) => (x + to[i]) / 2), h = at.map((x, i) => (to[i] - x) / 2), len = Math.hypot(...h), sag = num(t.sag, 0, 30, 0);
      box = [2 * len + 2 * r, 2 * len + 2 * r + sag, 2 * len + 2 * r]; at.splice(0, 3, ...mid); cy = 0;
      expr = D1(sag ? `(cap(q+vec3(0,${F(sag)}*(1.-min(dot(q,q)/${F(Math.max(len * len, 0.01))},1.)),0),${V(h.map((x) => -x))},${V(h)},${F(r)}))*.7` : `cap(q,${V(h.map((x) => (len < 0.01 ? -0.01 : -x)))},${V(h.map((x) => (len < 0.01 ? 0.01 : x)))},${F(r)})`);
    } else if (kit) {
      box = typeof kit.box === 'function' ? kit.box(t) : kit.box; const want = posed(t) && kit.person !== undefined || posed(t) && shape === 'being' ? 0 : Array.isArray(t.size) ? Math.max(...t.size.map((x) => num(x, 0, 400, 0))) : num(t.size, 0.02, 400, 0); if (want > 0) scale = Math.max(want / Math.max(...box), 0.01);
      (kit.lib || []).forEach((l) => lib.add(l)); expr = kit.call(t);
      if (posed(t) && /^(person|astronaut|being)$/.test(shape)) { // the body the game master described
        const kd = LOOKS[pick(BEINGS, t.kind, 'grey')] || LOOKS.grey, role = pick(ROLES, t.role, 'civilian'), wear = t.wear && typeof t.wear === 'object' ? t.wear : {}, own = t.joints || solve(t), step = tread(t, travel, sizeOf(t)), stirs = step?.able && (/gAm=(?!0\.;)/.test(step.at) || (t.scatter && /walk|cross|roam/.test(`${word(t.pose)} ${word(t.move)}`))), how = stirs ? { gait: t.repeat || t.scatter ? ' ' : `${step.at}gSt/=${F(sizeOf(t))};`, each: !!(t.repeat || t.scatter) } : {}, g = figure(id, t, own, shape === 'being' ? { thin: kd[1], big: kd[2], ...how } : { ...how, hat: shape === 'person' && (ROLES[role] === 1 || ROLES[role] === 5) && word(wear.hat) !== 'none', bald: shape === 'astronaut' || word(wear.hair) === 'none' }); scale = shape === 'being' ? kd[0] / 1.78 : role === 'child' ? 0.66 : 1; if (num(t.size, 0.05, 60, 0)) { const w = (num(t.size, 0.05, 60, 0) / (shape === 'being' ? kd[0] : role === 'child' ? 1.2 : 1.8)); scale *= w; box = box.map((x) => x * w); }
        fns.push(g.decl, g.src); if (g.set) setup.push(g.set); expr = shape === 'person' ? `b${id}(q)` : shape === 'being' ? `bb${id}(q)` : `ba${id}(q)`; box = box.map((x) => x / scale);
        if (shape === 'being') fns.push(`vec2 bb${id}(vec3 p){vec2 r=b${id}(p);return vec2(r.x,r.y>1.5&&r.y<2.5?2.:0.);}`); if (shape === 'astronaut') { const j = (t.joints || solve(t))[0], hp = V([-j.head[0], j.head[1] + 0.01, -j.head[2]]), fc = V([-j.face[0], j.face[1], -j.face[2]]), bk = V([-(j.chest[0] - j.face[0] * 0.2), j.chest[1] - 0.18, -(j.chest[2] - 0.22)]); fns.push(`vec2 ba${id}(vec3 p){vec2 r=vec2(b${id}(p).x-.045,0.);float h=length(p-${hp})-.175;if(h<r.x)r=vec2(h,dot(p-${hp},${fc})>.03?2.:0.);float b=box(p-${bk},vec3(.16,.24,.09))-.03;return b<r.x?vec2(b,1.):r;}`); }
      }
      cy = (box[1] * scale) / 2; box = box.map((x) => x * scale); grown = scale;
    } else if (FREE.test(shape)) { box = free(t, shape).box; const src = drawn(t, shape, id); fns.push(src); expr = `o${id}(q)`; cy = box[1] / 2 + (shape === 'path' ? free(t, shape).low : 0); slope = Math.min(slope, 0.85);
    } else {
      box = solidBox(t, shape);
      const e = SOLID[shape](box.map((x) => x / 2), t); expr = Array.isArray(e) ? e[0] : e; if (Array.isArray(e)) lib.add(e[1]); cy = box[1] / 2;
    }
    if (word(t.move) === 'pass') { const zs = t.repeat && typeof t.repeat === 'object' ? Math.abs(num(Array.isArray(t.repeat.step) ? t.repeat.step[2] : t.repeat.step, -200, 200, 0)) : 0; t.slide = 0; t.passBy = [num(t.speed, 0, 80, travel || 12), zs > 0.5 ? zs : num(t.range, 2, 400, 120)]; }
    const [yaw, pitch, roll] = (Array.isArray(t.turn) ? vec(t.turn, -720, 720, [0, 0, 0]) : [num(t.turn, -720, 720, 0), 0, 0]).map((d) => (d * Math.PI) / 180);
    const size = LEGS.test(shape) ? sizeOf(t) : 1, legs = tread(t, travel, size), many = !!(t.repeat || t.scatter); let slip = t.slide === 'far' ? `p.z+=${F(at[2] * 0.6)}*(1.-exp(-uW/${F(Math.max(at[2] * 5, 1))}));` : t.slide ? 'p.z+=uW;' : ''; if (legs && !t.scatter) slip += legs.go + (legs.spin && !many ? `p.xz=vec2(${F(at[0])},${F(at[2])})+rot(${legs.spin})*(p.xz-vec2(${F(at[0])},${F(at[2])}));` : ''); else if (t.ride) slip += along(t, travel); let R = Math.hypot(...box) / 2, bound = R; const c = [at[0], at[1] + cy, at[2]], mv = t.ride || (legs && /^(walk|approach|roam|circle|wander|cross)$/.test(word(t.move))) ? '' : word(t.move), sp = num(t.speed, 0, 20, 1), lines = [`vec3 q=p-${V(c)};`]; if (legs && !legs.at.includes('gAm=0.')) bound += 0.25 * size; if (legs) lines.unshift(`${t.scatter ? 'gAm=0.;' : legs.at}gSt/=${F(grown)};`); if (legs && t.repeat) lines.push('vec3 qo=q;');
    const amp = Math.min(R * 0.12, 0.6);
    if (mv === 'bob' || mv === 'hover') { lines.push(`q.y-=${F(amp)}*sin(uT*${F(0.7 * sp)}+${F(id)});`); bound += amp; } else if (mv === 'sway' || mv === 'drift') { lines.push(`q.xy-=${F(amp)}*vec2(sin(uT*${F(0.31 * sp)}+${F(id)}),.4*sin(uT*${F(0.43 * sp)}));`); bound += amp * 1.1; } else if (mv === 'roam' || mv === 'circle' || mv === 'wander') { const d = num(t.range, 0.5, 200, 8), w = 0.09 * sp * Math.min(1, 8 / d); lines.push(`{float a=uT*${F(w)}+${F(id * 1.7)};q.xz-=${F(d)}*vec2(cos(a),sin(a));q.xz=vec2(-sin(a)*q.z*0.+q.x*cos(a)+q.z*sin(a),q.x*sin(a)-q.z*cos(a));}`); bound += d; } else if (mv === 'cross' || mv === 'fly' || mv === 'approach') { const d = num(t.range, 0.5, 200, 12); lines.push(mv === 'approach' ? `q.z+=${F(d)}*(1.-exp(-max(uT-11.,0.)*${F(0.12 * sp)}));` : `q.x-=${F(d)}*sin(uT*${F(0.12 * sp)});`); bound += d; }
    if (t.passBy) { lines.push(`q.z+=mod(uT*${F(t.passBy[0])},${F(t.passBy[1])});`); bound += t.passBy[1]; }
    const pre = [];
    if (yaw) pre.push(`q.xz=rot(${F(-yaw)})*q.xz;`); if (pitch) pre.push(`q.yz=rot(${F(pitch)})*q.yz;`); if (roll) pre.push(`q.xy=rot(${F(roll)})*q.xy;`); if (mv === 'walk') { const g = gait(t); bound += g.range; pre.push(`{float a=mod(max(uT-11.,0.)*${F(g.speed / g.range)}+${F(g.h)},2.);q.z+=(a<1.?a:2.-a)*${F(g.range)};q.xz=rot(3.14159*(smoothstep(${F(-g.h)},${F(g.h)},a)+smoothstep(${F(1 - g.h)},${F(1 + g.h)},a)+smoothstep(${F(2 - g.h)},${F(2 + g.h)},a)-1.))*q.xz;}`); } if (mv === 'spin') pre.push(`q.xz=rot(uT*${F(0.35 * sp)})*q.xz;`);
    const rep = t.repeat && typeof t.repeat === 'object' && !Array.isArray(t.repeat) ? t.repeat : null, sc = t.scatter && typeof t.scatter === 'object' ? t.scatter : Number.isFinite(+t.scatter) && t.scatter ? { count: t.scatter } : null; let edge = '', endless = '', wide = 0;
    if (sc) {
      const cnt = Math.round(num(sc.count ?? sc.n, 2, 400, 12)), side = Math.max(1, Math.round((Math.sqrt(cnt) - 1) / 2)), area = num(sc.area ?? sc.radius, R * 2, 800, Math.max(R * 2.6 * (side * 2 + 1), 20)), cell = Math.max(area / (side * 2 + 1), R * 2.3), j = Math.max(cell / 2 - R * 1.15, 0) * 0.85, own = legs && legs.able && (word(t.pose) === 'walk' || /^(walk|cross|roam|wander|circle)$/.test(word(t.move))) ? Math.max(2, Math.min(cell * 1.5, 6)) : 0, tour = own > 0, pace = gait({ ...t, range: own }), count = Math.max(1, Math.round(own / (0.62 * size)));
      const lane = t.slide && Array.isArray(t.lane) ? t.lane : null; if (lane) endless = `max(abs(p.x-${F(c[0])})-${F(cell * (side + 0.5) + R)},abs(p.y-${F(c[1])})-${F(R * 1.3)})`; if (tour) lines.push(`${yaw && !lane ? `q.xz=rot(${F(-yaw)})*q.xz;` : ''}float ta=mod(max(uT-11.,0.)*${F(pace.speed / own)}+2.*h2(vec2(clamp(floor(q.x/${F(cell)}+.5),${F(-side)},${F(side)}),${F(id * 3.1)})),2.);q.z+=((ta<1.?ta:2.-ta)-.5)*${F(own)};`); /* a crowd on foot goes in streams, one way and the other */ lines.push(`vec2 ce=${lane ? `vec2(clamp(floor(q.x/${F(cell)}+.5),${F(-side)},${F(side)}),clamp(floor(q.z/${F(cell)}+.5),floor((uW-${F(c[2] + 14)})/${F(cell)}),floor((uW+${F(100 - c[2])})/${F(cell)})))` : `clamp(floor(q.xz/${F(cell)}+.5),${F(-side)},${F(side)})`};q.xz-=ce*${F(cell)};float eb=${F(cell / 2)}-max(abs(q.x),abs(q.z));float hs=h2(ce+${F(id * 7.3)});${lane ? `{float x=ce.x*${F(cell)}+${F(at[0])}+(hs-.5)*${F(2 * j)};if(x>${F(lane[0] - R * 0.8)}&&x<${F(lane[1] + R * 0.8)})q.y+=999.;}` : `if(length(${tour && yaw ? `rot(${F(yaw)})*` : ''}(ce*${F(cell)})+${`vec2(${F(at[0])},${F(at[2])})`})<${F(Math.min(R * 0.8 + 2.5, 14) + own / 2)})q.y+=999.;`}q.xz-=(vec2(hs,h2(ce*1.7+${F(id)}))-.5)*${F(2 * (tour ? Math.max(j, cell / 2 - 0.6 * size, 0) : j))};${tour ? '' : 'q.xz=rot(hs*6.3)*q.xz;'}${tour ? `{q.xz=rot(gTurn(ta,${F(Math.min(0.3 / own, 0.3))}))*q.xz;gPh=ta*${F(count / 2)}+hs;gSt=${F(own / count / grown)};gAm=1.;gRn=0.;}` : ''}gK=${legs ? '.93+.14*fract(hs*17.)' : '.55+.6*fract(hs*17.)'};q.y+=${F(cy)};q/=gK;q.y-=${F(cy)};`);
      edge = `if(eb>0.)d.x=min(d.x,eb+${F(cell * 0.12)});`; bound += cell * side * 1.5 + j + own / 2; if (tour && yaw) pre.shift(); /* the streams are turned already */ slope = Math.min(slope, 0.85);
    } else if (rep) {
      const cn = Array.isArray(rep.count ?? rep.n) ? vec(rep.count ?? rep.n, 1, 60, [1, 1, 1]).map(Math.round) : null, st = Array.isArray(rep.step) ? vec(rep.step, -200, 200, [0, 0, 0]) : [0, 0, num(rep.step, -200, 200, box[2] * 1.6)], k = Math.round(num(rep.count ?? rep.n, 1, 60, 5));
      const axes = [0, 1, 2].filter((i) => Math.abs(st[i]) > 0.01); const diag = !cn && axes.length > 1;
      const long = shape === 'tube' ? (vec(t.to, -400, 400, [0, 0, 0])).map((x, i) => Math.abs(x - vec(t.at, -400, 400, [0, 0, 8])[i]) + 0.05) : yaw ? [Math.max(box[0], box[2]), box[1], Math.max(box[0], box[2])] : box; // copies wider than the space between them overlap: the nearest one alone would be cut off at the edge of its place
      if (!kit && !cn && axes.length) wide = Math.min(6, Math.max(0, Math.ceil((Math.min(...axes.map((i) => long[i] / Math.abs(st[i]))) - 1.02) / 2))); const near = wide ? '+gRo' : '';
      if (diag) { const L2 = st.reduce((a, x) => a + x * x, 0); lines.push(`q-=${V(st)}*clamp(floor(dot(q,${V(st)})/${F(L2)}+.5)${near},0.,${F(k - 1)});`); bound += Math.sqrt(L2) * k; } else for (const i of axes) { const m = cn ? cn[i] : k, s = Math.abs(st[i]); lines.push(`q.${'xyz'[i]}-=${F(st[i])}*clamp(floor(q.${'xyz'[i]}/${F(st[i])}+.5)${near},0.,${F(m - 1)});`); bound += s * m; }
      slope = Math.min(slope, 0.85);
    }
    if (legs && rep && !sc) { lines.push('qo-=q;gPh+=fract(dot(qo,vec3(.37,.71,.53))*1.7);'); if (legs.spin) pre.push(`q.xz=rot(${legs.spin})*q.xz;`); }
    const tw = num(t.twist, -3, 3, 0), wp = num(t.warp, 0, 1, 0); if (tw) { pre.push(`q.xz=rot(q.y*${F(tw / Math.max(box[1], 0.5))}*3.)*q.xz;`); }
    if (kit) { if (scale !== 1) pre.push(`q/=${F(scale)};`); pre.push(`q.y+=${F(cy / scale)};`); }
    const mul = (tw ? 0.6 : 1) * (wp ? 0.7 : 1); const disp = wp ? `d.x+=${F(wp * Math.min(...box) * 0.35 / scale)}*(n3(q*${F((2.2 / Math.max(Math.min(...box), 0.05)) * scale)}+${F(id)})-.5);` : '';
    fns.push(`vec3 q${id}(vec3 p){gK=1.;${slip}${lines.join('').replace('float eb=', 'gB=')}${pre.join('')}return q;}`.replaceAll('eb', 'gB'));
    fns.push(`vec2 d${id}(vec3 p){vec3 p0=p;${endless ? '' : slip}float b=${endless || `length(p-${V(c)})-${F(bound)}`};if(b>.6)return vec2(b,0.);vec3 q=q${id}(p0);gWk=${t.stride ? '1.' : '0.'};${kit?.pre ? kit.pre(t) : ''}vec2 d=${expr};${wide ? `for(int i=1;i<=${wide};i++)for(int j=0;j<2;j++){gRo=j==0?float(i):-float(i);q=q${id}(p0);vec2 e=${expr};if(e.x<d.x)d=e;}gRo=0.;` : ''}${disp}d.x*=${F(scale * mul)}*gK;${edge.replaceAll('eb', 'gB')}return d;}`);
    const k = num(t.blend, 0, 6, 0), isGlass = !t.cut && matOf(t.mat, t.color, kit ? kit.mat : 'plain')[0] === 8;
    const veil = !t.cut && (pick(MATS, t.mat, '') && matOf(t.mat)[0] === 32 || t.solid === false) ? num(t.opacity, 0.15, 0.95, 0.55) : 0; if (t.ripple && ripples.length < 3) { const rp = typeof t.ripple === 'object' ? t.ripple : {}; ripples.push([c, color(rp.color || t.light, [0.6, 0.75, 1]), num(rp.speed, 0.1, 6, 1)]); }
    calls.push(t.cut ? `r.x=max(r.x,-d${id}(p).x);` : `${veil ? `if(fract(gDi+${F((id * 0.381966) % 1)})<${F(veil)}){` : ''}${isGlass ? 'if(gG<.5){' : ''}d=d${id}(p);${k ? `{float o=r.x;r.x=smin(o,d.x,${F(k)});if(d.x<o)r.y=${F(id * 32)}+d.y;}` : `if(d.x<r.x)r=vec2(d.x,${F(id * 32)}+d.y);`}${isGlass ? '}' : ''}${veil ? '}' : ''}`);
    if (t.cut) continue;
    const [mk, mc] = matOf(t.mat, t.color, kit ? kit.mat : 'plain'), base = t.color || !kit?.color ? mc : color(kit.color), glow = t.glow === true ? 0.7 : num(t.glow, 0, 3, mk === 18 ? 1 : t.pulse ? 0.8 : 0), lc = color(t.light, t.glow && t.color ? base : accent), heat = num(t.heat, 0, 1, kit?.heat ?? (glow ? 0.8 : 0.16)); let s = `surf(${F(mk)},q,l,${V(base)},${V(lc)},${F(glow)},${F(mk === 17 && t.light ? id + 900 : id)});gH=${F(heat)};`;
    if (shape === 'person') s = `vec3 cl=${t.color ? V(base) : `cloth(${F(ROLES[pick(ROLES, t.role, 'civilian')])})`};if(k>12.5&&k<13.5)cl=${V(color(t.skin, [0.72, 0.5, 0.38]))};else if(k>11.5&&k<12.5)cl*=.7;else if(k>13.5&&k<14.5)cl=vec3(.07,.055,.05);${posed(t) ? wearing(t) : 'else if(k>15.5)cl=vec3(.7);'}surf(${pick(MATS, t.mat, '') && matOf(t.mat)[0] >= 32 ? F(matOf(t.mat)[0]) : 'k>12.5&&k<13.5||k>21.5?0.:11.'},q,l,cl,vec3(0),0.,${F(id)});gH=k>12.5&&k<13.5?.97:.72;`;
    else if (shape === 'being') { const kd = BEINGS[pick(BEINGS, t.kind, 'grey')], sk = t.color ? V(base) : ['vec3(.46,.47,.44)', 'vec3(.78,.75,.7)', 'vec3(.27,.29,.17)', 'vec3(.68,.6,.55)', 'vec3(.6,.8,1.)', 'vec3(.012)'][kd]; s = `surf(k>1.5?20.:9.,q*3.,l,${sk},${V(lc)},${F(kd === 4 ? 0.04 : glow)},${F(id)});${kd === 4 ? `{vec3 e=q-vec3(0,1.2,0);gAl*=.42;gEm+=${t.color ? V(base) : 'vec3(.6,.8,1.)'}*(.05+.75*exp(-dot(e,e)*11.)+.3*smoothstep(.05,.0,abs(fbm(q.xy*vec2(7.,4.)+uT*.04)-.5)));}` : ''}if(k>1.5){gAl=vec3(.006);gSp=1.;gGs=50.;}${kd === 5 ? 'gSp=0.;gAl=vec3(.004);' : ''}gH=${F(heat)};`; } else if (kit?.parts) for (const [part, m] of Object.entries(kit.parts)) {
      const P = { bloom: `gAl=${V(lc)}*.4;gSp=.4;gEm=${V(lc)}*${F(t.glow === 0 ? 0.05 : num(t.glow, 0, 3, 0.9))}*(.75+.25*sin(uT*.9+q.x));`, turf: `surf(${F(matOf(t.top, t.topColor, 'grass')[0])},q,l,${V(matOf(t.top, t.topColor, 'grass')[1])},${V(lc)},0.,1.);`, rift: `{vec2 g=q.xy-vec2(0,1.95);float r=length(g);vec2 s=rot(r*2.2-uT*.5)*g;float w=fbm(s*1.7+uT*.15),z=fbm(s*4.-uT*.3);gAl=vec3(.01);gSp=0.;gGs=1.;gRf=0.;gEm=mix(${V(lc.map((x) => x * 0.25))},${V(t.color ? base : [0.02, 0.03, 0.05])},smoothstep(1.5,.2,r))+${V(lc)}*(smoothstep(.45,.8,w)*.9+pow(z,4.)*1.6+exp(-abs(r-1.5)*7.)*1.5);}`, beacon: `surf(18.,q,l,vec3(1.,.15,.08),vec3(1.,.1,.05),step(.5,fract(uT*.7))*1.6,1.);`, panel: 'surf(0.,q,l,vec3(.03,.05,.14),vec3(0),0.,1.);vec2 g=abs(fract(q.xy*5.)-.5);gAl+=.12*step(.44,max(g.x,g.y));gSp=.8;gGs=40.;', buttons: `surf(0.,q,l,vec3(.05),vec3(0),0.,1.);vec2 g=q.xz*vec2(14.,14.);float o=h2(floor(g));gEm=step(.62,o)*smoothstep(.36,.26,length(fract(g)-.5))*mix(${V(lc)},vec3(1.,.4,.1),step(.86,o))*(.5+.5*step(.3,fract(uT*.4*o+o*9.)));`, box: 'surf(0.,q,l,mix(vec3(.35,.24,.14),vec3(.25,.28,.27),h2(floor(vec2(q.x*2.5+2.5,q.y/.6)))),vec3(0),0.,1.);', eye: 'surf(20.,q,l,vec3(.01),vec3(0),0.,1.);gSp=1.;gGs=60.;', light: 'surf(18.,q,l,vec3(1.,.93,.75),vec3(1.,.93,.75),1.6,1.);', black: 'surf(20.,q,l,vec3(.025),vec3(0),0.,1.);' }[m] || `surf(${F(MATS[m]?.[0] ?? 0)},q,l,${V(m === 'leaf' ? color(t.leaves || t.leaf, color(MATS.leaf[1])) : color(MATS[m]?.[1] || '888888'))},${V(lc)},${F(m === 'screen' ? Math.max(glow, 0.8) : 0)},${F(id)});`;
      s += `if(k>${F(part - 0.5)}&&k<${F(+part + 0.5)}){${P}${+part === 3 ? 'gH=1.;' : ''}}`;
    }
    if (t.pulse) s += `gEm*=.1+1.3*pow(.5+.5*sin(uT*${F(num(t.pulse === true ? 0.5 : t.pulse, 0.05, 6, 0.5) * 6.283)}),2.);`;
    mats.push(`${mats.length ? 'else ' : ''}if(i<${F(id + 0.5)}){vec3 q=q${id}(p),l=normalize(q${id}(p+n*.01)-q+1e-6);${s}}`);
  }

  // surroundings
  const gName = word(f.ground), hasGround = gName !== 'none' && (!!f.ground || !!inside), [gk, gc] = matOf(gName === 'none' ? '' : f.ground, f.groundColor, inside ? 'concrete' : 'sand'), hills = inside ? 0 : num(f.hills, 0, 1, 0.25), water = gk === 13, soft = [5, 6, 22, 23, 24].includes(gk);
  let env = '', wallMat = null;
  if (hasGround) env += `{float g=p.y;${travel ? `vec3 o=p;p.z+=uW;` : ''}${water ? 'if(g<1.2)g-=.05*sin(p.x*.9+uT*1.1)+.04*sin(p.z*1.3-uT*.8+p.x*.4)+.03*vn(p.xz*2.+uT*.5);' : soft ? 'if(g<.4)g-=.09*vn(p.xz*.8)+.025*vn(p.xz*4.);' : ''}${hills && !water ? `float a=smoothstep(12.,70.,length(${travel ? 'o' : 'p'}.xz-vec2(0,4.)));if(p.y<${F(hills * 45)}*a+1.)g-=${F(hills * 40)}*a*(vn(p.xz*.035+3.)*vn(p.xz*.021)*1.5+.12*vn(p.xz*.13));` : ''}${inside && (Array.isArray(sky.bodies) || num(sky.stars, 0, 1, 0) > 0) ? `g=max(g,box(vec3(p.x,0.,p.z-${F(vec(inside.size, 1.2, 300, [7, 3.2, 12])[2] / 2)}),${V([vec(inside.size, 1.2, 300, [7, 3.2, 12])[0] / 2 + 0.3, 1, vec(inside.size, 1.2, 300, [7, 3.2, 12])[2] / 2 + 0.8])}));` : ''}r=vec2(g${hills && !water ? '*.7' : ''},1.);${travel ? 'p=o;' : ''}}`;
  const isz = inside ? vec(inside.size, 1.2, 300, [7, 3.2, 12]) : [7, 3.2, 12], ish = inside ? pick({ room: 1, corridor: 1, tunnel: 1, cave: 1, dome: 1, tube: 1, hall: 1, ship: 1 }, inside.shape, 'room') : '';
  const ribbed = !!inside && (ish === 'ship' ? inside.ribs !== false : !!inside.ribs), RS = ribs(inside), beat = inside?.pulse ? (inside.pulse && typeof inside.pulse === 'object' ? inside.pulse : { rate: inside.pulse === true ? 0.5 : inside.pulse }) : null, beatC = beat ? color(beat.color ?? inside.light, accent) : accent;
  if (inside) {
    const [w, h, d] = isz, R = Math.max(w, h) / 2, org = ish === 'cave' || ish === 'ship'; wallMat = matOf(inside.mat, inside.color, ish === 'cave' ? 'rock' : ish === 'ship' ? 'organic' : 'plaster');
    let e; if (ish === 'room' || ish === 'corridor' || ish === 'hall') e = `vec3 c=p-${V([0, h / 2, d / 2 - 0.5])};float o=max(-box(c,${V([w / 2, h / 2 + 0.01, d / 2 + 0.5])}),box(c,${V([w / 2 + 0.35, h / 2 + 0.35, d / 2 + 0.85])}));${ribbed ? `o=min(o,max(rib(p.z)-.13,-box(vec3(c.xy,0.),${V([w / 2 - Math.min(0.32, w * 0.08), h / 2 - Math.min(0.3, h * 0.09), 9])})));` : ''}`;
    else if (ish === 'dome') e = `float l=length((p-${V([0, 0, d * 0.44])})/${V([w / 2, h, d * 0.56 + 1])})-1.;float o=max(-l,l-.06)*${F(Math.min(w / 2, h, d * 0.56 + 1) * 0.8)};`;
    else e = `float l=(length(vec2(p.x/${F(w / 2)},(p.y-${F(h * 0.42)})/${F(h * 0.58)}))-1.)*${F(Math.min(w / 2, h * 0.58) * 0.85)};${org ? `l+=${F(R * (ish === 'cave' ? 0.55 : ribbed ? 0.1 : 0.12))}*(n3(p*${F(1.6 / R)}+2.)-.5)+${F(R * (ribbed && ish !== 'cave' ? 0.03 : 0.08))}*n3(p*${F(6 / R)});l=smin(l,length(vec2(p.x,max(p.y-${F(Math.min(1.4, h * 0.36))},0.)))-${F(Math.min(w * 0.31, 3.4))},${F(Math.min(0.5, h * 0.12))});` : ''}${ribbed ? `l+=${F(Math.min(0.13 * R, RS * 0.17))}*smoothstep(${F(RS * 0.24)},${F(RS * 0.05)},rib(p.z${travel ? `+uW` : ''}));` : ish === 'cave' ? '' : `l+=${F(R * 0.06)}*smoothstep(.36,.42,abs(fract((p.z${travel ? `+uW` : ''})/${F(Math.max(R * 0.9, 1.2))})-.5));`}float o=max(max(-l,l-.4),-1e3);o=max(min(o,max(abs(p.z-${F(d)})-.15,l)),p.z-${F(d + 0.3)});`;
    env += `{${e}if(o<r.x)r=vec2(o,2.);}`; if (org) slope = Math.min(slope, ribbed ? 0.58 : 0.7);
  }
  const lamps = (Array.isArray(f.lamps) ? f.lamps : []).filter((x) => x && typeof x === 'object').slice(0, 5).map((l) => ({ at: vec(l.at, -400, 400, [0, 3, 5]), c: color(l.color, [1, 0.9, 0.75]), p: num(l.power, 0, 4, 1), fl: !!l.flicker, sl: !!l.slide, pu: num(l.pulse === true ? 0.5 : l.pulse, 0, 6, 0), r: num(l.reach, 0.5, 200, 0) })).concat(extra).slice(0, 6);
  const lightObj = f.light && typeof f.light === 'object' ? f.light : {}, view = viewpoint(f), lampy = num(f.lamp, 0, 2, view.lamp || 0);
  if (inside && !lamps.length && !lampy) lamps.push({ at: [0, isz[1] * 0.92, isz[2] * 0.45], c: color(lightObj.color, [1, 0.95, 0.85]), p: num(lightObj.power, 0, 3, 1), fl: false, r: 0 });
  const top = color(sky.top, under ? [0.02, 0.1, 0.13] : [0.012, 0.016, 0.03]), low = color(sky.low ?? sky.horizon, under ? [0.004, 0.03, 0.04] : top.map((x) => x * 2 + 0.01));
  const sunO = sky.sun && typeof sky.sun === 'object' ? sky.sun : {}, dir = (a, d) => { const [z, e] = vec(a, -360, 360, d).map((x) => (x * Math.PI) / 180); return [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)]; };
  const sunD = dir(sunO.at || lightObj.at, [-50, 35]), sunC = color(sunO.color ?? lightObj.color, [1, 0.95, 0.86]), bright = top.reduce((a, b) => a + b) / 3 + low.reduce((a, b) => a + b) / 3, sunP = num(lightObj.power ?? sunO.power, 0, 3, inside ? 0.7 : under ? 0.15 : bright > 0.25 ? 1.1 : sky.sun ? 1 : 0.14), sunSz = num(sunO.size, 0, 40, 1.2), amb = num(f.ambient, 0, 1, inside ? 0.22 : 0.35);
  const bodies = (Array.isArray(sky.bodies) ? sky.bodies : []).filter((x) => x && typeof x === 'object').slice(0, 4).map((b, i) => { const k = { planet: 0, moon: 1, gas: 2, earth: 3, blackhole: 4, hole: 4, galaxy: 5, star: 6, sun: 6 }[pick({ planet: 1, moon: 1, gas: 1, earth: 1, blackhole: 1, hole: 1, galaxy: 1, star: 1, sun: 1 }, b.kind, 'planet')]; const at = k === 3 && Array.isArray(b.city) ? [num(b.city[0], -0.95, 0.95, 0), num(b.city[1], -0.95, 0.95, 0)] : [9, 9]; return `gC=vec2(${F(at[0])},${F(at[1])});gN=${b.night ? '1.' : '0.'};c=body(c,d,uO[${i}].xyz,uO[${i}].w,${F(k)},${V(color(b.color, [0.6, 0.5, 0.42]))},${b.ring ? '1.' : '0.'},${F(i + 1)});`; });
  const fogO = f.fog && typeof f.fog === 'object' ? f.fog : { density: typeof f.fog === 'number' ? f.fog : undefined }, fogD = num(fogO.density, 0, 1, under ? 0.5 : inside ? 0.05 : 0.06), fogC = color(fogO.color, under ? low.map((x) => x + 0.012) : low), part = pick(NOISE_DUST, f.air, ''), pk = part ? NOISE_DUST[part] : -1;
  // Rain and snow stay outdoors: from inside a room they show only through a window.
  const wet = part === 'rain' || part === 'snow', grey = wet || num(sky.clouds, 0, 1, 0) > 0.6, [ok, oc] = matOf(f.outside, f.outsideColor, 'sand');
  const out = inside ? `float outd(vec3 p){vec3 a=abs(p-${V([0, isz[1] / 2, isz[2] / 2 - 0.5])})-${V([isz[0] / 2 + 0.55, isz[1] / 2 + 0.55, isz[2] / 2 + 1.05])};return step(0.,max(a.x,max(a.y,a.z)));}` : '';
  if (!calls.length && !env && gName !== 'none' && !under) env = 'r=vec2(p.y,1.);';
  const stars = num(sky.stars, 0, 1, bright < 0.09 && !under ? 0.6 : 0), layer = (n, p, z, g, s) => `q=e*${F(n)};o=h2(floor(q)+${F(s)});c+=step(${F(1 - p)},o)*smoothstep(${F(z)},.0,length(fract(q)-.5-(vec2(fract(o*371.),fract(o*713.))-.5)*${F(Math.max(0, 0.9 - z * 1.4))}))*mix(vec3(1.,.8,.6),vec3(.7,.85,1.),fract(o*91.))*(.12+1.25*pow(fract(o*57.),2.5))*${F(g)};`;
  const starry = stars > 0 ? `{vec3 a=abs(d);vec2 e=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y:d.xy/a.z,q;float o;${layer(70, 0.05 * stars, 0.32, 1, 3)}${stars > 0.3 ? layer(120, 0.09 * stars, 0.36, 0.9, 11) : ''}${stars > 0.75 ? layer(190, 0.14, 0.5, 0.42, 29) + `{float z=dot(d,normalize(vec3(.42,.72,-.36))),w=exp(-z*z*14.),k=fbm(d.xy*4.+d.z*3.);c+=vec3(.62,.68,.95)*w*(.05+.2*k*k);${layer(210, 0.2, 0.36, 0.8, 47).replace('c+=', 'c+=w*')}c*=1.-.45*w*smoothstep(.52,.72,fbm(d.yz*7.+d.x*5.));}` : ''}c+=.03*${F(stars)}*vec3(.7,.75,1.)*pow(fbm(d.xy*3.+d.z*2.),3.)*4.;}` : '';
  const high = f.below && f.flight ? airGLSL(f, bright, low) : '';
  const src = `${HEAD}${PERSON}
uniform vec3 uE,uF;uniform vec4 uK;uniform vec4 uO[4];uniform float uW;float gRo,gK,gB,gG,gT,gSp,gGs,gRf,gH;vec3 gAl,gEm;
${[...lib].map((l) => LIB[l]).join('\n')}
float gDi;
${fns.join('\n')}
float rib(float z){float s=${F(RS)};return abs(mod(z+s*.5,s)-s*.5);}
float beat(float z){float x=fract(uT*${F(num(beat?.rate, 0.05, 4, 0.5))}-z*.05);return smoothstep(0.,.14,x)*exp(-x*3.4)*1.6;}
vec2 map(vec3 p){vec2 r=vec2(1e3,0.),d;${env}${calls.join('\n')}return r;}
${out}
float gly(vec2 g){vec2 i=floor(g),f=fract(g)*1.5-.25;if(f.x<0.||f.y<0.||f.x>1.||f.y>1.)return 0.;vec2 c=vec2(abs(f.x-.5)*2.,f.y);return max(step(.5,h2(floor(c*vec2(2.,4.))+i*7.3))*step(.2,fract(c.x*2.))*step(.2,fract(c.y*4.)),smoothstep(.09,.03,abs(length(f-.5)-.36))*step(.45,h2(i+3.)));}
vec3 gV;
vec3 cosmos(vec3 v,float sd){v=normalize(v+.0001);float n=fbm(v.xy*2.6+v.z*1.7+sd*3.1),m=fbm(v.yz*4.3-v.x*2.+sd*1.7+uT*.01);vec3 c=mix(vec3(.02,.03,.12),mix(vec3(.75,.2,.42),vec3(.16,.42,.85),smoothstep(.3,.7,m)),smoothstep(.42,.85,n))*(.35+1.1*n);for(int i=0;i<2;i++){float s=float(i)*37.+34.;vec3 a=abs(v);vec2 e=(a.x>a.y&&a.x>a.z?v.yz/a.x:a.y>a.z?v.xz/a.y:v.xy/a.z)*s,f=floor(e);float o=h2(f+sd+s);c+=step(.86,o)*smoothstep(.32,.0,length(fract(e)-.5))*mix(vec3(1.,.8,.6),vec3(.7,.85,1.),fract(o*91.))*1.5;}return c;}
void surf(float k,vec3 q,vec3 l,vec3 col,vec3 lc,float gw,float sd){vec2 u=abs(l.x)>.6?q.zy:abs(l.y)>.6?q.xz:q.xy;float f=fbm(u*1.3+sd),g=fbm(u*7.+sd*3.),fd=exp(-gT*.02);gAl=col*(.8+.4*f);gSp=.12;gGs=14.;gRf=0.;gEm=col*gw*.9;gH=.16;
 if(k>32.5){gAl=vec3(.01);gSp=.4;gGs=60.;gEm=cosmos(gV+.12*l,sd)*(1.+gw);}
 else if(k>31.5){float e=pow(1.-abs(dot(l,gV)),2.);gAl=col*(.75+.35*g);gEm=mix(col,lc,step(.01,gw)*.6)*(.1+.7*e+gw*.5)*(.85+.15*sin(q.y*90.-uT*5.));}
 else if(k<.5)gAl*=.88+.24*g;
 else if(k<1.5){gAl=col*(.8+.3*fbm(u*vec2(3.,40.)));gSp=.8;gGs=40.;gRf=.28;}
 else if(k<2.5){float r=smoothstep(.6,.72,fbm(u*3.1+sd*5.));gAl=mix(col*(.86+.25*g),vec3(.2,.1,.05)*(.6+g),r*.8);gSp=.35*(1.-r);gGs=26.;gRf=.06;}
 else if(k<3.5){gAl=mix(col,vec3(.08,.05,.04),smoothstep(.4,.7,g))*(.6+.8*f);gSp=.1;}
 else if(k<4.5){gAl=col*(.66+.5*f)*(.85+.3*g);gAl*=1.-.35*smoothstep(.62,.8,fbm(u*vec2(1.6,.5)+9.));}
 else if(k<5.5){gAl=col*(.4+.75*f)*(.6+.8*g);}
 else if(k<6.5){gAl=col*(.72+.35*f)*(.8+.4*g*fd);}
 else if(k<7.5){gAl=col*(.6+.7*fbm(u*vec2(2.,16.)+sd));gSp=.15;}
 else if(k<8.5){gAl=col*.12;gSp=1.;gGs=80.;gRf=.5;}
 else if(k<9.5){gAl=col*(.55+.6*f)*(.75+.5*g);float v=smoothstep(.05,.0,abs(fbm(u*2.6+sd)-.5));gAl*=1.-.4*v;gEm+=lc*v*gw*.8-col*gw*.5;gSp=.45;gGs=22.;}
 else if(k<10.5){gAl=col*(.6+.6*f)*(.8+.3*g);gSp=.2;}
 else if(k<11.5){gAl=col*(.82+.3*g);gSp=.04;}
 else if(k<12.5){gAl=mix(col,vec3(.9),smoothstep(.45,.7,g)*.6)*(.7+.4*f);gSp=.8;gGs=40.;gRf=.22;}
 else if(k<13.5){gAl=col*.6;gSp=1.;gGs=90.;gRf=.75;}
 else if(k<14.5){vec2 c=u*.8;c.x+=.5*mod(floor(c.y),2.);vec2 e=abs(fract(c)-.5);float s=smoothstep(.485,.495,max(e.x,e.y))*fd;gAl=col*(.72+.35*h2(floor(c)+sd))*(.85+.25*g)*(1.-.6*s);gAl*=1.-.3*smoothstep(.55,.8,fbm(u*vec2(4.,.7)+sd));gSp=.55;gGs=30.;gRf=.16;}
 else if(k<15.5){float z=gly(u*2.6)*step(.22,h2(floor(u*vec2(.5,2.6))+sd));gAl=col*(.6+.6*f)*(1.-.55*z);gEm=lc*z*gw;gSp=.3;}
 else if(k<16.5){vec2 c=u*vec2(9.,13.);float r=floor(c.y);float z=step(.35,h2(vec2(floor(c.x*2.),r+floor(uT*.6*h1(r)))))*step(.3,fract(c.y))*step(fract(c.x*.13+.1),.35+.6*h1(r+sd));gAl=vec3(.012);gEm=lc*(.05+z*.75)*max(gw,.6);gSp=.6;gGs=60.;}
 else if(k<17.5){vec2 c=u*vec2(.55,.4),e=abs(fract(c)-.5);float w=step(max(e.x*1.1,e.y),.27)*step(abs(l.y),.6),o=h2(floor(c)+sd);gAl=mix(col*(.7+.4*f),vec3(.03,.04,.05),w);gEm=w*step(.6,o)*mix(vec3(1.,.72,.38),lc,sd>900.?1.:.3)*max(gw,.45)*(.5+o);gSp=.3*w+.1;}
 else if(k<18.5){gAl=col*.4;gEm=(gw>0.?mix(col,lc,.15):col)*max(gw,.7)*1.6;}
 else if(k<19.5){gAl=col*(.75+.4*f);gSp=1.;gGs=44.;gRf=.4;}
 else if(k<20.5){gAl=col*.5;gSp=.6;gGs=50.;gRf=.12;}
 else if(k<21.5){vec2 e=abs(fract(u/.4)-.5);gAl=col*(.85+.2*h2(floor(u/.4)))*(1.-.45*smoothstep(.465,.485,max(e.x,e.y))*fd)*(.8+.3*f);gSp=.35;gGs=30.;gRf=.06;}
 else if(k<22.5){gAl=col*(.45+.7*f)*(.55+.9*fbm(u*23.));}
 else if(k<23.5){gAl=col*(.86+.18*f);gSp=.2;}
 else if(k<24.5){float v=smoothstep(.09,.0,abs(fbm(u*.9+uT*.012)-.48));gAl=col*(.5+.6*g);gEm=vec3(1.6,.42,.06)*v*(.7+.3*sin(uT*.6+f*9.));}
 else if(k>30.5){vec2 c=u*vec2(1.,2.6);float z=abs(fract(c.y+.12*sin(c.x*3.))-.5)*2.;gAl=col*(.6+.8*f)*(.4+.75*smoothstep(0.,.5,z))*(.8+.4*g);gSp=1.;gGs=16.;gRf=.3;}
 else if(k>29.5){vec2 c=u*.105;float z=0.,b=9.,w=1.;for(int i=0;i<5;i++){float j=float(i);c=abs(mod(c+1.,2.)-1.);c=rot(.52+j*.35+.25*sin(uT*.07+j))*(c-vec2(.55,.3));c*=1.55;w*=1.55;float e=abs(length(c)-.62-.1*sin(uT*.3+j*1.9))/w;b=min(b,e);z+=exp(-9.*e*w)*.5;}float t=fract(z*.5+f*.3+uT*.03),n=exp(-b*(95.*fd+34.)),y=exp(-b*17.);vec3 h=.5+.5*cos(6.2832*(t+vec3(0,.36,.62)));h=mix(h,col/max(max(col.r,col.g),max(col.b,.05)),.45);h*=h;gAl=h*.1;gEm=h*(.07+1.1*n+.2*y)*(.6+.7*gw)+vec3(1.,.9,.7)*n*n*.35;gSp=.8;gGs=50.;gRf=.1;}
 else if(k>28.5){vec2 c=u*5.;c.x+=.5*mod(floor(c.y),2.);vec2 e=fract(c)-.5;float z=length(e*vec2(1.,1.2)+vec2(0,.18));gAl=col*(.35+.75*smoothstep(.62,.2,z))*(.7+.5*f);gSp=.5;gGs=24.;}
 else if(k>27.5){vec3 z=.5+.5*cos(6.28*(l.y*.8+l.x*.5+f*.7+vec3(0,.33,.67)));gAl=mix(col,z,.45)*(.6+.4*f);gSp=1.;gGs=44.;gRf=.3;}
 else if(k>26.5){float v=smoothstep(.07,.0,abs(fbm(u*1.1+sd)-.5)),z=step(.8,h2(floor(u*5.)))*smoothstep(.35,.1,length(fract(u*5.)-.5));gAl=col*(.5+.7*f);gEm=lc*(v*.5+z*.7)*(.55+.45*sin(uT*.8+f*12.))*max(gw,.5);gSp=.3;}
 else if(k>25.5){float z=fbm(vec2(q.x*2.2+q.z*2.2,q.y*.35+uT*1.5)),y=fbm(vec2(q.x*7.+q.z*7.,q.y*.8+uT*2.6));gAl=mix(col*.5,vec3(.85,.92,.95),z*y*2.2);gSp=.5;gEm=gAl*(.04+gw);}
 else{gAl=col*.35;gSp=1.;gGs=50.;gRf=.25;gEm=mix(col,lc,step(.01,gw)*.5)*(.12+gw*.6)*(.5+.8*f);}}
vec2 gC=vec2(9.);float gN=0.;vec3 body(vec3 c,vec3 d,vec3 b,float r,float k,vec3 col,float rg,float sd){vec3 x=normalize(cross(vec3(0,1,.01),b)),y=cross(b,x);vec2 u=vec2(dot(d,x),dot(d,y))/max(1.+dot(d,b),1e-3)/tan(r*.5);float l=length(u);vec3 sn=normalize(${V(sunD)}-b*.75-x*.35);sn=mix(sn,normalize(b+y*.16),gN);
 if(k>5.5)return c+col*(smoothstep(1.,.9,l)*2.+.25/(l*l+.1)*smoothstep(8.,1.,l));
 if(k>4.5){vec2 q=rot(.5)*u*vec2(1.,2.6);float a=atan(q.y,q.x)+log(length(q)+.05)*2.4;return c+col*exp(-length(q)*2.4)*(.5+.9*pow(.5+.5*sin(a*2.),2.)*(.5+fbm(u*6.)))+col*exp(-dot(q,q)*22.);}
 if(k>3.5){vec2 q=rot(.35)*u;float dk=length(q*vec2(1.,5.5));vec3 g=mix(vec3(1.,.45,.12),vec3(1.,.9,.7),smoothstep(2.6,1.2,dk))*smoothstep(3.1,2.2,dk)*smoothstep(1.1,1.5,dk)*(.5+.8*fbm(vec2(atan(q.y*5.5,q.x)*3.-uT*.2,dk*4.)));c+=vec3(1.,.7,.4)*.05/(abs(l-1.12)+.03)*smoothstep(3.,1.,l);if(l<1.&&q.y>-.06*sqrt(max(1.-l*l,0.)))c=vec3(0.);return c+(l<1.&&q.y>0.?vec3(0.):g*1.4);}
 if(rg>.5){vec2 q=rot(.42)*u*vec2(1.,3.6);float m=length(q),a=smoothstep(1.35,1.42,m)*smoothstep(2.35,2.25,m)*(.35+.6*vn(vec2(m*26.,sd)));if(l>1.||q.y<0.)c=mix(c,col*1.1,a*.85);if(l<1.&&q.y<0.&&a>.02)return c;}
 if(l>.97&&k>2.5&&k<3.5){c+=vec3(.22,.5,1.)*exp(min(0.,(1.-l)*42.))*(.06+1.1*smoothstep(-.35,.5,dot(normalize(x*u.x+y*u.y),sn)));if(l>=1.)return c;}
 if(l<1.){vec3 n=vec3(u,sqrt(1.-l*l)),w=normalize(x*n.x+y*n.y-b*n.z);float df=max(dot(w,sn),0.);vec2 q=n.xy/(.6+n.z*.6)*1.8+sd*3.;vec3 a=col*(.6+.6*fbm(q*2.));if(k>.5&&k<1.5)a*=.6+.7*smoothstep(.35,.6,fbm(q*1.2+4.));else if(k>1.5&&k<2.5)a=col*(.55+.75*fbm(vec2(q.x*.5+.5*fbm(q*3.),q.y*6.)));else if(k>2.5){a=mix(vec3(.03,.09,.24),mix(vec3(.1,.17,.06),vec3(.3,.24,.13),fbm(q*3.)),smoothstep(.5,.56,fbm(q*1.1)));a=mix(a,vec3(.85),smoothstep(.48,.72,fbm(q*2.1+vec2(uT*.004,7.))));}
  float ct=0.;if(k>2.5&&k<3.5){float ld=smoothstep(.5,.56,fbm(q*1.1)),tw=smoothstep(.46,.72,fbm(q*5.+3.));vec2 g=q*46.,i=floor(g),e=fract(g)-.5;float o=h2(i);ct=ld*smoothstep(.16,.0,df)*(tw*(.10+1.5*step(.5,o)*smoothstep(.42,.0,length(e)))+.7*step(.93,o)*smoothstep(.3,.0,length(e))+2.2*pow(smoothstep(.62,.8,fbm(q*5.+3.)),2.))*smoothstep(1.,.8,l);float cd=dot(u-gC,u-gC);ct+=smoothstep(.16,.0,df)*(3.2*exp(-cd*2600.)+1.5*exp(-cd*320.)*smoothstep(.42,.7,fbm(u*70.)));}
  vec3 o=a*(df*1.5+.012)+mix(${V(low)},${V(top)},smoothstep(-.05,.6,d.y))*.85;if(k<.5||k>2.5)o+=mix(col,vec3(.3,.55,1.),step(2.5,k))*pow(1.-n.z,3.)*(df+.06)*.9;o+=vec3(1.,.72,.38)*ct;c=mix(c,o,smoothstep(1.,.985,l));}
 return c;}
vec3 sky(vec3 d){vec3 c=mix(${V(low)},${V(top)},smoothstep(-.05,.6,d.y));
 ${starry}
 ${sky.sun ? `{float a=acos(clamp(dot(d,${V(sunD)}),-1.,1.))*57.3;c+=${V(sunC)}*(smoothstep(${F(sunSz * 0.5 + 0.12)},${F(sunSz * 0.5 - 0.02)},a)*3.+.35*exp(-a*.12)*${F(bright > 0.05 ? 1 : 0.35)});}` : ''}
 ${bodies.join('\n ')}
 ${sky.arch || sky.ringarc ? `{vec3 n=normalize(vec3(.38,.5,-.78));float z=dot(d,n);float a=smoothstep(.0,.012,z)*smoothstep(.2,.185,z);float s=vn(vec2(z*190.,3.))*.6+.4*vn(vec2(z*55.,8.));if(d.y>-.02)c=mix(c,c*.5+${V(color(typeof sky.arch === 'string' ? sky.arch : sky.arch?.color, [0.75, 0.68, 0.58]))}*(.3+s*.9),a*(.2+.75*s)*smoothstep(-.02,.2,d.y));}` : ''}
 ${sky.lightning || sky.storm ? `{float k=floor(uT*.45),o=h1(k),t=fract(uT*.45);if(o>.4){float f=exp(-t*9.)*step(.35,fract(t*13.)+.4*step(t,.05));vec2 q=vec2(atan(d.x,d.z)-(o-.7)*3.,d.y);c+=vec3(.6,.65,.95)*f*(.25+1.2*exp(-dot(q,q)*3.))*fbm(q*3.+k);float x=q.x+.12*(vn(vec2(q.y*9.,k))-.5)+.05*(vn(vec2(q.y*30.,k+4.))-.5);c+=vec3(1.4,1.4,2.)*f*smoothstep(.012,.0,abs(x))*step(0.,q.y)*step(q.y,.5);}}` : ''}
 ${num(sky.aurora, 0, 1, 0) > 0 ? `if(d.y>.02){vec2 q=d.xz/(d.y+.25);float a=fbm(q*1.1+vec2(uT*.03,0));c+=${F(num(sky.aurora, 0, 1, 0))}*mix(vec3(.1,.9,.5),vec3(.5,.2,.9),d.y)*pow(smoothstep(.12,.0,abs(a-.5)),1.5)*(.5+.5*vn(q*vec2(24.,3.)))*smoothstep(.02,.25,d.y);}` : ''}
 ${num(sky.clouds, 0, 1, 0) > 0 ? `if(d.y>.01){vec2 q=d.xz/(d.y+.08)*.6+uT*.006;float a=smoothstep(${F(0.75 - 0.45 * num(sky.clouds, 0, 1, 0))},.85,fbm(q)+.25*fbm(q*4.)-.1);c=mix(c,${V(low.map((x, i) => x * 0.9 + sunC[i] * sunP * 0.22 + 0.02))}*(.6+.7*fbm(q*2.+4.)),a*smoothstep(.01,.18,d.y));}` : ''}
 return c;}
${high}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x);}
float sha(vec3 p,vec3 l,float m){gG=1.;float t=.05,s=1.;for(int i=0;i<26;i++){float d=map(p+l*t).x;s=min(s,d*max(9./t,1.75));t+=clamp(d,.05,3.);if(s<.02||t>m)break;}return clamp(s,0.,1.);}
vec3 lit(vec3 p,vec3 n,vec3 rd,vec3 lp,vec3 lc,float rc,float sh){vec3 L=lp-p;float d2=dot(L,L);vec3 l=L/sqrt(d2);float s=sh>.5?sha(p+n*.03,l,sqrt(d2)-.25):1.;return lc*s*(gAl*max(dot(n,l),0.)+gSp*.5*pow(max(dot(reflect(rd,n),l),0.),gGs))*rc/(rc*.12+d2);}
vec3 shade(vec3 ro,vec3 rd,float t,float m,vec3 fw){vec3 p=ro+rd*t,n=nrm(p,.0015+.0009*t);gT=t;float i=floor(m/32.),k=m-i*32.;
 ${inside ? 'float od=outd(p);' : ''}
 if(m<1.5){${inside ? `if(od>.5)surf(${F(ok)},p,vec3(0,1,0),${V(oc)},vec3(0),0.,2.);else ` : ''}surf(${F(gk)},${travel ? `p+vec3(0,0,uW)` : 'p'},vec3(0,1,0),${V(gc)},${V(accent)},0.,2.);${water ? 'n=normalize(vec3((vn(p.xz*1.4+uT*.7)-.5)*.35+(vn(p.xz*5.-uT)-.5)*.16,1.,(vn(p.xz*1.4+7.-uT*.6)-.5)*.35+(vn(p.xz*5.+uT)-.5)*.16)*vec3(1.,1.+t*.03,1.));' : ''}}
 else if(m<2.5){surf(${F(wallMat ? wallMat[0] : 0)},${travel ? `p+vec3(0,0,uW)` : 'p'},n,${V(wallMat ? wallMat[1] : [0.4, 0.4, 0.4])},${V(accent)},${F(num(inside?.glow, 0, 2, 0))},3.);gAl*=1.-.25*smoothstep(1.2,.0,p.y);${ribbed ? `{float z=rib(p.z${travel ? `+uW` : ''}),a=smoothstep(${F(RS * 0.15)},${F(RS * 0.07)},z);gAl=mix(gAl*.72,gAl*1.5+.03,a);gSp+=.25*a;gAl*=1.-.5*smoothstep(${F(RS * 0.05)},.0,abs(z-${F(RS * 0.19)}));}` : ''}${beat ? `{float b=beat(p.z),v=smoothstep(.09,.0,abs(n3(p*1.3+3.)*.72+n3(p*3.7)*.28-.5));gEm+=${V(beatC)}*b*(.16+.95*v${ribbed ? `+.75*smoothstep(${F(RS * 0.12)},.0,abs(rib(p.z)-${F(RS * 0.2)}))` : ''})*${F(num(beat.power, 0.1, 3, 1))};}` : ''}}
 ${mats.length ? `if(i>.5){${mats.join('\n ')}}` : ''}
 if(uK.z>1.5)return vec3((m<1.5?.1:.75)*pow(max(dot(n,-rd),0.),.7)*(.7+.6*vn(p.xz*3.))+.04);
 if(uK.z>.5)return vec3((gH*(.55+.45*max(dot(n,-rd),0.))+.05*dot(gAl,vec3(.3))+.8*max(gEm.r,gEm.g))*exp(-t*.006));
 gG=1.;float ao=clamp(map(p+n*.12).x/.12,0.,1.)*.5+clamp(map(p+n*.6).x/.6,0.,1.)*.5;
 vec3 am=${inside ? `${V(sunC.map((x) => x * 0.5 + 0.5))}*${F(amb)}` : `mix(${V(low)},${V(top)},.5+.5*n.y)*${F(amb * 2.2)}+${F(amb * 0.05)}`};${inside ? `am=mix(am,mix(${V(low)},${V(top)},.5+.5*n.y)*${F(grey ? 1.1 : 0.6)},od);` : ''}vec3 c=gAl*am*(.35+.65*ao)*(.7+.3*n.y);
 ${beat ? `c+=gAl*${V(beatC)}*beat(p.z)*${F(0.42 * num(beat.power, 0.1, 3, 1))}*(.4+.6*ao);` : ''}
 ${sunP > 0 ? `{vec3 l=${V(sunD)};float s=sha(p+n*.03,l,60.);c+=${V(sunC)}*${F(sunP * (grey && inside ? 0.12 : 1))}*s*(gAl*max(dot(n,l),0.)*1.35+gSp*.6*pow(max(dot(reflect(rd,n),l),0.),gGs));}` : ''}
 ${lamps.map((l, j) => `{float fl=${l.fl ? `1.-.85*step(.6,h1(floor(uT*9.)+${F(j)}))` : l.pu ? `.12+1.1*pow(.5+.5*sin(uT*${F(l.pu * 6.283)}),2.)` : l.lick ? `.7+.45*vn(vec2(uT*7.,${F(j)}))` : '1.'};c+=lit(p,n,rd,${V(l.at)}${l.sl ? '-vec3(0,0,uW)' : ''},${V(l.c.map((x) => x * l.p))}*fl,${F(l.r ? l.r * l.r * 0.25 : inside ? Math.min(16, Math.max(isz[0] * isz[1] * 0.24, 4)) : 14)},${j < 3 ? '1.' : '0.'});}`).join('\n ')}
 if(uK.y>.0){vec3 lp=ro+vec3(.35,.3,0);vec3 L=normalize(p-lp);float sp=smoothstep(.8,.97,dot(L,fw));c+=lit(p,n,rd,lp,vec3(1.,.97,.9)*uK.y*(.12+sp),26.,1.);}
 float fr=pow(1.-max(dot(n,-rd),0.),4.);if(gRf>0.){vec3 r=reflect(rd,n);c+=${inside ? '(gAl*.8+.1)*(.1+.3*smoothstep(.0,.9,r.y))' : 'sky(vec3(r.x,abs(r.y),r.z))*mix(gAl*1.2+.1,vec3(1.),fr)'}*min(gRf+fr*.6,1.)*(.4+.6*ao);}
 ${under ? 'c+=gAl*vec3(.1,.25,.25)*smoothstep(.62,.9,vn(p.xz*1.8+uT*.3)+.5*vn(p.xz*3.1-uT*.4))*max(n.y,0.)*.5;' : ''}
 return c+gEm;}
vec2 march(vec3 ro,vec3 rd,float t0){float t=t0;vec2 h=vec2(0);for(int i=0;i<130;i++){h=map(ro+rd*t);if(h.x<.0011*t+.0004||t>420.)break;t+=min(h.x,30.)*${F(slope)};}if(t>420.||h.x>.08*t)return vec2(-1.);return vec2(t,h.y);}
vec3 air(vec3 c,vec3 rd,float t){float a=1.-exp(-t*${F(fogD * fogD * (under ? 0.35 : 0.28))});vec3 g=${V(fogC)};${sky.sun && !under ? `g+=${V(sunC)}*.12*pow(max(dot(rd,${V(sunD)}),0.),6.);` : ''}g+=uK.y*${V(fogC.map((x) => x * 0.6 + 0.012))}*exp(-t*.02);return mix(c,g,a);}
void main(){gYaw=clamp(uM.x*.7,-.7,.7);${setup.join('')}gDi=fract(52.98292*fract(dot(floor(gl_FragCoord.xy)+5.588*mod(floor(uT*30.),64.),vec2(.06711056,.00583715))));gV=vec3(0,0,1);gPose=0.;gRaise=0.;gG=0.;vec3 ro=uE,rd,ta=uF;vec3 w=normalize(ta-ro);if(abs(w.y)>.985)ta+=vec3(0,0,length(ta-ro)*.18);cam(ro,ta,uK.x,rd);${adrift(f) ? '{vec2 u=(gl_FragCoord.xy*2.-uR)/uR.y;vec3 W=normalize(ta-ro),S=normalize(cross(vec3(0,1,0),W)),U=cross(W,S);float l=max(length(u),1e-5),a=2.*atan(l*.5/uK.x);rd=normalize(W*cos(a)+(u.x*S+u.y*U)/l*sin(a));}' : ''}gV=rd;w=normalize(ta-ro);
 float t=.03;for(int i=0;i<30;i++){float d=map(ro+rd*t).x;if(d>.0)break;t+=max(-d,.04);}
 vec2 h=march(ro,rd,t);vec3 c,tn=vec3(1.),ad=vec3(0.);float td=h.x;
 if(h.x>0.&&h.y>31.5){float m=h.y,i=floor(m/32.);gG=1.;float o=map(ro+rd*h.x).x;gG=0.;if(o>.004*h.x+.01){vec3 s=shade(ro,rd,h.x,m,w);vec3 n=nrm(ro+rd*h.x,.003);float fr=pow(1.-abs(dot(n,rd)),3.);if(uK.z<.5){ad=s*(.3+.5*fr)+gAl*.25;tn=mix(vec3(1.),gAl*7.,.35)*(1.-.5*fr);}float q=h.x;gG=1.;h=march(ro,rd,q);td=h.x;}}
 float tt=h.x>0.?h.x:420.;c=h.x>0.?shade(ro,rd,h.x,h.y,w):${high ? '(uK.z>.5?vec3(dot(land(ro,rd),vec3(.4,.4,.2))+.02):land(ro,rd))' : '(uK.z>.5?vec3(.03):sky(rd))'};if(uK.z<.5){${high || bodies.length || sky.sun || bright < 0.05 ? 'if(h.x>0.)' : ''}c=air(c,rd,min(tt,${under ? '90.' : '260.'}));}${inside ? `float oo=h.x>0.?outd(ro+rd*tt):1.;if(uK.z<.5){${wet ? `if(h.x>0.)c=mix(c,${V(low)},oo*(1.-exp(-tt*.006)));` : ''}c*=1.-.45*oo;}` : ''}c=c*tn+ad;
 ${ripples.map(([a, col, sp], j) => `if(h.x>0.&&uK.z<.5){vec3 P=ro+rd*h.x-${V(a)};float R=length(P),u=fract(R*.62-uT*${F(0.22 * sp)}),b=smoothstep(.0,.05,u)*smoothstep(.42,.3,u)*exp(-R*.2)*smoothstep(.12,.35,R),e=exp(-pow((u-.03)*26.,2.))+exp(-pow((u-.36)*26.,2.));c=mix(c,cosmos(rd+P*.05,floor(R*.62-uT*${F(0.22 * sp)})+${F(j * 7)})*1.25,b*.92);c+=${V(col)}*e*.5*exp(-R*.28)*smoothstep(.1,.3,R);}`).join('')}
 if(uK.z<.5){${lamps.map((l, j) => `{vec3 L=${V(l.at)}${l.sl ? '-vec3(0,0,uW)' : ''}-ro;float b=dot(L,rd),d=length(L-rd*b);if(b>0.&&b<tt+.4)c+=${V(l.c.map((x) => x * l.p))}*${l.fl ? `(1.-.85*step(.6,h1(floor(uT*9.)+${F(j)})))*` : l.pu ? `(.12+1.1*pow(.5+.5*sin(uT*${F(l.pu * 6.283)}),2.))*` : ''}(.0035+.012*${F(fogD)})/(d*d/(1.+b*.05)+.006);}`).join('')}}
 ${motes.map(([a, z, col, n, sp], j) => `for(int i=0;i<${n};i++){float f=float(i)+${F(j * 31)};vec3 P=${V([a[0], a[1] + z[1] / 2, a[2]])}+${V(z)}*(vec3(h1(f*3.1+1.),h1(f*5.7+2.),h1(f*9.3+3.))-.5)+${F(Math.min(...z) * 0.12)}*vec3(sin(uT*${F(0.5 * sp)}+f*2.),sin(uT*${F(0.7 * sp)}+f),cos(uT*${F(0.4 * sp)}+f*3.))-ro;float b=dot(P,rd),e=length(P-rd*b);if(b>0.&&b<tt)c+=(uK.z>.5?vec3(.5):${V(col)})*(.35+.65*pow(.5+.5*sin(uT*1.2+f*4.),2.))*.0022/(e*e/(1.+b*.03)+.0007);}`).join('')}
 ${plumes.map(([a, r, h, col, hot, sp, sl], j) => `{vec3 B=${V(a)}${sl ? '-vec3(0,0,uW)' : ''},A=B-ro;float z=dot(A+vec3(0,${F(h * 0.4)},0),rd);if(z>.1){float N=0.,G=0.;for(int i=0;i<5;i++){float s=z+(float(i)-2.)*${F(r * 0.42)};if(s<.1||s>tt)continue;vec3 q=(ro+rd*s-B)/${V([r, h, r])};if(q.y<0.||q.y>1.)continue;float n=fbm(vec2(q.x*1.3+${F(j * 7)}+q.z,q.y*${F(Math.max(1, h / r / 2))}*1.4-uT*${F((hot ? 1.25 : 0.32) * sp)})),w=${hot ? '(1.-q.y)*.95+.05' : '.45+.65*q.y'},e=length(q.xz+vec2((n-.5)*(.5+q.y),0.))/w;float o=smoothstep(1.,.15,e)*smoothstep(${hot ? '.22,.62,n+.35*(1.-q.y)' : '.3,.75,n+.12'})*smoothstep(0.,.06,q.y)*smoothstep(1.,${hot ? '.55' : '.35'},q.y);N+=o;G+=o*(1.-q.y);}${hot ? `c+=(uK.z>.5?vec3(N*.3):mix(${V(col)},vec3(1.,.85,.5),clamp(G*.42,0.,1.))*N*.62);` : `c=mix(c,(uK.z>.5?vec3(.2):${V(col)}*(.12+dot(c,vec3(.3))*1.1+${F(lamps.length ? 0.22 : 0.05)})),clamp(N*.5,0.,.93));`}}}`).join('\n ')}
 ${beams.map(([a, b, col, r, jag, pul, run, sl]) => `{vec3 A=${V(a)}${sl ? '-vec3(0,0,uW)' : ''},u=${V(b.map((x, i) => x - a[i] + 0.001))},w0=ro-A;float cc=dot(u,u),bb=dot(rd,u),e=dot(u,w0),dd=dot(rd,w0);float s=clamp((e-bb*dd)/max(cc-bb*bb,1e-4),0.,1.);vec3 P=A+u*s;${jag ? `P+=(vec3(vn(vec2(s*17.,floor(uT*14.))),vn(vec2(s*19.+7.,floor(uT*14.))),vn(vec2(s*23.+3.,floor(uT*14.))))-.5)*${F(Math.hypot(...b.map((x, i) => x - a[i])) * 0.12)}*sin(s*3.14);` : ''}float T=dot(P-ro,rd);if(T>0.&&T<tt+.6){float q=length(ro+rd*T-P)/${F(r)},px=T*.0016/${F(r)};q=max(q-px,0.);float g=exp(-q*q*2.)*1.8+.16/(1.+q*q*.12)+.02/(1.+q*q*.004);${run ? `g*=smoothstep(.16,.02,abs(fract(s*${F(run[0])}-uT*${F(run[1] * run[0])})-.5));` : pul ? 'g*=.35+.65*step(.45,fract(uT*1.7));' : `g*=.9+.1*sin(uT*31.+s*40.);`}c+=uK.z>.5?vec3(g):mix(${V(col)},vec3(1.),.55*exp(-q*q*3.))*g;}}`).join('\n ')}
 ${pk >= 0 ? `if(uK.z<.5${inside && wet ? '&&oo>.5' : ''})for(int i=0;i<4;i++){float s=float(i)+1.;vec2 u=(gl_FragCoord.xy*2.-uR)/uR.y*(1.5+s*1.6)${inside && wet ? '*2.2' : ''}+vec2(ta.x-ro.x,0.)*.15;${['u+=vec2(sin(uT*.11+s),cos(uT*.09+s))*.6;', 'u+=vec2(uT*.35+.3*sin(uT*.5+s),uT*(.7+.2*s));', 'u.x+=u.y*.1;u.y+=uT*(9.+2.*s);u*=vec2(3.,.22);', 'u.y-=uT*(.5+.15*s);u.x+=.1*sin(u.y*3.+uT);', 'u+=vec2(.4*sin(uT*.6+s),-uT*(.5+.2*s));', 'u+=vec2(sin(uT*.2+s)*.8,-uT*.09);'][pk]}vec2 i2=floor(u);float o=h2(i2+s*17.),r=length(fract(u)-.5-(vec2(o,fract(o*37.))-.5)*.5);float a=step(${['.72', '.45', '.5', '.86', '.8', '.8'][pk]},o)*${pk === 3 ? 'smoothstep(.022,.0,abs(r-.05*fract(o*13.)-.015))*.7' : `smoothstep(${['.05', '.09', '.07', '.1', '.05', '.1'][pk]},.0,r)`};c+=a*${['vec3(.5,.48,.44)*.35', 'vec3(.75)*.6', 'vec3(.5,.55,.6)*.25', 'vec3(.4,.6,.6)*.5', 'vec3(1.,.4,.08)*1.3', `${V(accent)}*.6`][pk]}*(${pk === 4 || pk === 5 ? '1.' : `${F(inside && wet ? 1.9 : Math.min(1, 0.25 + bright * 1.6))}+uK.y*.6`})/s;}` : ''}
 c=max(c,0.)*(uK.z<.5?1.3*uK.w:1.);c=c*(1.+c*.09)/(1.+c*.42);gl_FragColor=vec4(pow(c,vec3(.72)),1.);}`;
  return src;
}

// Where the camera stands. Kept out of the shader so the view can glide while a robot drives.
// Time and distance covered in the picture on the screen. Things that walk or go by are found where they are now.
export const now = { t: 0, s: 0 };
// Whoever has legs like ours takes real steps. How they go (to and fro, towards us, round in a circle, or beside a camera that
// moves), as shader text: "at" sets the steps, "go" brings a point back to where they were put, "spin" is their turning round.
const LEGS = /^(person|astronaut|being)$/;
export function tread(t, travel = 0, size = 1) {
  const is = resolve(t.shape); if (!LEGS.test(is)) return null; const mv = word(t.move), g = gait(t), T = 'max(uT-11.,0.)', at = vec(t.at, -400, 400, [0, 0, 8]), y = (num(Array.isArray(t.turn) ? t.turn[0] : t.turn, -720, 720, 0) * Math.PI) / 180, able = posed(t) ? upright(t.joints || solve(t)) : !/sit|seat|down|lie|lying|raise|wave|carry|glass/.test(word(t.pose));
  const off = `gAm=0.;`, long = (v) => Math.min(0.32 * size + 0.3 * v, 1.5 * size), steps = (ds, v, st, am = '1.') => (able ? `gPh=${ds}*${F(0.5 / st)}+${F(Math.abs(at[0] * 0.37 + at[2] * 0.73) % 1)};gSt=${F(st)};gAm=${am};gRn=${F(Math.max(0, Math.min(1, (v / Math.sqrt(size) - 1.9) / 0.8)))};` : off);
  if (mv === 'walk') { const n = Math.max(1, Math.round(g.range / long(g.speed))), a = `mod(${T}*${F(g.speed / g.range)}+${F(g.h)},2.)`; return { at: steps(`${a}*${F(g.range)}`, g.speed, g.range / n), go: `{float a=${a};p.xz-=vec2(${F(-Math.sin(y) * WAY)},${F(-Math.cos(y))})*(a<1.?a:2.-a)*${F(g.range)};}`, spin: `gTurn(${a},${F(g.h)})`, able }; }
  if (mv === 'approach') { const d = num(t.range, 0.5, 200, 12); return { at: steps(`min(${T}*${F(g.speed)},${F(d)})`, g.speed, long(g.speed), `1.-smoothstep(${F(d - 0.35)},${F(d)},${T}*${F(g.speed)})`), go: `p.z+=min(${T}*${F(g.speed)},${F(d)});`, able }; }
  if (/^(roam|circle|wander)$/.test(mv)) { const d = num(t.range, 0.5, 200, 8), a = `(uT*${F(g.speed / d)}+${F(Math.abs(at[0] + at[2] * 1.7) % 6.28)})`; return { at: steps(`uT*${F(g.speed)}`, g.speed, long(g.speed)), go: `{float a=${a};p.xz-=${F(d)}*vec2(cos(a),sin(a));vec2 u=p.xz-${`vec2(${F(at[0])},${F(at[2])})`};p.xz=${`vec2(${F(at[0])},${F(at[2])})`}+vec2(-u.x*cos(a)-u.y*sin(a),u.x*sin(a)-u.y*cos(a));}`, reach: d, able }; }
  return { at: t.stride && travel ? steps('uW', Math.abs(travel), long(Math.abs(travel))) : off, go: '', able };
}
const sizeOf = (t) => { const is = resolve(t.shape); return is === 'being' ? extent({ ...t, body: undefined, move: undefined, ride: undefined }).h / 1.78 : scaleOf(t, is); };
// What somebody carries goes with them, turns with them and dips with every step.
function along(t, travel) {
  const o = t.ride, k = sizeOf(o), g = tread(o, travel, k); if (!g) return ''; const at = vec(o.at, -400, 400, [0, 0, 8]), m = `vec2(${F(at[0])},${F(at[2])})`, is = resolve(o.shape), low = posed(o) ? (o.joints || solve(o))[0].hips[1] - 0.94 : 0;
  return `${g.at}${g.go}${g.spin ? `p.xz=${m}+rot(${g.spin})*(p.xz-${m});` : ''}${g.able ? `if(gAm>.001)p.y+=${F(k)}*(gDip(${posed(o) ? '.85' : is === 'being' ? '.6' : '.8'},gSt/${F(k)})${low ? `+${F(low)}` : ''});` : ''}`;
}
export function gait(t) { const range = num(t.range, 0.5, 200, 5), speed = num(t.speed, 0.15, 12, { person: 0.95, astronaut: 0.7, being: 0.75, beast: 1.1, crawler: 1.5, strider: 1.7 }[resolve(t.shape)] || 1); return { range, speed, h: Math.min(0.35 / range, 0.4) }; }
export function shift(t) { // how far a thing has moved from the place it was put: [x, z]
  if (t.ride) return shift(t.ride);
  if (t.slide && !(t.scatter && t.lane)) return [0, t.slide === 'far' ? -num(t.at?.[2], 0, 400, 0) * 0.6 * (1 - Math.exp(-now.s / Math.max(num(t.at?.[2], 0, 400, 0) * 5, 1))) : -now.s];
  if (word(t.move) === 'walk') { const g = gait(t), a = (Math.max(now.t - 11, 0) * g.speed / g.range + g.h) % 2, d = (a < 1 ? a : 2 - a) * g.range, y = (num(Array.isArray(t.turn) ? t.turn[0] : t.turn, -720, 720, 0) * Math.PI) / 180; return [-Math.sin(y) * d * WAY, -Math.cos(y) * d]; }
  if (word(t.move) === 'approach' && LEGS.test(resolve(t.shape))) return [0, -Math.min(Math.max(now.t - 11, 0) * gait(t).speed, num(t.range, 0.5, 200, 12))];
  if (word(t.move) === 'approach') return [0, -num(t.range, 0.5, 200, 12) * (1 - Math.exp(-Math.max(now.t - 11, 0) * 0.12 * num(t.speed, 0, 20, 1)))];
  return [0, 0];
}
const WAY = 1;
// Ribs cross a passage at these distances: spacing, twice the spacing, and so on.
export function ribs(inside) { const s = Array.isArray(inside?.size) ? inside.size : [7, 3.2, 12], R = Math.max(num(s[0], 1.2, 300, 7), num(s[1], 1.2, 300, 3.2)) / 2; return typeof inside?.ribs === 'number' ? num(inside.ribs, 0.6, 40, 2.4) : Math.max(1.5, Math.min(R * 0.75, 12)); }
// Out in space. There the lens keeps every shape true, so that a round world is round wherever it is in the picture;
// and everything has a real distance: it shrinks as one draws away from it and grows as one comes closer.
export function adrift(f) {
  if (!f || f.scene !== 'build' || word(f.ground) !== 'none' || f.inside || f.underwater || f.flight || f.below) return false;
  const s = f.sky && typeof f.sky === 'object' ? f.sky : {}, bs = heavens(f); if (num(s.clouds, 0, 1, 0) > 0.2) return false;
  return bs.some((b) => num(b.size, 0.2, 170, 10) >= 15 || (Array.isArray(b.at) && num(b.at[1], -90, 90, 0) < 0)) || (num(s.stars, 0, 1, 0) >= 0.3 && Math.max(...color(s.low ?? s.horizon ?? s.top, [0, 0, 0])) < 0.12);
}
const heavens = (f) => (Array.isArray(f?.sky?.bodies) ? f.sky.bodies : []).filter((x) => x && typeof x === 'object').slice(0, 4);
// How large they really are, counted in Earths. A galaxy is so far off that nothing brings it nearer.
const GIRTH = { earth: 1, moon: 0.273, planet: 1, gas: 10, blackhole: 5, hole: 5, star: 109, sun: 109, galaxy: Infinity };
// Every world in the sky as it stands now: {name, kind, dir, girth, dist (from its middle, in Earths), r (half its width, in radians)}
export function orbs(f) {
  const list = heavens(f), key = JSON.stringify(list), kept = f.camera?.orbs && f.camera.orbsOf === key ? f.camera.orbs : null;
  return list.map((b, i) => {
    const kind = pick(GIRTH, b.kind, 'planet'), girth = GIRTH[kind], [z, e] = vec(b.at, -360, 360, [20 + i * 25, 22]).map((x) => (x * Math.PI) / 180), r0 = (num(b.size, 0.05, 170, 10) * Math.PI) / 360, o = { name: String(b.name || (kind === 'earth' ? 'Earth' : kind === 'gas' ? 'giant planet' : kind === 'blackhole' || kind === 'hole' ? 'black hole' : kind)).slice(0, 40), kind, girth, key };
    if (!kept?.[i] || girth === Infinity) return { ...o, dir: [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)], r: r0, dist: girth === Infinity ? Infinity : girth / Math.sin(r0), start: girth / Math.sin(r0) };
    return { ...o, dir: kept[i].slice(0, 3), dist: kept[i][3], r: Math.asin(Math.min(0.9999, girth / kept[i][3])), start: girth / Math.sin(r0) };
  });
}
export function eye(feed) {
  const v = viewpoint(feed), c = feed.camera && typeof feed.camera === 'object' ? feed.camera : {}, ins = feed.inside, sz = ins ? vec(ins.size, 1.2, 300, [7, 3.2, 12]) : null;
  const fr = feed.frame && !c.live && !c.path ? feed.frame : {}, h = v.h ? (sz ? Math.min(v.h, sz[1] * 0.7) : v.h) : sz ? Math.min(sz[1] * (v.lens === 0 || v.lens === undefined ? 0.74 : 0.5), 6) : 1.7;
  let at = vec(fr.at || c.at, -400, 400, v.top ? [0, 60, 10] : [sz ? -Math.min(sz[0] * 0.22, 2.6) : 0, h, 0]), to = vec(fr.look || c.look, -800, 800, v.top ? [0, 0, 11] : [0, sz ? Math.min(sz[1] * 0.36, h + 1) : Math.min(h, 1.5), sz ? Math.min(sz[2] * 0.6, 14) : 12]);
  if (sz && !c.outside) { const k = word(ins.shape ?? ins), round = /tunnel|cave|dome|tube|ship/.test(k) ? 0.6 : 0.9; at = [Math.min(sz[0] / 2 * round, Math.max(-sz[0] / 2 * round, at[0])), Math.min(sz[1] * (round < 0.8 ? 0.75 : 0.94), Math.max(0.15, at[1])), Math.min(sz[2] - 0.6, Math.max(-0.6, at[2]))]; } else if (word(feed.ground) !== 'none' && feed.ground) at[1] = Math.max(at[1], 0.35);
  if (Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2]) < 0.05) to[2] += 5;
  const move = word(c.move) || v.move || 'still';
  return { at, to, round: adrift(feed), zoom: num(fr.zoom ?? c.zoom, 0.6, 14, 1.5), move, lamp: num(feed.lamp, 0, 2, v.lamp || 0) };
}
// Everything that needs a new shader when it changes.
export const signature = (f) => JSON.stringify([f.things, f.inside, f.ground, f.groundColor, f.outside, f.outsideColor, f.hills, f.sky, f.light, f.lamps, f.ambient, f.fog, f.air, f.underwater, f.color, f.from, f.lamp, f.travel, !!f.auto, f.below, f.flight?.h0, f.flight?.was]);
// Where solid things stand, for steering round them. Kept until the things change.
// What a word for a thing is drawn as, or '' if it has no shape of its own; and how much room a thing takes.
export const resolve = (v) => { const w = word(v); return w in KIT || w in SOLID || w === 'tube' || FREE.test(w) ? w : KIT[ALIAS[w]] || SOLID[ALIAS[w]] || ALIAS[w] === 'tube' ? ALIAS[w] : ''; };
const SMALL = /paper|drawing|book|cup|mug|phone|photo|note|letter|clock|speaker|radio|bottle|toy|badge|card|tray|plate|folder|file|camera|bead|key|hat|shoe|bag/;
const SHEET = /^(paper|papers|drawing|sketch|photo|photograph|note|letter|page|map|document|envelope)$/;
function solidBox(t, shape) { // the size of a plain solid; a sheet of paper is flat, and a cup is not a metre wide
  if (FREE.test(shape)) return free(t, shape).box; const w = word(t.shape), own = w in SOLID, s = num(t.size, 0.01, 800, SMALL.test(w) && !own ? 0.3 : 1); if (Array.isArray(t.size)) return vec(t.size, 0.01, 800, [1, 1, 1]); if (SHEET.test(w)) return [s, 0.012, s * 0.7];
  const b = /^(cylinder|cone|column)$/.test(shape) ? [s * 0.4, s, s * 0.4] : [s, s, s]; if (shape === 'dome') b[1] *= 0.5; if (shape === 'ring') b[2] *= 0.2; return b;
}
export function extent(t) {
  const w = word(t?.shape), is = resolve(w); if (!t || /beam|laser|^ray$|lightning|traffic|convoy|firefl|motes|wisps|lights$|^(fire|flame|smoke|steam|mist|vapou?r|gas|cloud|bonfire|campfire|blaze)s?$/.test(w) && is !== 'ray') return { is }; const kit = KIT[is], off = shift(t), at = vec(t.at, -400, 400, [0, 0, 8]).map((x, i) => x + (i === 0 ? off[0] : i === 2 ? off[1] : 0)), yaw = (num(Array.isArray(t.turn) ? t.turn[0] : t.turn, -720, 720, 0) * Math.PI) / 180; let b;
  if (is === 'tube') { const to = vec(t.to, -400, 400, [at[0], at[1] + 2, at[2]]), r = num(Array.isArray(t.size) ? t.size[0] : t.size, 0.01, 60, 0.16); return { is, at: [(at[0] + to[0]) / 2, Math.min(at[1], to[1]) - r / 2, (at[2] + to[2]) / 2], w: Math.abs(to[0] - at[0]) + r, h: Math.abs(to[1] - at[1]) + r, d: Math.abs(to[2] - at[2]) + r, yaw: 0 }; }
  if (kit) { b = typeof kit.box === 'function' ? kit.box(t) : kit.box; const want = Array.isArray(t.size) ? Math.max(...t.size.map((x) => num(x, 0, 400, 0))) : num(t.size, 0, 400, 0); if (want) b = b.map((x) => (x * want) / Math.max(...b)); } else b = solidBox(t, is);
  return { is: is || 'box', at, w: b[0], h: b[1], d: b[2], yaw };
}
// Every place a repeated thing stands, as it is drawn.
export function copies(t) {
  const b = extent(t), rep = t.repeat && typeof t.repeat === 'object' && !Array.isArray(t.repeat) ? t.repeat : null; if (!b.w) return []; if (!rep) return [b.at];
  const cn = Array.isArray(rep.count ?? rep.n) ? vec(rep.count ?? rep.n, 1, 60, [1, 1, 1]).map(Math.round) : null, st = Array.isArray(rep.step) ? vec(rep.step, -200, 200, [0, 0, 0]) : [0, 0, num(rep.step, -200, 200, b.d * 1.6)], k = Math.round(num(rep.count ?? rep.n, 1, 60, 5)), out = [];
  if (!cn) { for (let i = 0; i < k; i++) out.push(b.at.map((x, j) => x + st[j] * i)); return out; }
  const n = cn.map((x, j) => (Math.abs(st[j]) > 0.01 ? x : 1)); for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0] && out.length < 400; x++) out.push([b.at[0] + st[0] * x, b.at[1] + st[1] * y, b.at[2] + st[2] * z]); return out;
}
const plans = new WeakMap();
// Where a place lies seen from a thing: [to its right, behind its front]
export const within = (b, p) => { const x = p[0] - b.at[0], z = p[2] - b.at[2], c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [c * x - s * z, s * x + c * z]; };
// How high its top is there: stairs and ramps rise from front to back.
export const topAt = (b, p) => { if (b.climb) return b.low + 0.1 + (b.high - b.low - 0.1) * Math.max(0, Math.min(1, within(b, p)[1] / b.d + 0.5)); if (b.pitch) return b.high + within(b, p)[1] * Math.tan((b.pitch * Math.PI) / 180); return b.high; };
// The highest thing to stand on at a place, no higher than "most". Null over nothing at all.
export function floorAt(f, p, most, skip) {
  let y = word(f.ground) === 'none' && !f.inside ? null : 0;
  for (const b of footprints(f)) { if (b.of === skip || b.alive || !b.high) continue; const [x, z] = within(b, p); if (Math.abs(x) > b.w / 2 + 0.1 || Math.abs(z) > b.d / 2 + 0.1) continue; const t = topAt(b, p); if (t <= most && (y === null || t > y)) y = t; } return y;
}
export function footprints(f) {
  const key = Array.isArray(f.things) ? f.things : null; if (!key) return []; const live = key.some((t) => t && (t.slide || t.ride || /^(walk|approach)$/.test(word(t.move)))); if (!live && plans.has(key) && plans.get(key).n === key.length) return plans.get(key).list;
  const list = []; for (const t of key) {
    if (!t || typeof t !== 'object' || t.cut) continue; const w = word(t.shape); if (/beam|laser|^ray$|lightning|tube$|pipe|cable|rail|window|traffic|convoy|firefl|motes|wisps|swarm|flock|city$|^city|skyline|island|waterfall/.test(w) || /roam|circle|cross|fly/.test(word(t.move)) || t.scatter) continue; const off = shift(t);
    const k = KIT[w] ? w : KIT[ALIAS[w]] ? ALIAS[w] : '', kit = KIT[k], at = vec(t.at, -400, 400, [0, 0, 8]).map((x, i) => x + (i === 0 ? off[0] : i === 2 ? off[1] : 0)); let b;
    if (kit) { b = typeof kit.box === 'function' ? kit.box(t) : kit.box; const want = Array.isArray(t.size) ? Math.max(...t.size.map((x) => num(x, 0, 400, 0))) : num(t.size, 0, 400, 0); if (want) b = b.map((x) => (x * want) / Math.max(...b)); } else b = Array.isArray(t.size) ? vec(t.size, 0.01, 800, [1, 1, 1]) : Array(3).fill(num(t.size, 0.01, 800, 1));
    const flat = b[1] < 0.25; if (b[1] < 0.02 || (flat && Math.min(b[0], b[2]) < 0.2)) continue; const pitch = Array.isArray(t.turn) && w !== 'stairs' ? num(t.turn[1], -90, 90, 0) : 0, yaw = (num(Array.isArray(t.turn) ? t.turn[0] : t.turn, -720, 720, 0) * Math.PI) / 180, thin = /portal|arch|ring|frame|ribs|gate|ladder/.test(k || w), rp = t.repeat && typeof t.repeat === 'object' ? t.repeat : null, st = rp ? (Array.isArray(rp.step) ? vec(rp.step, -200, 200, [0, 0, 0]) : [0, 0, num(rp.step, -200, 200, b[2] * 1.6)]) : null, n = rp ? Math.min(30, num(Array.isArray(rp.count) ? Math.max(...rp.count.map(Number)) : rp.count, 1, 60, 5)) : 1;
    for (let i = 0; i < n; i++) list.push({ name: String(t.name || t.role || t.kind || t.shape).slice(0, 30).toLowerCase(), label: String(t.name || t.role || t.kind || t.shape).slice(0, 40), alive: /^(person|being|astronaut|beast)$/.test(k), at: st ? at.map((x, j) => x + st[j] * i) : at, w: thin ? 0.01 : b[0], d: thin ? 0.01 : b[2], low: at[1] - 0.1 + (st ? st[1] * i : 0), high: thin ? 0 : at[1] + b[1] + (st ? st[1] * i : 0), top: at[1] + b[1] + (st ? st[1] * i : 0), yaw, flat, of: t, climb: /^(stairs|ramp)$/.test(k || resolve(t.shape)), pitch: !thin && Math.abs(pitch) > 4 && Math.abs(pitch) < 50 && b[1] < 1 ? pitch : 0, room: !thin && !rp && /^(box|cylinder|dome|pyramid|craft)$/.test(k || resolve(t.shape)) && b[0] >= 3 && b[2] >= 2.5 && b[1] >= 2.4 });
  }
  plans.set(key, { n: key.length, list }); return list;
}
