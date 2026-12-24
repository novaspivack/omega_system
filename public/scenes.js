// Ray-marched camera feeds. Each scene renders at low resolution into a buffer,
// then a second pass turns it into a surveillance picture (noise, tearing, tint).

import { stage } from './stage.js';
import { compose, eye, orbs, signature, viewpoint, now } from './build.js';
import { paint, mapKey, drift, SIZE } from './air.js';

const HEAD = `precision highp float;
uniform vec2 uR; uniform float uT; uniform vec2 uM; uniform float uA; uniform vec3 uC;
uniform vec4 uP; uniform vec4 uQ;
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=i.z*37.7,b=(i.z+1.)*37.7;
 float x=mix(mix(h2(i.xy+a),h2(i.xy+vec2(1,0)+a),f.x),mix(h2(i.xy+vec2(0,1)+a),h2(i.xy+vec2(1,1)+a),f.x),f.y);
 float y=mix(mix(h2(i.xy+b),h2(i.xy+vec2(1,0)+b),f.x),mix(h2(i.xy+vec2(0,1)+b),h2(i.xy+vec2(1,1)+b),f.x),f.y);return mix(x,y,f.z);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-r;}
float limb(vec3 p,vec3 a,vec3 b,float r,float s){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r,s,h);} // a cap that narrows from r to s
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/max(k1,1e-4);}
float tor(vec3 p,vec2 t){return length(vec2(length(p.xz)-t.x,p.y))-t.y;}
float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
// 0 saucer 1 triangle 2 tictac 3 orb 4 bell 5 cigar 6 egg 7 shard
float craft(vec3 p,float t){
 if(t<.5){float d=ell(p,vec3(2.7,.4,2.7));d=smin(d,ell(p-vec3(0,.36,0),vec3(1.05,.5,1.05)),.3);d=smin(d,ell(p+vec3(0,.3,0),vec3(1.3,.3,1.3)),.2);
  float gr=abs(length(p.xz)-1.9)-.02;return max(d,-max(gr,-p.y));}
 if(t<1.5){float a=max(abs(p.x)*.866025+p.z*.5,-p.z)-1.25;float d=length(max(vec2(a,abs(p.y)-.16),0.))+min(max(a,abs(p.y)-.16),0.)-.12;return d;}
 if(t<2.5)return cap(p,vec3(-1.45,0,0),vec3(1.45,0,0),.72);
 if(t<3.5){vec3 q=p;q.xz=rot(uT*.35)*q.xz;q.xy=rot(.6)*q.xy;float d=box(q,vec3(.78))-.03;
  d=min(d,min(tor(p,vec2(1.72,.022)),min(tor(p.yxz,vec2(1.72,.022)),tor(p.xzy,vec2(1.72,.022)))));return d;}
 if(t<4.5){float y=p.y;float R=1.35-.55*smoothstep(-.8,.3,y)-.35*smoothstep(.4,1.4,y);float d=max((length(p.xz)-R)*.75,abs(y)-1.35);d=smin(d,length(p-vec3(0,1.3,0))-.42,.2);return min(d,tor(p+vec3(0,.95,0),vec2(1.36,.12)));}
 if(t<5.5)return ell(p,vec3(4.2,.6,.6));
 if(t<6.5)return ell(p,vec3(1.45,.95,.95));
 vec3 q=abs(p*vec3(1.,.42,1.3));return (q.x+q.y+q.z-1.)*.45;}
// 0 grey 1 tall 2 mantid 3 hybrid 4 luminous 5 shadow
float gYaw,gPose,gRaise,gWk;
// Walking. gPh: how many double steps so far (it comes from the ground covered, so a foot that is down stays put), gAm: 0 standing
// to 1 walking, gSt: the length of a step, gRn: 0 walk to 1 run. Everybody faces -z.
float gPh,gAm,gSt,gRn;
float gTurn(float a,float h){return 3.14159*(smoothstep(-h,h,a)+smoothstep(1.-h,1.+h,a)+smoothstep(2.-h,2.+h,a)-1.);}
vec3 gStep(float c,float st){c=fract(c);float D=mix(.6,.36,gRn),H=st*D,s; // the ankle: forward, up, and how far the heel is lifted
 if(c<D){s=c/D;float o=smoothstep(.6,1.,s);return vec3(mix(H,-H,s),.06*o,.65*o-.28*(1.-smoothstep(0.,.16,s)))*gAm;}
 s=(c-D)/(1.-D);return vec3(mix(-H,H,s*s*(3.-2.*s)),.06*(1.-s)*(1.-s)+mix(.075,.3,gRn)*sin(3.14159*s)*(1.-.5*s),mix(.65,-.28,smoothstep(0.,.85,s)))*gAm;}
float gDip(float l,float st){float H=st*mix(.6,.36,gRn)*.86;return gAm*(.9*(l-sqrt(max(l*l*.985-H*H,.2*l*l)))+mix(.018,.035,gRn)*cos(12.5664*(gPh-mix(.04,.18,gRn))));}
vec3 gBend(vec3 a,inout vec3 b,float m,float n,vec3 o){vec3 d=b-a;float l=length(d),f=(m+n)*.995;if(l>f){d*=f/l;l=f;b=a+d;}vec3 u=d/l;float k=(m*m-n*n+l*l)/(2.*l);o=normalize(o-u*dot(o,u));return a+u*k+o*sqrt(max(m*m-k*k,0.));}
void gLeg(vec3 h,float c,out vec3 k,out vec3 a,out vec3 e,out vec3 t){vec3 s=gStep(c,gSt);a=vec3(h.x*1.05,.09+s.y,h.z-s.x);k=gBend(h,a,.44,.43,vec3(h.x,0,-1));vec3 v=vec3(0,-sin(s.z),-cos(s.z)),w=vec3(0,v.z,-v.y);e=a+w*.045-v*.03;t=a+w*.055+v*.155;}
void gArm(vec3 s,float c,out vec3 e,out vec3 h){float w=cos(6.28318*c),A=-gAm*w*mix(.44*clamp(gSt/.6,.4,1.2),.75,gRn),B=gAm*(mix(.2,1.4,gRn)+.2*max(-w,0.)),x=s.x>0.?1.:-1.;e=s+.285*vec3(.12*x,-cos(A),-sin(A));h=e+.265*vec3(.02*x,-cos(A+B),-sin(A+B));}
vec2 being(vec3 p,float t){
 float H=t<.5?1.:t<1.5?1.75:t<2.5?1.6:t<3.5?1.02:1.5; p/=H;
 float br=sin(uT*1.25)*.006,sit=gPose>.5&&gPose<1.5?1.:0.;
 float sw=t>3.5?(n3(p*7.+uT*.7)-.5)*.06:0.;
 vec3 o=p; float dy=sit*.41+(gAm>.001?gDip(.49,gSt/H):0.); vec3 q=p+vec3(0,dy,0); q.x+=sin(uT*.5)*.008*q.y; vec3 a=vec3(abs(q.x),q.yz);
 float th=t<.5?1.:t<1.5?.9:t<2.5?.8:1.12;
 float lean=sit*.09; vec3 b=a-vec3(0,0,-lean*(a.y-.5)*3.);
 float d=ell(b-vec3(0,.79,0),vec3(.125+br,.155,.085+br)*th);
 d=smin(d,ell(b-vec3(0,.55,0),vec3(.095,.1,.075)*th),.1);
 d=smin(d,cap(b,vec3(0,.88,0),vec3(0,1.02,-.01),.032*th),.05);
 vec3 l=vec3(abs(o.x),o.yz);
 if(sit>.5){d=smin(d,cap(l,vec3(.06,.12,0),vec3(.1,.4,-.25),.038*th),.05);d=min(d,cap(l,vec3(.1,.4,-.25),vec3(.085,.03,-.3),.028*th));}
 else if(gAm>.001){vec3 u=vec3(q.x,o.yz);for(int i=0;i<2;i++){float x=i==0?1.:-1.;vec3 s=gStep(gPh+float(i)*.5,gSt/H),h=vec3(.055*x,.52-dy,0),ft=vec3(.07*x,.03+s.y*.6,.01-s.x),kn=gBend(h,ft,.27,.25,vec3(.1*x,0,-1));d=smin(d,cap(u,h,kn,.04*th),.05);d=smin(d,cap(u,kn,ft,.027*th),.03);vec3 v=u-ft;v.yz=vec2(v.y*cos(s.z)-v.z*sin(s.z),v.y*sin(s.z)+v.z*cos(s.z));d=smin(d,ell(v-vec3(.002*x,-.012,-.05),vec3(.03,.02,.07)),.03);}}
 else{vec3 kn=vec3(.075,.27,-.025),ft=vec3(.07,.03,.01);d=smin(d,cap(a,vec3(.055,.52,0),kn,.04*th),.05);d=smin(d,cap(a,kn,ft,.027*th),.03);d=smin(d,ell(a-ft-vec3(.002,-.012,-.05),vec3(.03,.02,.07)),.03);}
 vec3 hnd; float side=step(0.,q.x);
 if(t>1.5&&t<2.5){vec3 e=vec3(.2,.72,-.16);hnd=vec3(.07,.92,-.3);d=smin(d,cap(b,vec3(.12,.87,0),e,.02),.03);d=min(d,cap(b,e,hnd,.017));d=min(d,cap(b,hnd,vec3(.05,.76,-.36),.012));}
 else if(gRaise>.5&&side>.5){hnd=vec3(.2,1.02,-.3);vec3 e=vec3(.235,.76,-.12);d=smin(d,cap(b,vec3(.13,.87,0),e,.026*th),.04);d=smin(d,cap(b,e,hnd,.02*th),.02);
  for(int i=0;i<4;i++){float f=float(i)-1.5;d=min(d,cap(b,hnd,hnd+vec3(f*.032,.12-abs(f)*.02,-.01),.0085));}}
 else{vec3 e=sit>.5?vec3(.19,.68,-.14):vec3(.19,.6,.0);hnd=sit>.5?vec3(.06,.62,-.36):vec3(.175,.36+.03*gAm,-.07+gAm*.16*cos(6.28318*gPh)*(q.x<0.?-1.:1.));d=smin(d,cap(b,vec3(.13,.87,0),e,.026*th),.04);d=smin(d,cap(b,e,hnd,.02*th),.02);
  for(int i=0;i<3;i++){float f=float(i)-1.;d=min(d,cap(b,hnd,hnd+vec3(f*.018,-.1,-.015),.008));}}
 vec3 c=vec3(0,1.13,-.02-lean*1.6); vec3 k=q-c; k.xz=rot(-gYaw)*k.xz; k.yz=rot(sit*.18+sin(uT*.31)*.04)*k.yz; vec3 ka=vec3(abs(k.x),k.yz);
 float hd,ey=9.;float bl=1.-.93*smoothstep(.985,1.,sin(uT*.83)*.5+.5+.5*step(.992,h1(floor(uT*3.))));
 if(t<.5||t>3.5){hd=ell(k-vec3(0,.035,.015),vec3(.165,.17,.18));hd=smin(hd,length(k-vec3(0,-.13,-.055))-.035,.15);
  vec3 e=ka-vec3(.078,-.005,-.128);e.xy=rot(-.55)*e.xy;e.xz=rot(.5)*e.xz;ey=ell(e,vec3(.064,.036*bl+.002,.03));}
 else if(t<1.5){hd=ell(k-vec3(0,.02,.01),vec3(.082,.125,.1));hd=smin(hd,length(k-vec3(0,-.09,-.035))-.025,.09);vec3 e=ka-vec3(.038,.0,-.083);e.xy=rot(-.35)*e.xy;ey=ell(e,vec3(.028,.015*bl+.001,.014));}
 else if(t<2.5){hd=ell(k-vec3(0,.03,.03),vec3(.135,.07,.1));hd=smin(hd,cap(k,vec3(0,0,-.03),vec3(0,-.14,-.09),.022),.1);vec3 e=ka-vec3(.112,.04,-.03);e.xy=rot(.5)*e.xy;ey=ell(e,vec3(.05,.068,.055));hd=min(hd,cap(ka,vec3(.03,.08,-.02),vec3(.11,.27,-.12+.02*sin(uT*2.)),.005));}
 else{hd=ell(k-vec3(0,.025,.01),vec3(.112,.135,.128));hd=smin(hd,length(k-vec3(0,-.09,-.045))-.04,.09);vec3 e=ka-vec3(.046,-.01,-.106);e.xy=rot(-.2)*e.xy;ey=ell(e,vec3(.031,.021*bl+.001,.016));
  float hr=ell(k-vec3(0,.055,.035),vec3(.122,.135,.13))+.012*n3(k*vec3(90,20,90));hd=min(hd,max(hr,-(k.z+.03+max(0.,-k.y)*.2)));}
 d=smin(d,hd,.025); d+=sw;
 return (ey<d&&t<3.5)?vec2(ey*H,2.):vec2(d*H,1.);}
uniform vec3 uJ; // how far the player has turned their head: round, up, and tilted
void cam(vec3 ro,vec3 ta,float f,out vec3 rd){vec2 u=(gl_FragCoord.xy*2.-uR)/uR.y;vec3 w=normalize(ta-ro);float y=atan(w.x,w.z)+uJ.x,p=asin(clamp(w.y,-1.,1.))+uJ.y;w=vec3(sin(y)*cos(p),sin(p),cos(y)*cos(p));vec3 v=vec3(-sin(y)*sin(p),cos(p),-cos(y)*sin(p)),s=cross(v,w);rd=normalize(u.x*(s*cos(uJ.z)+v*sin(uJ.z))+u.y*(v*cos(uJ.z)-s*sin(uJ.z))+f*w);}
`;

const HANGAR = HEAD + `
// uP: craft,count,crew,light
vec3 cp(float i){float b=sin(uT*.7+i*2.)*.12+uA*.25*sin(uT*9.+i);return i<.5?vec3(0,3.3+b,9.):i<1.5?vec3(-8.2,2.9+b,19.):vec3(8.4,3.5+b,23.);}
vec3 cpos(vec3 p,float i){vec3 q=p-cp(i);q.xz=rot(uT*.06*(i<.5?1.:-.6)+i*1.3+.3)*q.xz;q.xy=rot(sin(uT*.43+i)*.05)*q.xy;return q;}
float crafts(vec3 p){float d=craft(cpos(p,0.),uP.x);if(uP.y>1.5)d=min(d,craft(cpos(p,1.),uP.x));if(uP.y>2.5)d=min(d,craft(cpos(p,2.),uP.x));return d;}
float men(vec3 p){if(p.y>2.4||uP.z<.5)return max(p.y-2.,.4);float d=9.;
 for(int i=0;i<5;i++){float f=float(i);if(f>=uP.z)break;float w=mod(f,2.)*1.;
  vec3 c=vec3(-3.6+f*1.9+w*sin(uT*.22+f*3.)*1.6,0.,5.2+mod(f*2.7,3.6)+(1.-w)*.1*sin(uT*.3+f));vec3 q=p-c;if(length(q.xz)>1.4){d=min(d,length(q.xz)-.8);continue;}
  q.xz=rot(f*1.7+.4*sin(uT*.2+f))*q.xz;float st=w*sin(uT*3.2+f)*.13;vec3 a=vec3(abs(q.x),q.yz);float s=sign(q.x);
  float m=ell(q-vec3(0,1.17,0),vec3(.23,.34,.16));m=smin(m,length(q-vec3(0,1.68,0))-.135,.07);
  m=smin(m,cap(a,vec3(.1,.92,0),vec3(.11,.06,st*s),.078),.08);m=min(m,cap(a,vec3(.24,1.4,0),vec3(.27+.05*w,1.,-.16*(1.-w)-st*s),.055));
  if(w<.5)m=min(m,box(q-vec3(0,1.03,-.27),vec3(.16,.012,.11)));d=min(d,m);}return d;}
vec2 map(vec3 p){vec2 r=vec2(p.y,1.);
 float w=min(14.-abs(p.x),min(34.-p.z,11.-p.y));float rb=abs(mod(p.z,5.)-2.5);w=min(w,max(13.4-abs(p.x),.22-rb<0.?rb-.22:-.1));
 w=min(w,max(10.2-p.y,rb-.2));if(p.z>32.)w=min(w,33.7-p.z+.12*step(.5,fract(p.x*.5)));if(w<r.x)r=vec2(w,2.);
 vec3 s=p-vec3(-5.6,0,9.5);float g=box(s-vec3(0,2.4,0),vec3(1.1,.05,2.6));vec3 sa=vec3(abs(s.x)-1.05,s.y,abs(mod(s.z+3.9,2.6)-1.3)-.0);
 g=min(g,max(box(sa-vec3(0,1.2,1.25),vec3(.04,1.2,.04)),abs(s.z)-2.7));g=min(g,box(vec3(abs(s.x)-1.08,s.y-3.35,s.z),vec3(.02,.02,2.6)));
 g=min(g,max(abs(mod(s.y,.8)-.4+ (s.z)*.3)-.02,max(abs(abs(s.x)-1.05)-.02,max(abs(s.z)-2.5,abs(s.y-1.2)-1.2))));
 vec3 e=p-vec3(5.4,.55,6.6);g=min(g,box(e,vec3(.9,.55,.45))-.03);g=min(g,box(e-vec3(.1,.95,.1),vec3(.42,.3,.03)));g=min(g,box(p-vec3(6.4,.8,12.),vec3(.7,.8,1.6))-.03);
 vec3 c0=p-vec3(5.4,.9,6.7);float cb=cap(p,vec3(5.2,.05,7.),vec3(1.2,.05,8.4),.05);g=min(g,cb);
 if(g<r.x)r=vec2(g,3.);float m=men(p);if(m<r.x)r=vec2(m,4.);float c=crafts(p);if(c<r.x)r=vec2(c,5.);return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.004,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float sh(vec3 p,vec3 l,float mx){float t=.08,r=1.;for(int i=0;i<18;i++){float d=map(p+l*t).x;r=min(r,7.*d/t);t+=clamp(d,.08,.9);if(r<.02||t>mx)break;}return clamp(r,0.,1.);}
vec3 lampC(){return uP.w<.5?vec3(1.,.93,.8):uP.w<1.5?vec3(.16,.2,.26):vec3(1.,.09,.05)*(.45+.55*step(0.,sin(uT*2.6)));}
vec3 lit(vec3 p,vec3 n,float m,vec3 rd){vec3 al=m<1.5?vec3(.19)*(.75+.5*fbm(p.xz*.7)):m<2.5?vec3(.24,.25,.26)*(.7+.4*fbm(p.zy*.8+p.xx)):m<3.5?vec3(.33,.3,.22):m<4.5?vec3(.78,.78,.74):vec3(.3,.31,.33);
 if(m<1.5){float ln=smoothstep(.09,.05,abs(length(p.xz-vec2(0,9))-4.6))*step(.3,fract(atan(p.x,p.z-9.)*3.));al=mix(al,vec3(.6,.47,.08),ln*.8);}
 vec3 L=normalize(vec3(.12,10.,8.)-p*vec3(.6,1,.7));float s=sh(p+n*.03,L,9.);vec3 lc=lampC();
 vec3 c=al*lc*(max(dot(n,L),0.)*1.35*s+.2+.12*n.y);
 vec3 v=cp(0.)-vec3(0,.6,0)-p;float d2=dot(v,v);float pu=.75+.25*sin(uT*2.1)+uA*.6*h1(floor(uT*14.));c+=al*uC*pu*max(dot(n,normalize(v))*.8+.2,0.)*13./(3.+d2);
 if(m>4.5){vec3 r=reflect(rd,n);float pn=smoothstep(.25,.95,sin(r.x*4.+r.z*7.)*.5+.5)*max(r.y,0.);c+=lc*pn*.55+pow(1.-max(dot(n,-rd),0.),3.)*(.35*lc+.5*uC);
  if(n.y<-.5)c+=uC*pu*.6*smoothstep(1.5,.2,length(p.xz-cp(0.).xz));}
 return c;}
vec3 march(vec3 ro,vec3 rd,out float t,out vec2 h,float mx){t=.02;float gl=0.;for(int i=0;i<90;i++){h=map(ro+rd*t);gl+=.012/(.05+abs(h.x)*abs(h.x)*.9)*step(4.5,h.y);if(h.x<.002*t||t>mx)break;t+=h.x*.88;}return uC*gl;}
void main(){vec3 ro=vec3(6.6+uM.x*1.2,5.2+uM.y*.7,-1.4),rd;cam(ro,vec3(-.5+uM.x*2.4,2.5+uM.y,9.6),1.62,rd);float t;vec2 h;vec3 g=march(ro,rd,t,h,60.);vec3 p=ro+rd*t,n=nrm(p),c=lit(p,n,h.y,rd);
 if(h.y>1.5&&h.y<2.5&&p.y>10.){float l=smoothstep(.55,.5,abs(mod(p.x+3.,6.)-3.))*smoothstep(1.7,1.76,abs(mod(p.z,5.)-2.5));c+=lampC()*l*1.6;}
 if(h.y<1.5){vec3 r=reflect(rd,n);r.xz+=(vec2(vn(p.xz*9.),vn(p.xz*9.+7.))-.5)*.05;float t2;vec2 h2_;vec3 g2=march(p+n*.03,r,t2,h2_,24.);vec3 q=p+r*t2;float wet=smoothstep(.35,.7,fbm(p.xz*.35));vec3 rc=lit(q,nrm(q),h2_.y,r)+g2*.12;c=mix(c,rc,(.1+.35*wet)*(.35+.65*pow(1.-max(dot(n,-rd),0.),2.)));}
 c+=g*.1*(.7+uA);float fog=1.-exp(-t*.022);c=mix(c,lampC()*.13+uC*.02,fog);
 float bm=0.;for(int i=0;i<10;i++){vec3 q=ro+rd*(float(i)+h2(gl_FragCoord.xy+uT))*1.7;if(q.z>0.&&length(q-ro)<t)bm+=smoothstep(3.4,0.,length(q.xz-cp(0.).xz))*step(q.y,cp(0.).y);}c+=uC*bm*.016*(1.+uA);
 gl_FragColor=vec4(pow(c*1.25,vec3(.72)),1.);}`;

const CONTAIN = HEAD + `
// uP: entity(6 empty),pose,light ; uQ.x smooth pose-z ; pose 0 stand 1 sit 2 glass 3 tank 4 table
vec3 ep(){return uP.y>2.5&&uP.y<3.5?vec3(0,.42+.07*sin(uT*.6),1.7):uP.y>1.5&&uP.y<2.5?vec3(.05,0,uQ.x):uP.y>.5&&uP.y<1.5?vec3(-.5,0,.75):vec3(.35*sin(uT*.07),0,uQ.x);}
vec3 el(vec3 p){vec3 q=p-ep();if(uP.y>3.5){q=p-vec3(-.75,1.02,1.7);q=vec3(q.z,q.x,-q.y);q.y*=1.;}if(uP.y>.5&&uP.y<1.5)q.xz=rot(-.35)*q.xz;if(uP.y>2.5&&uP.y<3.5)q.xz=rot(.25*sin(uT*.2))*q.xz;return q;}
vec2 map(vec3 p){vec3 c=p-vec3(0,1.55,1.4);float w=-box(c,vec3(2.7,1.55,2.4));vec2 r=vec2(w,1.);
 float gr=max(abs(mod(p.x+.35,.7)-.35),0.);r.x=w;
 float dr=box(p-vec3(1.75,1.05,3.8),vec3(.5,1.05,.05))-.02;if(dr<r.x)r=vec2(dr,3.);
 if(uP.y>3.5){float tb=min(box(p-vec3(.25,.86,1.7),vec3(1.3,.04,.42))-.02,cyl(p-vec3(.25,.42,1.7),.13,.42));if(tb<r.x)r=vec2(tb,3.);}
 else if(uP.y<2.5){float be=box(p-vec3(-1.95,.36,2.9),vec3(.55,.05,.75))-.03;if(be<r.x)r=vec2(be,3.);}
 else{float bs=min(cyl(p-vec3(0,.12,1.7),.92,.12),cyl(p-vec3(0,2.92,1.7),.92,.16));if(bs<r.x)r=vec2(bs,3.);}
 if(uP.x<5.5&&(uP.x<3.5||uP.x>4.5)){vec3 q=el(p);float bd=length(q-vec3(0,.8,0))-1.25;if(bd>.4){if(bd<r.x)r=vec2(bd,1.5);}else{vec2 b=being(q,uP.x);if(b.x<r.x)r=vec2(b.x,b.y+3.);}}
 return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.0016,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float sh(vec3 p,vec3 l){float t=.04,r=1.;for(int i=0;i<22;i++){float d=map(p+l*t).x;r=min(r,9.*d/t);t+=clamp(d,.03,.25);if(r<.02||t>2.6)break;}return clamp(r,0.,1.);}
void main(){gYaw=clamp(uM.x*.9,-.9,.9);gPose=uP.y;gRaise=uP.y>1.5&&uP.y<2.5?1.:0.;
 vec3 ro=vec3(uM.x*.18,1.42+uM.y*.08,-2.5),rd;cam(ro,vec3(uM.x*.1,1.0,1.6),2.05,rd);
 vec3 lc=uP.z<.5?vec3(.95,1.,.97):uP.z<1.5?vec3(1.,.1,.06):vec3(.05,.065,.08);float fl=1.-.6*uA*step(.72,h1(floor(uT*11.)));lc*=fl;
 float t=1.55/max(rd.z,.2);vec2 h=vec2(0);float gl=0.;for(int i=0;i<96;i++){h=map(ro+rd*t);if(h.x<.0012*t||t>12.)break;t+=h.x*.86;if(h.y>3.5)gl+=.006/(.02+h.x);}
 vec3 p=ro+rd*t,n=nrm(p),L=normalize(vec3(.1,3.05,1.2)-p);float s=sh(p+n*.012,L),df=max(dot(n,L),0.);vec3 al=vec3(.5,.53,.52);
 if(h.y<1.5){vec2 g=abs(n.x)>.5?p.zy:abs(n.y)>.5?p.xz:p.xy;vec2 f=abs(fract(g/.45)-.5);al*=1.-.4*smoothstep(.47,.49,max(f.x,f.y));al*=.72+.45*fbm(g*1.7)-.3*smoothstep(.6,0.,p.y)*fbm(g*4.);
  if(n.z<-.5){float scr=smoothstep(.018,.0,abs(fract((p.x+p.y*.12)*5.+.3*vn(p.xy*6.))-.5)*.2)*step(abs(p.x+1.5),.42)*step(abs(p.y-1.2),.24)*step(.35,h2(floor(p.xy*vec2(5,3))));al*=1.-.6*scr;}}
 else if(h.y<3.5)al=vec3(.3,.32,.33);
 vec3 c=al*lc*(df*s*.95+.28+.1*n.y);
 if(h.y>4.5){c=vec3(.006)+pow(max(dot(reflect(rd,n),normalize(vec3(-.25,.75,-.6))),0.),38.)*lc*1.5+.05*lc*pow(1.-max(dot(n,-rd),0.),2.);if(uP.x>2.5)c+=vec3(.05,.06,.07)*lc;if(uP.z>1.5)c+=vec3(.35,.4,.3)*pow(max(dot(n,-rd),0.),9.);}
 else if(h.y>3.5){vec3 sk=uP.x<.5?vec3(.46,.47,.44):uP.x<1.5?vec3(.78,.75,.7):uP.x<2.5?vec3(.27,.29,.17):vec3(.68,.6,.55);
  if(uP.x>4.5){c=vec3(.004)+.05*lc*pow(1.-max(dot(n,-rd),0.),4.);}
  else{sk*=.82+.36*fbm(p.xy*17.+p.z*9.);float w=max((dot(n,L)+.35)/1.35,0.);float rim=pow(1.-max(dot(n,-rd),0.),3.);vec3 hv=normalize(L-rd);
  c=sk*lc*(w*mix(.35,1.,s)*1.15+.2)+vec3(.35,.1,.07)*sk*lc*rim*.8+lc*pow(max(dot(n,hv),0.),26.)*.28+rim*lc*.12;}}
 if(uP.x>4.5&&uP.x<5.5)c*=1.-clamp(gl*.09,0.,.75);
 if(h.y<1.5&&p.y>3.08)c+=lc*1.7*step(abs(p.x),.95)*step(abs(p.z-1.3),.55);
 if(uP.x>3.5&&uP.x<4.5){vec3 o=vec3(.25*sin(uT*.4),1.25+.16*sin(uT*.9),1.6+uQ.x*.1);float a=0.;for(int i=0;i<30;i++){vec3 q=ro+rd*(2.6+float(i)*.085);vec3 v=q-o;float r=length(v*vec3(1,.72,1));float f=n3(v*4.+vec3(0,-uT*.9,uT*.4))*.6+n3(v*9.-uT)*.35;a+=smoothstep(.75,.0,r+f*.55-.12)*.1+.0035/(.03+r*r);}
  c+=uC*a*1.1+vec3(1)*pow(clamp(a*.42,0.,1.),3.);c+=al*uC*.35/(.4+dot(p-o,p-o));}
 if(uP.y>2.5&&uP.y<3.5){vec2 q=ro.xz-vec2(0,1.7);vec2 dd=rd.xz;float A=dot(dd,dd),B=dot(q,dd),C=dot(q,q)-.72,D=B*B-A*C;if(D>0.){float y=ro.y+rd.y*(-B-sqrt(D))/A;if(y>.2&&y<2.8){float th=sqrt(D/A);float e=1.-th/.85;c=mix(c,uC*(.25+.2*fl)*lc.g*1.1+uC*.05,.34*th+.05);c+=lc*pow(max(e,0.),5.)*.6;
   vec2 bu=vec2(rd.x/rd.z*9.,y*5.-uT*.8);vec2 id=floor(bu);c+=lc*.35*smoothstep(.09,.03,abs(length(fract(bu)-.5-.2*(h2(id)-.5))-.07))*step(.88,h2(id));}}}
 vec2 u=gl_FragCoord.xy/uR;float sm=fbm(u*vec2(7,3)+2.);c+=lc*.035*sm+lc*.05*smoothstep(.55,1.,fbm(u*3.+9.));
 if(gRaise>.5){vec2 f=u-vec2(.5,.53);c=mix(c,lc*.5,.3*smoothstep(.13,.0,length(f*vec2(1.2,1.)))*(.5+.5*sin(uT*1.25))*fbm(u*22.));}
 float fr=max(smoothstep(.485,.492,abs(u.x-.5)),smoothstep(.475,.485,abs(u.y-.5)));c=mix(c,vec3(.03),fr);
 gl_FragColor=vec4(pow(max(c,0.)*1.12,vec3(.75)),1.);}`;

const PORTAL = HEAD + `
// uP: state,world,figure
float ring(vec3 p){vec3 q=p-vec3(0,2.7,7.);float a=atan(q.y,q.x),r=length(q.xy);float k=mod(a+PI/16.,PI/8.)-PI/16.;vec3 s=vec3(sin(k)*r,cos(k)*r-2.75,q.z);
 float d=length(vec2(r-2.6,q.z))-.2;d=min(d,box(s,vec3(.26,.34,.42))-.03);d=min(d,box(s-vec3(0,.42,0),vec3(.08,.3,.12)));return d;}
vec2 map(vec3 p){vec2 r=vec2(p.y,1.);float w=min(min(8.-abs(p.x),p.z+9.),min(12.-p.z,7.5-p.y));w+=.25*vn(p.zy*.8)*step(7.,abs(p.x));if(w<r.x)r=vec2(w,2.);float g=ring(p);
 g=min(g,box(p-vec3(0,.12,7.),vec3(3.6,.14,1.4)));vec3 a=vec3(abs(p.x),p.yz);g=min(g,box(a-vec3(3.4,1.,7.3),vec3(.35,1.,.5))-.02);g=min(g,cap(a,vec3(3.4,1.9,7.3),vec3(2.5,3.9,7.1),.07));
 g=min(g,cap(a,vec3(3.4,.1,6.6),vec3(2.2+a.z*.1,.07,.5),.07));g=min(g,box(a-vec3(2.5,.55,2.4),vec3(.6,.55,.3))-.02);if(g<r.x)r=vec2(g,3.);return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.003,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float man(vec2 q){float d=length((q-vec2(0,1.63))*vec2(1.1,1.))-.13;d=min(d,length((q-vec2(0,1.15))*vec2(1.5,.75))-.27);d=min(d,length(max(abs(q-vec2(0,.45))-vec2(.1,.45),0.))-.04);return d;}
vec3 world(vec3 d,vec2 s){float w=uP.y;float hz=d.y+.02;vec3 c;
 if(w<.5){vec2 g=d.xy*46.;c=vec3(.004,.006,.012)+step(.985,h2(floor(g)))*smoothstep(.45,.1,length(fract(g)-.5))*(.5+.5*h2(floor(g)+3.));c+=vec3(.12,.05,.16)*pow(fbm(d.xy*3.+4.),3.)*2.;float R=length(d.xy-vec2(.1,.05));c=mix(c,vec3(0),smoothstep(.105,.1,R));c+=vec3(1.,.75,.5)*.012/abs(R-.105)*(.5+.5*sin(atan(d.y,d.x)*2.+uT*.2));return c;}
 if(w<1.5){c=mix(vec3(.75,.36,.17),vec3(.16,.05,.05),clamp(hz*2.2,0.,1.));c+=vec3(1,.8,.5)*(smoothstep(.05,.045,length(d.xy-vec2(-.12,.16)))+.6*smoothstep(.028,.024,length(d.xy-vec2(.02,.22))));float m=.05*fbm(vec2(d.x*7.,1.))+.02;c=mix(c,vec3(.24,.09,.05),smoothstep(.004,-.004,hz-m));if(hz<0.){vec2 g=vec2(d.x/-hz,1./-hz);c=vec3(.42,.2,.1)*(.5+.8*fbm(g*vec2(1.,.6)+vec2(0,0)))*(.6+.4*exp(hz*8.));}return c;}
 if(w<2.5){c=mix(vec3(.3,.38,.4),vec3(.05,.08,.1),clamp(hz*2.5,0.,1.));c*=.7+.6*fbm(d.xy*vec2(4,12)+uT*.03);if(hz<0.){vec2 g=vec2(d.x/-hz,1./-hz);c=vec3(.04,.1,.11)*(.4+1.4*fbm(g*vec2(1.5,.7)+vec2(0,uT*.5)));}float tw=max(abs(d.x-.14)-.012-.02*max(0.,.12-hz),hz-.33);c=mix(c,vec3(.02,.035,.04),smoothstep(.003,-.003,max(tw,-hz)));return c;}
 if(w<3.5){c=mix(vec3(.5,.45,.36),vec3(.13,.13,.14),clamp(hz*2.,0.,1.));for(int i=0;i<3;i++){float f=float(i);float x=d.x*(9.+f*4.)+f*7.;float hh=(.05+.27*h2(vec2(floor(x),f)))*(1.-.2*f);hh-=.03*vn(vec2(x*6.,f));c=mix(vec3(.05,.05,.055)*(3.-f),c,smoothstep(-.003,.003,hz-hh));}c+=.06*fbm(d.xy*5.+uT*.05);return c;}
 vec2 q=abs(d.xy/max(.35,.0));float z=1./max(q.x*1.6,q.y*2.6);c=vec3(.33,.38,.36)*(.25+.75*smoothstep(.0,.4,fract(z*.8)))/(1.+z*.45);c*=.7+.3*sin(uT*7.)*step(.8,h1(floor(uT*8.)));return c;}
void main(){vec3 ro=vec3(1.2+uM.x*.9,1.75+uM.y*.4,-1.1),rd;cam(ro,vec3(uM.x*.6,2.35,7.),1.75,rd);float t=.02;vec2 h;for(int i=0;i<90;i++){h=map(ro+rd*t);if(h.x<.0015*t||t>30.)break;t+=h.x*.85;}
 float on=uP.x,pu=.75+.25*sin(uT*1.7)+(on<1.5?.35*(h1(floor(uT*13.))-.5):0.);vec3 lc=uC*(on<.5?.05:on<1.5?.8:1.)*pu;
 vec3 p=ro+rd*t,n=nrm(p),v=vec3(0,2.7,6.9)-p;float dl=max(dot(n,normalize(v))*.85+.15,0.)*18./(5.+dot(v,v));vec3 al=h.y<1.5?vec3(.2)*(.6+.7*fbm(p.xz)):h.y<2.5?vec3(.2,.19,.18)*(.5+.8*fbm(p.zy*1.4+p.xx)):vec3(.24,.25,.27);
 vec3 c=al*(lc*dl*1.7+vec3(.24,.25,.29)*(max(dot(n,normalize(vec3(.3,1,-.6))),0.)+.35));
 if(h.y<1.5){vec3 r=reflect(rd,n);float k=(7.-p.z)/max(r.z,.01);vec2 q=(p+r*k).xy-vec2(0,2.7);c+=lc*.35*smoothstep(2.9,1.6,length(q))*step(0.,k)*smoothstep(.3,.7,fbm(p.xz*.8));}
 float k=(7.-ro.z)/rd.z;if(k<0.)k=1e4;vec2 q=(ro+rd*k).xy-vec2(0,2.7);float R=length(q);if(k<t&&R<2.6&&on>.5){float a=atan(q.y,q.x);float w=fbm(vec2(a*1.6+uT*.4+4./(R+.4),R*1.5-uT*.9));vec3 sw=uC*(pow(w,2.)*2.4+.1)+vec3(1)*pow(w,7.)*6.;
   float ed=on<1.5?1.:smoothstep(1.5,2.65,R+.8*(w-.5));vec3 d=normalize(vec3(q*.22+rd.xy*.55+(w-.5)*.05*ed,1.));vec3 wo=world(d,q);if(uP.z>.5){vec2 fq=q*vec2(1.)+vec2(.25+.1*sin(uT*.1),2.25);float s=1.25+.06*sin(uT*.17);wo=mix(wo,vec3(.004),smoothstep(.03,-.01,man(fq/s)));}
   if(on<1.5&&h1(floor(uT*2.3))>.8)ed=.35;c=mix(wo*1.1,sw,ed);}
 if(on>.5){float gl=.035/(.03+abs(R-2.55))*step(k,t+1.);c+=lc*gl*(.6+.4*fbm(vec2(atan(q.y,q.x)*5.,uT*3.)));if(on<1.6||uA>.4){float a=atan(q.y,q.x);float bo=abs(R-2.6-(fbm(vec2(a*3.,floor(uT*12.)))-.5)*2.6*max(uA,.35));c+=uC*.012/(bo+.012)*step(.55,h1(floor(uT*12.)+floor(a*2.)));}}
 c=mix(c,lc*.12,1.-exp(-min(t,k)*.02));gl_FragColor=vec4(pow(max(c,0.)*1.3,vec3(.74)),1.);}`;

const VISTA = HEAD + `
// uP: place,structure,figure  place 0 moon 1 mars 2 ice 3 seafloor 4 desert 5 otherworld ; structure 0 none 1 monolith 2 pyramid 3 spires 4 wreck 5 ring 6 dome
float hgt(vec2 p){float r=uP.x<.5?1.:uP.x>1.5&&uP.x<2.5?.45:.8;float h=fbm(p*.16)*2.4*r+fbm(p*.9)*.22*r;if(uP.x<.5){vec2 g=p*.17;vec2 i=floor(g),f=fract(g)-.5;float d=length(f-.25*(h2(i)-.5))/(.22+.2*h2(i+5.));h+=(smoothstep(.75,1.,d)*smoothstep(1.4,1.,d)*.5-smoothstep(1.,.2,d)*.65)*step(.4,h2(i+9.));}
 if(uP.x>3.5&&uP.x<4.5)h+=.06*sin(p.x*2.+4.*fbm(p*.4));return h*mix(.35,1.,smoothstep(2.,14.,length(p-vec2(0,15))));}
float str(vec3 p){vec3 q=p-vec3(0,.6,17.);float s=uP.y;if(s<.5)return 99.;if(s<1.5){q.xz=rot(.5)*q.xz;return box(q-vec3(0,3.,0),vec3(1.3,3.8,.35));}
 if(s<2.5){q.xz=rot(.6)*q.xz;float d=max(max(abs(q.x),abs(q.z))*.79+q.y*.62-3.6,-q.y-1.);return max(d*.8,-(abs(fract(q.y*1.4)-.5)-.47)*.05-.04);}
 if(s<3.5){float d=99.;for(int i=0;i<6;i++){float f=float(i);vec3 c=vec3((f-2.5)*1.5,0,sin(f*4.)*1.6);float H=2.2+4.6*h1(f+2.);vec3 k=q-c;float r=.5*(1.-clamp(k.y/H,0.,1.))+.03;d=min(d,max((length(k.xz)-r)*.8,k.y-H));}return d;}
 if(s<4.5){vec3 k=q-vec3(0,.55,0);k.xy=rot(.42)*k.xy;k.yz=rot(-.2)*k.yz;return craft(k/1.5,0.)*1.5;}
 if(s<5.5){vec3 k=q-vec3(0,2.6,0);k.xz=rot(.5)*k.xz;return max(tor(k.xzy,vec2(3.2,.32)),-.06+.0*k.x+(-.02)*sign(sin(atan(k.y,k.x)*16.)));}
 float d=length(q-vec3(0,-.7,0))-2.6;d=min(d,length(q-vec3(4.2,-.8,1.))-1.8);d=min(d,cap(q,vec3(0,0,0),vec3(4.2,0,1),.4));return min(d,cap(q,vec3(-1,1,0),vec3(-1,4.2,0),.04));}
float fig(vec3 p){if(uP.z<.5)return 99.;vec3 q=p-vec3(-3.,hgt(vec2(-3,11.5)),11.5);float b=length(q-vec3(0,.9,0))-1.2;if(b>.5)return b;float d=length(q-vec3(0,1.62,0))-.14;d=min(d,ell(q-vec3(0,1.1,0),vec3(.2,.42,.14)));vec3 a=vec3(abs(q.x),q.yz);return min(d,cap(a,vec3(.09,.8,0),vec3(.1,0,0),.075));}
vec2 map(vec3 p){vec2 r=vec2((p.y-hgt(p.xz))*.7,1.);float s=str(p);if(s<r.x)r=vec2(s,2.);s=fig(p);if(s<r.x)r=vec2(s,3.);return r;}
vec3 nrm(vec3 p,float t){vec2 e=vec2(.003+.002*t,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
void main(){float w=uP.x;vec3 ro=vec3(sin(uT*.03)*1.6+uM.x*1.,2.6+uM.y*.4,0.),rd;ro.y+=hgt(ro.xz)*.5;cam(ro,vec3(uM.x*2.,2.9,16.),1.5,rd);rd.xy+=(vec2(vn(vec2(uT*3.,1.)),vn(vec2(uT*3.,9.)))-.5)*.006;
 vec3 L=normalize(w<.5?vec3(-.8,.28,.1):w>2.5&&w<3.5?vec3(uM.x*.3,.25,-1.):vec3(-.6,.32,.45)),g,sk,lc;if(w<.5){g=vec3(.42);sk=vec3(0);lc=vec3(1.6);}else if(w<1.5){g=vec3(.55,.28,.16);sk=vec3(.62,.44,.32);lc=vec3(1.1,.85,.65);}else if(w<2.5){g=vec3(.72,.8,.86);sk=vec3(.5,.58,.64);lc=vec3(.7,.75,.8);}else if(w<3.5){g=vec3(.3,.32,.27);sk=vec3(.004,.02,.028);lc=vec3(3.2,4.,3.8);}else if(w<4.5){g=vec3(.4,.34,.26);sk=vec3(.02,.028,.05);lc=vec3(.85,.95,1.2);}else{g=vec3(.24,.21,.3);sk=uC*.35;lc=mix(vec3(.8),uC,.6);}
 vec3 bg=sk*mix(1.15,.35,clamp(rd.y*2.2,0.,1.));if(w<.5||(w>3.5)){vec2 s=vec2(atan(rd.x,rd.z),rd.y)*70.;bg+=step(.982,h2(floor(s)))*smoothstep(.4,.1,length(fract(s)-.5))*h2(floor(s)+2.);}
 if(w<.5){vec2 e=rd.xy/rd.z-vec2(-.42,.42);float r=length(e);bg+=smoothstep(.085,.08,r)*mix(vec3(.05,.13,.3),vec3(.75),smoothstep(.45,.75,fbm(e*26.)))*smoothstep(-.06,.06,-e.x+.02);}
 if(w>4.5){vec2 e=rd.xy/rd.z-vec2(.38,.42);float r=length(e);bg+=uC*smoothstep(.31,.3,r)*(.35+.4*fbm(vec2(e.x*2.,e.y*14.)))*smoothstep(-.3,.25,e.x+.1);bg+=uC*.35*smoothstep(.012,.0,abs(length(e*vec2(.62,2.3)+vec2(0,e.x*.7))-.3))*step(.29,r);}
 float t=.1;vec2 h;for(int i=0;i<110;i++){h=map(ro+rd*t);if(h.x<.0014*t||t>70.)break;t+=h.x*.9;}vec3 c=bg;
 if(t<70.){vec3 p=ro+rd*t,n=nrm(p,t);float s=1.,q=.1;for(int i=0;i<20;i++){float d=map(p+n*.04+L*q).x;s=min(s,9.*d/q);q+=clamp(d,.1,1.2);if(s<.02)break;}s=clamp(s,0.,1.);
  vec3 al=h.y<1.5?g*(.6+.7*fbm(p.xz*3.)):h.y<2.5?mix(vec3(.13,.13,.14),g*.6,.3)*(.7+.5*fbm(p.xy*2.+p.z)):vec3(.02);if(h.y<1.5&&w>1.5&&w<2.5)al*=.8+.25*fbm(p.xz*vec2(.6,4.));
  if(w>2.5&&w<3.5){vec3 v=ro-p;c=al*lc*max(dot(n,normalize(v)),0.)*30./(3.+dot(v,v)*.3)*smoothstep(.9,.0,length(rd.xy/rd.z-vec2(uM.x*.15,-.02))*1.1);}else c=al*(lc*max(dot(n,L),0.)*s+sk*.5*(n.y*.5+.5)+.012);
  if(h.y>1.5&&h.y<2.5){c+=lc*pow(max(dot(reflect(rd,n),L),0.),14.)*.35*s;float ln=smoothstep(.04,.0,abs(fract(p.y*.8+.02*sin(p.x*9.))-.5))*step(.5,h1(floor(p.y*.8)));c+=uC*ln*(.25+uA*1.5)*(.6+.4*sin(uT*1.3+p.y));}
  float f=w<.5?0.:w>1.5&&w<2.5?.04:w>2.5&&w<3.5?.045:.017;c=mix(c,sk,1.-exp(-t*f));}
 if(w>1.5&&w<3.5){vec2 s=gl_FragCoord.xy/uR.y*24.+(w<2.5?vec2(uT*9.,uT*3.):vec2(sin(uT*.2),-uT*.25));c+=.25*smoothstep(.12,.02,length(fract(s)-.5-.3*(h2(floor(s))-.5)))*step(.86,h2(floor(s)+1.));}
 gl_FragColor=vec4(pow(max(c,0.)*1.25,vec3(.76)),1.);}`;

const FLIR = HEAD + `
// uP: craft,over,count
void main(){vec2 u=(gl_FragCoord.xy*2.-uR)/uR.y;vec2 jt=(vec2(vn(vec2(uT*1.7,2.)),vn(vec2(uT*1.7,8.)))-.5)*.09;u+=jt;float r=.12*sin(uT*.21)+.04*sin(uT*.9);u=rot(r)*u;
 float z=2.2;vec3 bg;vec2 dr=vec2(uT*.55,uT*.16);if(uP.y<.5){float w=fbm(u*vec2(5,11)+dr*4.)*.5+fbm(u*vec2(18,34)+dr*13.+fbm(u*4.))*.5;bg=vec3(.3+.35*(w-.45));bg+=.3*smoothstep(.72,.8,fbm(u*vec2(26,40)+dr*15.));}
 else if(uP.y<1.5){float c=fbm(u*1.6+dr*.8+fbm(u*3.+dr));bg=vec3(.16+.62*smoothstep(.35,.8,c));}
 else{vec2 g=u*3.4+dr*1.6;float c=fbm(g)*.6+.2*fbm(g*6.);float rd=smoothstep(.025,.01,abs(g.y-.6*sin(g.x*.4)-1.));bg=vec3(.18+.5*c)+.25*rd;vec2 i=floor(g*2.);vec2 f=fract(g*2.);bg+=.35*step(.9,h2(i))*step(.3,f.x)*step(f.x,.6)*step(.35,f.y)*step(f.y,.55);}
 vec3 c=bg;float gl=0.;for(int k=0;k<3;k++){float f=float(k);if(f>=uP.z)break;vec2 o=f<.5?vec2(0):vec2((f<1.5?-.85:.8)+.08*sin(uT*.13+f),(f<1.5?.38:-.42)+.06*cos(uT*.17+f));vec2 q=(u-o)*(5.+f*3.);vec3 ro=vec3(q,-8.),rd=vec3(0,0,1);float t=2.,d=0.,mn=9.;float an=.55*sin(uT*.12+f)+.3;float roll=smoothstep(.0,1.,sin(uT*.17+f)*.5+.5)*1.5;
  for(int i=0;i<40;i++){vec3 p=ro+rd*t;p.xy=rot(roll)*p.xy;p.xz=rot(an)*p.xz;p.yz=rot(.35)*p.yz;d=craft(p,uP.x);mn=min(mn,d);if(d<.004||t>14.)break;t+=d*.9;}
  if(d<.01){vec3 p=ro+rd*t;vec2 e=vec2(.02,0);
   #define C(v) craft(w3(v),uP.x)
   float hot=.93+.06*vn(p.xy*6.+uT);c=mix(vec3(hot),vec3(.75),smoothstep(6.2,8.6,t));}
  gl+=.05/(.12+mn*mn)*step(.01,mn);c+=gl*.24*vec3(1);gl=0.;}
 c-=uA*.25*step(.93,h1(floor(uT*17.)+floor(gl_FragCoord.y/9.)));gl_FragColor=vec4(clamp(c,0.,1.),1.);}`.replace(/\n\s*#define C\(v\)[^\n]*\n/, '\n');

const SCAN = HEAD + `
// uP: kind(0 being,1 craft),type
float f(vec3 p){if(uP.x>.5)return craft(p*2.1,uP.y)/2.1;if(uP.y>3.5&&uP.y<4.5)return length(p*vec3(1,.7,1))-.5-.35*n3(p*4.+uT*.6);float H=uP.y<.5?1.:uP.y<1.5?1.75:uP.y<2.5?1.6:uP.y<3.5?1.02:1.5;return being((p+vec3(0,.72,0))*H/1.12,uP.y).x/H*1.12;}
void main(){gYaw=0.;gPose=0.;gRaise=0.;vec2 u=(gl_FragCoord.xy*2.-uR)/uR.y;float an=uT*.35+uM.x*2.5+uJ.x,ti=-uM.y*.4+uJ.y;vec3 ro=vec3(0,0,-3.),rd=normalize(vec3(u,3.1));ro.yz=rot(ti)*ro.yz;rd.yz=rot(ti)*rd.yz;ro.xz=rot(an)*ro.xz;rd.xz=rot(an)*rd.xz;float a=0.,b=0.;
 for(int i=0;i<62;i++){vec3 p=ro+rd*(1.55+(float(i)+h2(gl_FragCoord.xy+fract(uT)))*.047);float d=f(p);a+=exp(-abs(d)*75.)*.13;if(d<0.){a+=.012;float rb=uP.x<.5?abs(sin(p.y*46.))*step(-.12,p.y)*step(p.y,.28):0.;b+=exp(-abs(d+.03)*80.)*rb*.11;float sp=length(p.xz-vec2(0,.02));b+=smoothstep(.022,.008,sp)*.22*step(p.y,.4)*(1.-uP.x);if(uP.x>.5)b+=smoothstep(.16,.03,abs(length(p*vec3(1,1.6,1))-.22))*.05;else{float hh=length(p-vec3(.03,.22,-.02));b+=smoothstep(.05,.0,hh)*.2*(.6+.4*sin(uT*3.));}}}
 float ln=smoothstep(.02,.0,abs(u.y-1.1*sin(uT*.6)));vec3 c=vec3(.55,.75,.85)*a+uC*b+vec3(.4,.6,.7)*ln*.15;vec2 g=abs(fract(u*4.)-.5);c+=.035*smoothstep(.48,.5,max(g.x,g.y));c+=vec3(.01,.02,.028);gl_FragColor=vec4(c/(1.+c*.35),1.);}`;

const SHIP = HEAD + `
// inside a recovered craft, seen by the robot. uP: power 0 dead 1 waking 2 awake, seats, being
vec2 map(vec3 p){vec3 q=p-vec3(0,1.3,5.);float a=atan(q.x,q.z),k=mod(a,PI/7.)-PI/14.;
 float s=-ell(q,vec3(4.6,2.5,4.6))-.16*smoothstep(.075,.03,abs(k));vec2 r=vec2(s*.75,2.);float f=p.y+.02*smoothstep(.04,.0,abs(fract(length(q.xz)*1.4)-.5));if(f<r.x)r=vec2(f,1.);
 float R=length(q.xz);float c=max(R-(.2+.2*q.y*q.y),abs(q.y)-2.4)*.7;c=max(c,-(length(q-vec3(0,.1,0))-.78));vec3 t=q-vec3(0,-.5,0);t.y*=.6;float ri=max(tor(t,vec2(1.55,.12)),-(abs(q.x)-.32)*step(q.z,0.));c=min(c,ri);
 for(int i=0;i<3;i++){float an=float(i)*2.0944;vec3 e=q-vec3(sin(an)*2.55,-.92,cos(an)*2.55);e.xz=rot(an)*e.xz;float se=smin(ell(e,vec3(.36,.16,.36)),ell(e-vec3(0,.42,.27),vec3(.27,.46,.08)),.14);c=min(c,se);}
 if(c<r.x)r=vec2(c,3.);float o=length(q-vec3(0,.1+.04*sin(uT*.8)*uP.x,0))-.42;if(o<r.x)r=vec2(o,4.);
 if(uP.y>.5){gYaw=0.;gPose=0.;gRaise=0.;vec3 e=p-vec3(1.9,0,6.6);float b=length(e-vec3(0,.7,0))-1.;if(b>.3){if(b<r.x)r=vec2(b,5.);}else{float d=being(e,0.).x;if(d<r.x)r=vec2(d,5.);}}return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.003,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float glyphs(vec2 g){vec2 i=floor(g),f=fract(g)*1.5-.25;if(f.x<0.||f.y<0.||f.x>1.||f.y>1.)return 0.;vec2 c=vec2(abs(f.x-.5)*2.,f.y);vec2 k=floor(c*vec2(2.,4.));float on=step(.5,h2(k+i*7.3));float ring=smoothstep(.09,.03,abs(length(f-.5)-.36))*step(.45,h2(i+3.));return max(on*step(.18,fract(c.x*2.))*step(.2,fract(c.y*4.)),ring);}
void main(){float pw=uP.x*.5,fl=uP.x>.5&&uP.x<1.5?.35+.65*step(.45,h1(floor(uT*7.))):1.;vec3 ro=vec3(.5+uM.x*.7+.02*sin(uT*3.),1.15+uM.y*.25,1.25),rd;cam(ro,vec3(uM.x*2.2-.1,1.45+uM.y*.8,5.),1.05,rd);
 float t=.05;vec2 h;float gl=0.;for(int i=0;i<90;i++){h=map(ro+rd*t);if(h.x<.0015*t||t>14.)break;t+=h.x*.85;if(h.y>3.5&&h.y<4.5)gl+=.01/(.04+h.x);}
 vec3 p=ro+rd*t,n=nrm(p),q=p-vec3(0,1.3,5.);vec3 al=h.y<1.5?vec3(.2,.21,.22)*(.7+.5*fbm(p.xz*3.)):h.y<2.5?vec3(.38,.39,.4)*(.75+.35*fbm(p.zy*2.+p.x)):h.y<3.5?vec3(.27,.28,.31):h.y<4.5?vec3(.12):vec3(.45,.46,.43);
 vec3 v=ro+vec3(.2,.3,0)-p;float spot=smoothstep(.62,.93,dot(rd,normalize(vec3(uM.x*2.2-.6,.3+uM.y*.8,3.75))));vec3 c=al*vec3(1.,.95,.84)*max(dot(n,normalize(v)),0.)*(.25+spot)*7./(2.+dot(v,v)*.55);
 vec3 L=vec3(0,1.4,5.)-p;c+=al*uC*pw*fl*(max(dot(n,normalize(L)),0.)+.2)*5./(1.+dot(L,L)*.5)+al*.035;
 c+=vec3(.9)*pow(max(dot(reflect(rd,n),normalize(v)),0.),20.)*.16*spot;
 if(h.y>1.5&&h.y<2.5){float a=atan(q.x,q.z);float bd=smoothstep(.62,.58,abs(q.y-.45));float g=glyphs(vec2(a*11.,(q.y+.2)*7.))*bd;float id=floor(a*11./3.);float lit=step(1.-pw*.95,h1(id+floor(uT*.35+id)));c=mix(c,c*.45,g*.7);c+=uC*g*lit*fl*pw*1.5;}
 if(h.y>2.5&&h.y<3.5&&q.y>-.6&&q.y<.0)c+=uC*pw*fl*step(.6,h2(floor(vec2(atan(q.x,q.z)*16.,length(q.xz)*22.))))*step(.5,n.y)*1.2;
 if(h.y>3.5&&h.y<4.5){float w=fbm(q.xy*5.+uT*.5);c+=uC*pw*fl*(w*2.4+.3)+.25*pow(1.-max(dot(n,-rd),0.),3.);}
 c+=uC*gl*pw*fl*.13;float du=smoothstep(.12,.02,length(fract(gl_FragCoord.xy/uR.y*15.+vec2(uT*.2,-uT*.1))-.5))*step(.94,h2(floor(gl_FragCoord.xy/uR.y*15.+vec2(uT*.2,-uT*.1))));c+=du*.12*spot;
 gl_FragColor=vec4(pow(max(c,0.)*1.35,vec3(.72)),1.);}`;

const PERSON = `vec2 mn(vec2 a,float d,float m){return d<a.x?vec2(d,m):a;}
float gAt;float stroll(int i){float a=mod(uT*.5+float(i)*.7,2.);gAt=(a<1.?a:2.-a)*1.6-.8;gPh=a*1.5;gSt=.533;gAm=1.;gRn=0.;return gTurn(a,.2);} // to and fro, 1.6 m
vec2 person(vec3 p,float role,float pose){
 float s=role>7.5&&role<8.5?.64:1.;p/=s;if(pose>3.5&&pose<4.5)p=vec3(p.x,p.z+.85,.14-p.y);float sit=step(4.5,pose);p.y+=.4*sit;
 float side=p.x<0.?-1.:1.,st=gSt/s;bool go=pose>.5&&pose<1.5&&gAm>.001;vec3 p0=p;float dr=go?gDip(.8,st):0.;p.y+=dr+.006*sin(uT*1.3+role);vec3 a=vec3(abs(p.x),p.yz);
 vec2 r=vec2(9.,0.);
 if(go)for(int i=0;i<2;i++){float x=i==0?1.:-1.;vec3 g=gStep(gPh+float(i)*.5,st),h=vec3(.09*x,.9-dr,0),f=vec3(.1*x,.1+g.y,.01-g.x),k=gBend(h,f,.42,.4,vec3(.1*x,0,-1));r=mn(r,smin(limb(p0,h,k,.082,.055),limb(p0,k,f,.053,.043),.02),12.);vec3 v=p0-f;v.yz=vec2(v.y*cos(g.z)-v.z*sin(g.z),v.y*sin(g.z)+v.z*cos(g.z));r=mn(r,ell(v-vec3(.005*x,-.05,-.07),vec3(.052,.05,.13)),14.);}
 else{vec3 kn=sit>.5?vec3(.11,.9,-.44):vec3(.1,.48,-.02),ft=sit>.5?vec3(.11,.5,-.44):vec3(.1,.1,.03);float leg=smin(limb(a,vec3(.09,.9,0),kn,.082,.055),limb(a,kn,ft,.053,.043),.02);r=mn(r,leg,12.);
 r=mn(r,ell(a-vec3(.105,ft.y-.05,ft.z-.07),vec3(.052,.05,.13)),14.);}
 float to=smin(ell(p-vec3(0,1.2,0),vec3(.185,.33,.125)),cap(a,vec3(0,1.42,.01),vec3(.16,1.41,.01),.075),.09);
 if(role>1.5&&role<2.5||role>3.5&&role<4.5){float y=clamp((1.-p.y)/.5,0.,1.);to=smin(to,max(ell(vec3(p.x,0,p.z),vec3(.17+.06*y,1.,.125+.06*y)),abs(p.y-.8)-.25),.05);}
 vec3 sh=vec3(s<.9?.185:.215,1.41,.01),el=vec3(.265,1.14,.03),ha=vec3(.245,.9,-.06);
 if(pose>1.5&&pose<2.5&&side>0.){el=vec3(.3,1.27,-.24);ha=vec3(.26,1.5,-.42);}if(pose>2.5&&pose<3.5){el=vec3(.27,1.13,-.06);ha=vec3(.21,1.08,-.34);}if(sit>.5){el=vec3(.27,1.13,-.04);ha=vec3(.13,1.,-.3);}
 float hn=9.;if(go)for(int i=0;i<2;i++){vec3 h=vec3(i==0?sh.x:-sh.x,sh.yz),e,f;gArm(h,gPh+float(i)*.5,e,f);to=smin(to,min(limb(p,h,e,.053,.041),limb(p,e,mix(e,f,.86),.041,.034)),.04);hn=min(hn,ell(p-f,vec3(.034,.05,.04)));}
 else{to=smin(to,min(limb(a,sh,el,.053,.041),limb(a,el,mix(el,ha,.86),.041,.034)),.04);hn=ell(a-ha,vec3(.034,.05,.04));}r=mn(r,to,11.);r=mn(r,hn,13.);if(pose>1.5&&pose<2.5&&side>0.)r=mn(r,cap(a,ha,ha+vec3(0,.11,-.02),.026),13.);
 float hk=s<.9?1.34:1.;vec3 hp=(p-vec3(0,1.5,0))/hk+vec3(0,1.5,0);
 float hd=smin(ell(hp-vec3(0,1.665,-.005),vec3(.078,.115,.095))*hk,cap(p,vec3(0,1.45,.015),vec3(0,1.58,.01),.045),.04);hd=smin(hd,(length(hp-vec3(0,1.655,-.1))-.012)*hk,.02);r=mn(r,hd,13.);
 float hr=max(ell(hp-vec3(0,1.69,.012),vec3(.09,.115,.105)),-(hp.z+.035+max(0.,1.7-hp.y)*.55))*hk;if(role>3.5&&role<4.5||role>5.5&&role<6.5)hr=min(hr,length(p-vec3(0,1.72,.13))-.05);r=mn(r,hr,14.);
 if(role<1.5||role>4.5&&role<5.5){r=mn(r,cyl(p-vec3(0,1.765,.005),.108,.032)-.012,15.);r=mn(r,max(cyl(p-vec3(0,1.735,-.06),.105,.006),p.z+.06),14.);}
 if(pose>2.5&&pose<3.5){r=mn(r,box(p-vec3(0,1.07,-.45),vec3(.23,.012,.15)),16.);r=mn(r,cyl(p-vec3(-.07,1.115,-.45),.07,.03),17.);r=mn(r,cyl(p-vec3(.12,1.13,-.42),.032,.05),17.);}
 return vec2(r.x*s,r.y);}
vec3 cloth(float r){return r<1.5?vec3(.13,.16,.23):r<2.5?vec3(.8,.82,.82):r<3.5?vec3(.55,.33,.12):r<4.5?vec3(.78,.76,.7):r<5.5?vec3(.24,.29,.2):r<6.5?vec3(.28,.38,.46):r<7.5?vec3(.09,.09,.1):r<8.5?vec3(.62,.6,.5):vec3(.2,.25,.29);}
`;

const ROOM = HEAD + PERSON + `
// ordinary rooms with people. uP: place 0 corridor 1 stairs 2 office 3 kitchen 4 lab 5 store, light 0 white 1 dim 2 red 3 dark, detail 0 none 1 painting 2 open door 3 boxes, people
// uQ.yzw: one code per person, role + 16 * pose
float gR,gS;
float gh(float z){if(uP.x<.5||uP.x>1.5)return 0.;return clamp(floor((z-3.4)/.42)+1.,0.,8.)*.2;}
vec3 slot(int i){if(uP.x<.5)return i==0?vec3(-.45,0,4.6):i==1?vec3(.55,0,5.9):vec3(-.35,0,8.6);if(uP.x<1.5)return i==0?vec3(-.75,1.6,7.35):i==1?vec3(.35,1.,5.3):vec3(.85,1.6,7.9);return i==0?vec3(-1.05,0,4.5):i==1?vec3(.75,0,4.9):vec3(-.1,0,6.1);}
float code(int i){return i==0?uQ.y:i==1?uQ.z:uQ.w;}
vec2 folk(vec3 p){vec2 r=vec2(9.,0.);
 for(int i=0;i<3;i++){float c=code(i);if(c<.5)continue;float pose=floor(c/16.),role=c-pose*16.;vec3 o=slot(i);vec2 f=vec2(-.35,-1.);if(uP.w>1.5){vec3 t=slot(i==0?1:0);f=t.xz-o.xz;f+=vec2(0,-.45);}f=normalize(f);float g=0.;gAm=0.;if(pose>.5&&pose<1.5&&uP.x!=1.){g=stroll(i);o.xz+=f*gAt;}
  vec3 q=p-o;float b=length(q-vec3(0,.9,0))-1.25;if(b>.3){r.x=min(r.x,b);continue;}
  q=vec3(dot(q.xz,vec2(-f.y,f.x)),q.y,-dot(q.xz,f));q.xz=rot(g)*q.xz;
  vec2 d=person(q,role,pose);if(d.x<r.x){r=d;gR=role;}}
 return r;}
float wid(){return uP.x<.5?1.5:uP.x<1.5?1.7:2.9;}
float far(){return uP.x<.5?17.:uP.x<1.5?8.9:8.2;}
vec2 map(vec3 p){float W=wid(),F=far(),T=uP.x>.5&&uP.x<1.5?4.4:2.9;vec2 r=vec2(p.y-gh(p.z),1.);if(gS>.5)r.x=9.;else if(uP.x>.5&&uP.x<1.5)r.x=min(p.y-gh(p.z),max(gh(p.z+.42)-0.+0.,0.)>gh(p.z)?length(vec2(max(3.4+ceil((p.z-3.4)/.42)*.42-p.z,0.),max(p.y-gh(p.z+.42),0.))):9.);
 float w=W-abs(p.x);
 if(uP.x<.5){float z=mod(p.z+1.1,3.4)-1.7;float dr=max(abs(z)-.52,p.y-2.1);w=max(w,-max(dr,.0-w-.12));w=min(w+0.,9.);float fr=max(max(abs(z)-.6,p.y-2.18),-dr);r=mn(r,max(fr,W-.035-abs(p.x)),4.);r=mn(r,max(dr,W+.06-abs(p.x)),5.);r=mn(r,min(length(vec2(p.x+W-.16,p.y-2.62))-.05,length(vec2(p.x+W-.3,p.y-2.66))-.035),4.);}
 if(gS<.5)r=mn(r,w,2.);
 float bk=F-p.z;if(uP.z>1.5&&uP.z<2.5){float fy=gh(F-.1);float o=max(abs(p.x-.55)-.5,p.y-fy-2.1);bk=max(bk,-max(o,p.z-F-2.));r=mn(r,max(max(abs(p.x-.55)-.58,p.y-fy-2.18),max(-o,F-.04-p.z)),4.);}
 else if(uP.x!=1.||uP.z<.5||uP.z>1.5){float fy=gh(F-.1);r=mn(r,max(max(abs(p.x-.55)-.5,p.y-fy-2.1),F-.05-p.z),5.);}
 if(gS<.5){r=mn(r,bk,2.);r=mn(r,T-p.y,3.);
 float lz=uP.x<.5?mod(p.z,4.)-2.:p.z-5.2;r=mn(r,box(vec3(p.x,p.y-T,lz),vec3(uP.x>1.5?1.1:.16,.05,uP.x>1.5?.14:.75)),6.);}
 if(uP.z>.5&&uP.z<1.5){float fy=gh(F-.1);vec3 q=p-vec3(-.6,fy+1.55,F);r=mn(r,box(q,vec3(.42,.58,.05)),7.);r=mn(r,max(box(q,vec3(.48,.64,.07)),-box(q+vec3(0,0,.05),vec3(.42,.58,.08))),4.);}
 if(uP.z>2.5){vec3 q=p-vec3(W-.45,gh(6.6)+.3,uP.x>.5&&uP.x<1.5?8.2:6.6);r=mn(r,min(box(q,vec3(.3)),box(q-vec3(-.05,.52,.03),vec3(.24,.2,.24))),8.);}
 if(uP.x>.5&&uP.x<1.5){float y=.95+clamp((p.z-3.4)/.42*.2+.1,0.,1.6);r=mn(r,(length(vec2(p.x+W-.12,p.y-y))-.028)*.85,4.);}
 if(uP.x>1.5&&uP.x<2.5){vec3 q=p-vec3(1.6,0,6.6);float d=box(q-vec3(0,.74,0),vec3(.85,.03,.42));d=min(d,box(vec3(abs(q.x)-.6,q.y-.36,q.z),vec3(.2,.36,.36)));r=mn(r,d,8.);r=mn(r,box(q-vec3(.1,1.02,.08),vec3(.29,.2,.03)),9.);float c=box(p-vec3(-W+.3,.68,6.6),vec3(.26,.68,1.2));c=max(c,-(abs(mod(p.y,.34)-.17)-.006)*step(p.x,-W+.57)-.0);r=mn(r,c,4.);}
 if(uP.x>2.5&&uP.x<3.5){r=mn(r,box(p-vec3(1.9,.46,6.),vec3(.45,.46,1.8)),4.);r=mn(r,box(p-vec3(-.5,2.05,7.75),vec3(1.5,.22,.4)),4.);r=mn(r,box(p-vec3(-.9,.45,7.75),vec3(1.3,.45,.4)),4.);float x=mod(p.x+.2,.4)-.2;r=mn(r,max(cyl(vec3(x,p.y-1.55,p.z-7.55),.12,.07),abs(p.x+.6)-1.1),4.);r=mn(r,min(cyl(p-vec3(1.8,1.06,5.2),.17,.14),cyl(p-vec3(1.95,1.02,6.1),.13,.1)),4.);}
 if(uP.x>3.5&&uP.x<4.5){float d=box(p-vec3(0,.88,7.1),vec3(1.9,.04,.4));d=min(d,box(vec3(abs(p.x)-1.6,p.y-.43,p.z-7.1),vec3(.25,.43,.36)));d=min(d,box(p-vec3(2.35,.88,5.4),vec3(.4,.04,1.3)));d=min(d,box(p-vec3(2.35,.43,5.4),vec3(.36,.43,1.2)));r=mn(r,d,4.);float x=mod(p.x+.22,.44)-.22;r=mn(r,max(min(cyl(vec3(x,p.y-1.05,p.z-7.05),.055,.13),length(vec3(x,p.y-1.,p.z-7.05))-.09),abs(p.x)-1.5),10.);r=mn(r,box(p-vec3(2.4,1.16,5.7),vec3(.2,.24,.28)),9.);}
 if(uP.x>4.5){vec3 q=vec3(abs(p.x)-W+.35,p.y,p.z);float d=max(box(vec3(q.x,mod(q.y+.05,.7)-.35,q.z-5.8),vec3(.34,.02,2.)),p.y-2.3);d=min(d,box(vec3(q.x,q.y-1.1,mod(q.z,1.)-.5),vec3(.34,1.15,.02)));d=max(d,abs(q.z-5.8)-2.);r=mn(r,d,4.);float b=h2(floor(vec2(p.z*2.,p.y/.7+.07))+step(0.,p.x)*7.);r=mn(r,max(box(vec3(q.x,mod(q.y+.05,.7)-.53,mod(q.z,.5)-.25),vec3(.26,.1+.06*b,.17)),max(p.y-2.1,abs(q.z-5.8)-1.95))*.7,8.);}
 vec2 f=folk(p);if(f.x<r.x)r=f;return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.002,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float sha(vec3 p,vec3 l,float m){gS=1.;float t=.04,s=1.;for(int i=0;i<18;i++){float d=map(p+l*t).x;s=min(s,9.*d/t);t+=clamp(d,.05,.4);if(s<.02||t>m)break;}gS=0.;return clamp(s,0.,1.);}
void main(){gS=0.;float st=uP.x>.5&&uP.x<1.5?1.:0.;vec3 ro=st>.5?vec3(1.2,3.2,1.7):vec3(uP.x<.5?1.05:2.3,2.5,1.),ta=st>.5?vec3(-.15,2.05,6.8):vec3(uP.x<.5?-.1:-.15,1.05,5.4),rd;ta+=vec3(uM.x*1.3+.12*sin(uT*.13),uM.y*.7,0);cam(ro,ta,st>.5?1.6:uP.x<.5?1.6:1.85,rd);
 float t=.05;vec2 h;for(int i=0;i<110;i++){h=map(ro+rd*t);if(h.x<.0012*t||t>24.)break;t+=h.x*.86;}float role=gR;
 vec3 p=ro+rd*t,n=nrm(p);float m=h.y,W=wid();vec3 al=vec3(.5),em=vec3(0);
 if(m<1.5){al=st>.5?vec3(.36,.36,.35):mix(vec3(.4,.42,.4),vec3(.3,.32,.31),mod(floor(p.x*1.6)+floor(p.z*1.6),2.));al*=.75+.4*fbm(p.xz*2.);if(st>.5&&fract((p.z-3.4)/.42)<.14&&p.z<6.9&&n.y>.5)al=vec3(.62,.5,.16);}
 else if(m<2.5){float y=p.y-gh(p.z);al=mix(vec3(.33,.42,.39),vec3(.66,.66,.6),smoothstep(1.14,1.16,y));al*=.8+.35*fbm(p.zy*1.7+p.x);al*=1.-.35*smoothstep(.25,.0,y);if(uP.x>2.5&&uP.x<3.5){vec2 g=abs(fract(vec2(p.x+p.z,p.y)*4.)-.5);al=vec3(.72,.73,.7)*(1.-.4*step(.46,max(g.x,g.y)));}}
 else if(m<3.5)al=vec3(.5)*(1.-.3*step(.47,max(abs(fract(p.x)-.5),abs(fract(p.z)-.5))));
 else if(m<4.5)al=vec3(.52,.54,.55);else if(m<5.5)al=vec3(.29,.33,.36);
 else if(m<6.5)em=vec3(1.);
 else if(m<7.5){vec2 q=vec2(p.x+.6,p.y-gh(far()-.1)-1.55);float hd=length(q-vec2(0,.2));al=vec3(.2,.13,.07)*(1.+fbm(q*9.));al=mix(al,vec3(.75,.55,.2),smoothstep(.21,.2,hd)*smoothstep(.17,.18,hd)+.35*smoothstep(.2,.1,hd));al=mix(al,vec3(.32,.1,.08),smoothstep(.01,0.,abs(q.x)-.13-.18*(.1-q.y))*step(q.y,.08));al=mix(al,vec3(.62,.44,.3),smoothstep(.01,0.,length((q-vec2(0,.19))*vec2(1.25,1.))-.1));}
 else if(m<8.5)al=vec3(.46,.35,.22)*(.8+.4*fbm(p.zy*6.));
 else if(m<9.5){al=vec3(.06);if(n.z<-.6||n.x<-.6){float l=step(.4,h2(floor(p.xy*vec2(46.,1.))+floor(p.y*34.)))*step(.35,fract(p.y*34.));em=uC*(.12+.55*l);}}
 else if(m<10.5){al=uC*.7;em=uC*(.3+.12*sin(uT*2.+floor(p.x/.44)*2.));}
 else if(m<11.5)al=cloth(role);else if(m<12.5)al=role<2.5&&role>1.5||role>3.5&&role<4.5?vec3(.2,.2,.23):cloth(role)*.8;else if(m<13.5)al=vec3(.72,.5,.38);else if(m<14.5)al=vec3(.07,.055,.05);else if(m<15.5)al=cloth(role)*.8;else if(m<16.5)al=vec3(.6);else al=vec3(.85,.84,.8);
 float br=uP.y<.5?1.:uP.y<1.5?.55:uP.y<2.5?1.35:.07;br*=1.-.5*uA*step(.7,h1(floor(uT*11.)));vec3 lc=uP.y>1.5&&uP.y<2.5?vec3(1.,.16,.1)*(.65+.35*sin(uT*3.)):vec3(1.,.98,.9);
 vec3 c=al*.13*lc*br*(.6+.4*n.y);float T=st>.5?4.3:2.75;
 for(int i=0;i<2;i++){float z=uP.x<.5?(i==0?2.:6.)+0.:(i==0?5.2:2.4);vec3 L=vec3(0,T,z)-p;float d2=dot(L,L);vec3 l=L/sqrt(d2);float s=i==0||uP.x<.5?sha(p+n*.01,l,sqrt(d2)-.2):1.;c+=al*lc*br*max(dot(n,l),0.)*s*(i==0||uP.x<.5?5.2:1.7)/(1.+d2*.75);}
 if(uP.x<.5)c+=al*lc*br*.22*exp(-abs(mod(p.z,4.)-2.));
 if(uP.y>2.5){float sp=smoothstep(.9,.985,dot(rd,normalize(ta-ro)));c+=al*vec3(.8,.9,1.)*sp*max(dot(n,-rd),0.)*4./(1.+t*t*.12);}
 float ao=clamp(map(p+n*.18).x/.18,0.,1.);c*=.45+.55*ao;c+=em*(m>5.5&&m<6.5?lc*br*1.5:vec3(1.));if(p.z>far()+.02)c*=.12;
 c*=exp(-t*.025);gl_FragColor=vec4(pow(max(c,0.)*1.25,vec3(.74)),1.);}`;

const OUTSIDE = HEAD + PERSON + `
// outdoor cameras. uP: place 0 gate 1 runway 2 road 3 pasture 4 bunker, time 0 night 1 dusk 2 day, thing 0 none 1 car 2 truck 3 light in the sky 4 cattle, people
float gR;
float code(int i){return i==0?uQ.y:i==1?uQ.z:uQ.w;}
vec3 slot(int i){return i==0?vec3(-1.,0,7.2):i==1?vec3(.7,0,8.):vec3(-2.6,0,9.6);}
float car(vec3 p,float big){float d;if(big<.5){d=box(p-vec3(0,.62,0),vec3(.86,.26,2.05))-.08;d=smin(d,box(p-vec3(0,1.1,.25),vec3(.62,.24,1.))-.1,.12);}else{d=box(p-vec3(0,1.7,.9),vec3(1.15,1.05,2.4))-.03;d=min(d,box(p-vec3(0,1.3,-2.2),vec3(1.05,.75,.6))-.1);}
 vec3 w=vec3(abs(p.x)-(big<.5?.84:1.05),p.y-(big<.5?.34:.45),abs(p.z)-(big<.5?1.3:2.));w=w.yxz;return min(d,cyl(w,big<.5?.33:.44,.11));}
float cow(vec3 p,float dn){if(dn>.5)p=vec3(p.y-.3,-p.x+.55,p.z);vec3 a=vec3(abs(p.x),p.yz);float d=ell(p-vec3(0,1.02,0),vec3(.3,.36,.78));d=smin(d,ell(p-vec3(0,1.12,-.95),vec3(.13,.2,.3)),.2);d=smin(d,ell(p-vec3(0,1.08,-1.25),vec3(.1,.12,.24)),.08);d=min(d,ell(a-vec3(.16,1.2,-1.1),vec3(.1,.03,.05)));d=smin(d,cap(vec3(a.xy,abs(p.z)),vec3(.18,.85,.56),vec3(.19,.06,.58),.06),.08);return d;}
vec3 tp(vec3 p){vec3 q=p-(uP.x>.5&&uP.x<1.5?vec3(3.2,0,13.):uP.x>3.5?vec3(3.3,0,8.5):vec3(2.5,0,11.));q.xz=rot(uP.x>1.5&&uP.x<2.5?0.:.35)*q.xz;return q;}
vec2 map(vec3 p){float g=p.y-.05*vn(p.xz*1.3)*step(1.5,abs(p.x)+step(2.5,uP.x)*9.);vec2 r=vec2(g,1.);
 if(uP.x<.5){r=mn(r,box(p-vec3(-4.6,1.35,10.5),vec3(1.1,1.35,1.2)),2.);r=mn(r,box(p-vec3(-4.6,2.78,10.5),vec3(1.35,.08,1.45)),3.);r=mn(r,cap(p,vec3(-3.1,1.05,10.),vec3(2.9,1.05,10.),.06),4.);r=mn(r,box(p-vec3(-3.2,.55,10.),vec3(.16,.55,.16)),3.);
  float x=abs(p.x);float f=max(abs(p.z-11.6)-.02,max(3.4-x,p.y-2.5));vec2 m=fract(vec2(p.x+p.y,p.x-p.y)*3.5)-.5;if(f<.05)f=max(f,min(abs(m.x),abs(m.y))*.2-.012);r=mn(r,max(f,.0015),3.);r=mn(r,max(length(vec2(mod(p.x,2.4)-1.2,p.z-11.6))-.045,max(3.3-x,p.y-2.8)),3.);r=mn(r,box(p-vec3(4.4,1.45,11.5),vec3(.6,.42,.03)),7.);}
 else if(uP.x<1.5){r=mn(r,box(p-vec3(-11.,2.6,30.),vec3(6.,2.6,5.)),2.);r=mn(r,box(p-vec3(9.,1.8,36.),vec3(4.,1.8,4.)),2.);vec3 q=vec3(abs(p.x)-4.4,p.y-.12,mod(p.z,5.)-2.5);r=mn(r,cyl(q,.08,.12),6.);}
 else if(uP.x<2.5){r=mn(r,length(vec2(p.x+4.8,mod(p.z,12.)-6.))-.09,8.);r=mn(r,max(p.y-7.,box(vec3(p.x+4.8,p.y-6.2,mod(p.z,12.)-6.),vec3(1.,.06,.06))),8.);r.x=min(r.x,9.);r=mn(r,box(p-vec3(3.6,1.7,9.),vec3(.62,.42,.03)),7.);r=mn(r,cyl(p-vec3(3.6,.65,9.04),.04,.65),3.);}
 else if(uP.x<3.5){float z=abs(p.z-14.);r=mn(r,max(length(vec2(mod(p.x,2.6)-1.3,p.z-14.))-.06,p.y-1.3),8.);r=mn(r,min(length(vec2(z,p.y-1.1)),length(vec2(z,p.y-.65)))-.014,3.);}
 else{float h=5.5*smoothstep(10.,18.,p.z+1.5*vn(p.xz*.4))+.5*fbm(p.xz*.8);float d=(p.y-h*step(9.,p.z))*.45;d=max(d,-box(p-vec3(-.6,1.6,10.),vec3(2.7,2.4,4.)));r=mn(r,d,1.);r=mn(r,box(p-vec3(-.6,2.,13.6),vec3(2.8,2.2,.2)),3.);float f=max(box(p-vec3(-.6,1.9,12.1),vec3(3.2,2.7,1.6)),-box(p-vec3(-.6,1.7,11.),vec3(2.6,2.1,3.)));r=mn(r,f,2.);}
 if(uP.z>.5&&uP.z<2.5)r=mn(r,car(tp(p),uP.z-1.),9.);
 if(uP.z>3.5){vec3 q=p-vec3(1.8,0,8.);q.xz=rot(.9)*q.xz;r=mn(r,cow(q,1.),10.);q=p-vec3(-3.6,0,12.);q.xz=rot(-1.1)*q.xz;r=mn(r,cow(q,0.),10.);q=p-vec3(4.4,0,12.6);q.xz=rot(1.9)*q.xz;r=mn(r,cow(q,0.),10.);}
 for(int i=0;i<3;i++){float c=code(i);if(c<.5)continue;float pose=floor(c/16.),role=c-pose*16.;vec3 q=p-slot(i);vec2 f=normalize(uP.w>1.5?(i==0?vec2(1.,.1):vec2(-1.,-.4)):vec2(.4,-1.));float g=0.;gAm=0.;if(pose>.5&&pose<1.5){g=stroll(i);q.xz-=f*gAt;}float b=length(q-vec3(0,.9,0))-1.25;if(b>.3){r.x=min(r.x,b);continue;}q=vec3(dot(q.xz,vec2(-f.y,f.x)),q.y,-dot(q.xz,f));q.xz=rot(g)*q.xz;vec2 d=person(q,role,pose);d.y+=10.;if(d.x<r.x){r=d;gR=role;}}
 return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.003,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float sha(vec3 p,vec3 l,float m){float t=.06,s=1.;for(int i=0;i<20;i++){float d=map(p+l*t).x;s=min(s,10.*d/t);t+=clamp(d,.06,.7);if(s<.02||t>m)break;}return clamp(s,0.,1.);}
vec3 lamp(){return uP.x<.5?vec3(-3.4,4.8,9.4):uP.x<1.5?vec3(-5.,7.,24.):uP.x<2.5?vec3(-3.9,6.,6.):uP.x<3.5?vec3(-6.,7.,4.):vec3(-.6,4.7,10.);}
void main(){vec3 ro=vec3(1.6,3.3,0.),ta=vec3(-.1+uM.x*2.+.2*sin(uT*.11),1.6+uM.y*.8,10.),rd;if(uP.x>.5&&uP.x<2.5)ta.y=2.1;cam(ro,ta,1.55,rd);
 float t=.1;vec2 h;for(int i=0;i<120;i++){h=map(ro+rd*t);if(h.x<.0014*t||t>90.)break;t+=min(h.x,3.)*.88;}float role=gR;
 vec3 sun=uP.y<.5?normalize(vec3(-.5,.7,-.35)):uP.y<1.5?normalize(vec3(-.75,.16,.45)):normalize(vec3(-.5,.75,-.4));vec3 sc=uP.y<.5?vec3(.05,.065,.1):uP.y<1.5?vec3(.75,.38,.2):vec3(1.25,1.15,1.);
 vec3 sky=uP.y<.5?mix(vec3(.035,.04,.055),vec3(.006,.008,.016),clamp(rd.y*3.,0.,1.)):uP.y<1.5?mix(vec3(.75,.36,.18),vec3(.1,.12,.24),clamp(rd.y*2.6,0.,1.)):mix(vec3(.75,.77,.78),vec3(.3,.46,.7),clamp(rd.y*2.,0.,1.));
 if(uP.y<.5){vec2 q=rd.xy/rd.z*55.;sky+=step(.972,h2(floor(q)))*smoothstep(.28,.0,length(fract(q)-.5))*.7;}
 float az=rd.x/rd.z;float mt=.055+.085*fbm(vec2(az*3.+4.,1.))+.02*fbm(vec2(az*14.,3.));if(rd.y<mt)sky=mix(sky,uP.y<.5?vec3(.012,.014,.02):uP.y<1.5?vec3(.13,.09,.12):vec3(.42,.4,.41),.93);
 vec3 lp=vec3(1.8+sin(uT*.23)*2.2,8.+sin(uT*.37)*.9,26.),c;float bl=0.;if(uP.z>2.5&&uP.z<3.5){float d=length(cross(rd,lp-ro));bl=(.035/(d*d+.03)+.35*exp(-d*1.3))*(.85+.15*sin(uT*9.));}
 if(t>88.||h.x>.05*t)c=sky;else{vec3 p=ro+rd*t,n=nrm(p);float m=h.y;vec3 al=vec3(.4);
  if(m<1.5){al=uP.x>2.5&&uP.x<3.5?mix(vec3(.24,.25,.13),vec3(.36,.31,.2),fbm(p.xz*2.)):vec3(.46,.38,.29)*(.7+.5*fbm(p.xz*1.7));float rw=uP.x<.5?2.8:uP.x<1.5?4.1:uP.x<2.5?2.7:0.;if(abs(p.x)<rw&&n.y>.6){al=vec3(.16,.16,.165)*(.75+.5*fbm(p.xz*4.));float ln=uP.x>.5&&uP.x<1.5?step(abs(p.x),.14)*step(fract(p.z*.16),.55):step(abs(p.x),.06)*step(fract(p.z*.28),.5);al=mix(al,uP.x>1.5?vec3(.6,.5,.15):vec3(.7),ln*.8);if(uP.x>.5)al=mix(al,vec3(.6),step(abs(abs(p.x)-rw+.25),.06)*.8);}if(n.y<.6)al*=.7;}
  else if(m<2.5)al=vec3(.5,.49,.45)*(.75+.4*fbm(p.xy*1.4));else if(m<3.5)al=vec3(.33,.35,.36);else if(m<4.5)al=mix(vec3(.75),vec3(.65,.08,.05),step(.5,fract(p.x*.9)));
  else if(m<6.5)al=vec3(.8);else if(m<7.5){al=vec3(.75,.74,.68);vec2 q=p.xy;float ty=step(.35,fract(q.y*7.))*step(.3,h2(floor(q*vec2(17.,7.))));al=mix(al,uP.x<.5?vec3(.5,.06,.04):vec3(.1),ty*.8);}else if(m<8.5)al=vec3(.23,.17,.12);
  else if(m<9.5){vec3 q=tp(p);al=uP.z<1.5?vec3(.1,.11,.12):vec3(.24,.26,.2);if(q.y<(uP.z<1.5?.5:.62)&&abs(q.x)>(uP.z<1.5?.74:.95))al=vec3(.03);if(uP.z<1.5&&q.y>.98&&q.y<1.3)al=vec3(.02,.025,.03);if(uP.z>1.5){if(q.z<-2.8&&q.y>1.38&&q.y<1.92&&abs(q.x)>.03&&abs(q.x)<.92||abs(q.x)>1.1&&q.z<-1.95&&q.z>-2.6&&q.y>1.38&&q.y<1.88)al=vec3(.025,.03,.035);if(q.z<-2.8&&q.y>.72&&q.y<1.2&&abs(q.x)<.5)al*=.25+.6*step(.4,fract(q.y*11.));if(q.z>-1.45)al*=.86+.14*step(.12,fract(q.z*1.6));}}
  else if(m<10.5)al=mix(vec3(.07,.06,.055),vec3(.6,.57,.52),step(.52,vn(p.xz*2.6+p.y*2.)));
  else{m-=10.;if(m<11.5)al=cloth(role);else if(m<12.5)al=cloth(role)*.7;else if(m<13.5)al=vec3(.72,.5,.38);else if(m<14.5)al=vec3(.07,.055,.05);else if(m<15.5)al=cloth(role)*.8;else al=vec3(.7);}
  c=al*(uP.y<.5?vec3(.02,.024,.034):uP.y<1.5?vec3(.13,.12,.17):vec3(.34,.38,.44))*(.6+.4*n.y);c+=al*sc*max(dot(n,sun),0.)*sha(p+n*.02,sun,14.);
  if(uP.y<1.5){vec3 L=lamp()-p;float d2=dot(L,L);vec3 l=L/sqrt(d2);c+=al*vec3(1.,.83,.58)*max(dot(n,l),0.)*sha(p+n*.02,l,sqrt(d2)-.4)*(uP.y<.5?52.:14.)/(3.+d2);}
  if(uP.y<.5){c+=al*max(dot(n,-rd),0.)*.8/(1.+t*t*.03)*smoothstep(.86,.99,dot(rd,normalize(ta-ro)));}
  if(uP.z>.5&&uP.z<2.5&&uP.y<1.5){vec3 q=tp(p);float hl=smoothstep(.17,.1,length(vec2(abs(q.x)-(uP.z<1.5?.62:.8),q.y-(uP.z<1.5?.62:.85))))*step(q.z,-1.5);c+=vec3(1.,.93,.75)*hl*2.;}
  if(m>5.5&&m<6.5)c+=vec3(.4,.6,1.)*1.2;if(bl>0.){vec3 L=lp-p;c+=al*uC*max(dot(n,normalize(L)),0.)*16./(10.+dot(L,L)*.2);}
  float fg=1.-exp(-t*(uP.y>1.5?.012:.018));c=mix(c,sky,fg*.8);}
 if(uP.y<1.5){vec3 L=lamp()-ro;float d=length(cross(rd,L));c+=vec3(1.,.8,.5)*.006/(d*d+.012)*step(length(L)-1.,t);}
 c+=(uC*.6+.4)*bl;gl_FragColor=vec4(pow(max(c,0.)*1.3,vec3(.72)),1.);}`;

const OBJECT = HEAD + `
// evidence photograph on a steel table. uP: item 0 disc 1 cube 2 ring 3 tablet 4 canister 5 sphere 6 shard 7 card 8 device 9 implant, glow 0/1, scorched 0/1
float gl(vec2 g){vec2 i=floor(g),f=fract(g)*1.5-.25;if(f.x<0.||f.y<0.||f.x>1.||f.y>1.)return 0.;vec2 c=vec2(abs(f.x-.5)*2.,f.y);return max(step(.5,h2(floor(c*vec2(2.,4.))+i*7.3))*step(.2,fract(c.x*2.))*step(.2,fract(c.y*4.)),smoothstep(.09,.03,abs(length(f-.5)-.36))*step(.45,h2(i+3.)));}
vec3 ip(vec3 p){p.xz=rot(.5+.08*sin(uT*.1))*p.xz;return p;}
float item(vec3 p){float k=uP.x;
 if(k<.5)return max(ell(p-vec3(0,.16,0),vec3(1.05,.17,1.05)),-(abs(length(p.xz)-.62)-.018));
 if(k<1.5){vec3 q=p-vec3(0,.55,0);float d=box(q,vec3(.5))-.03;vec3 a=abs(abs(q)-.25);return max(d,-max(min(min(a.x,a.y),a.z)-.012,.52-max(max(abs(q.x),abs(q.y)),abs(q.z))));}
 if(k<2.5)return tor(p-vec3(0,.13,0),vec2(.8,.13));
 if(k<3.5)return box(p-vec3(0,.09,0),vec3(.8,.06,1.05))-.03-.012*fbm(p.xz*5.);
 if(k<4.5){vec3 q=(p-vec3(0,.36,0)).yxz;float d=cyl(q,.34,.95)-.02;return min(d,cyl(vec3(q.x,abs(q.y)-.8,q.z),.385,.07));}
 if(k<5.5)return length(p-vec3(0,.62,0))-.62;
 if(k<6.5){vec3 q=p-vec3(0,.12,0);return max(box(q,vec3(1.1,.05,.75))-.01,dot(q.xz,normalize(vec2(.7,.6)))-.55+.12*vn(p.xz*5.))*.8;}
 if(k<7.5)return box(p-vec3(0,.03,0),vec3(.85,.012,.55))-.02;
 if(k<8.5){float d=box(p-vec3(0,.2,0),vec3(.95,.17,.6))-.03;d=min(d,cyl(p-vec3(-.45,.42,0),.22,.06));d=min(d,cap(p,vec3(.5,.4,.3),vec3(.5,.95,.42),.022));return min(d,box(p-vec3(.38,.41,-.15),vec3(.34,.02,.22)));}
 float d=cap(p,vec3(-.16,.09,0),vec3(.16,.09,0),.08);for(int i=0;i<3;i++){float f=float(i)-1.;d=min(d,cap(p,vec3(.2,.08,f*.03),vec3(.55,.03,f*.2+.05*sin(f*4.)),.01));}return d;}
vec2 map(vec3 p){vec2 r=vec2(p.y,1.);float d=item(ip(p))*.9;if(d<r.x)r=vec2(d,2.);d=box(p-vec3(.15,.012,-1.55),vec3(1.5,.012,.14));if(d<r.x)r=vec2(d,3.);vec3 q=p-vec3(-1.75,.012,.7);q.xz=rot(-.2)*q.xz;d=box(q,vec3(.36,.012,.26));if(d<r.x)r=vec2(d,4.);return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.0015,0);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x,map(p+e.yxy).x,map(p+e.yyx).x)-d);}
float sha(vec3 p,vec3 l){float t=.02,s=1.;for(int i=0;i<24;i++){float d=map(p+l*t).x;s=min(s,8.*d/t);t+=clamp(d,.02,.3);if(s<.02||t>5.)break;}return clamp(s,0.,1.);}
void main(){vec3 ro=vec3(-.5+uM.x*.8,3.1+uM.y*.5,-3.5),rd;float z=uP.x>8.5?3.4:2.15;cam(ro,vec3(-.05,.2,uP.x>8.5?0.:-.1),z,rd);float t=.1;vec2 h;for(int i=0;i<100;i++){h=map(ro+rd*t);if(h.x<.0008*t||t>14.)break;t+=h.x*.9;}
 vec3 p=ro+rd*t,n=nrm(p),q=ip(p),al,em=vec3(0);float sp=.3,gs=20.;
 if(h.y<1.5){float br=fbm(vec2(p.x*2.,p.z*60.));al=vec3(.34,.355,.37)*(.75+.35*br);al*=1.-.3*smoothstep(.6,.8,fbm(p.xz*1.3+7.));sp=.35*br+.1;gs=14.;}
 else if(h.y<2.5){float k=uP.x;al=k<.5||k>1.5&&k<2.5||k>4.5&&k<5.5?vec3(.42,.43,.45):k<1.5?vec3(.1,.105,.12):k<3.5?vec3(.33,.28,.21):k<4.5?vec3(.3,.33,.28):k<6.5?vec3(.5,.5,.52):k<7.5?vec3(.8,.79,.74):k<8.5?vec3(.2,.21,.2):vec3(.55,.55,.57);sp=.9;gs=60.;al*=.8+.35*fbm(q.xz*7.+q.y*5.);
  float g=0.;if(k<.5&&n.y>.5){float a=atan(q.x,q.z);g=gl(vec2(a*6.4,(length(q.xz)-.68)*9.))*step(abs(length(q.xz)-.79),.1);}else if(k>1.5&&k<2.5){g=gl(vec2(atan(q.x,q.z)*9.,(length(q.xz)-.7)*8.))*step(abs(length(q.xz)-.8),.07)*step(.6,n.y);}else if(k>2.5&&k<3.5&&n.y>.7){g=gl(q.xz*vec2(6.,6.))*step(abs(q.x),.66)*step(abs(q.z),.9);sp=.12;}else if(k>5.5&&k<6.5&&n.y>.7)g=gl(q.xz*vec2(7.,7.))*step(abs(q.z+.1),.14);else if(k<1.5&&k>.5)g=step(max(max(abs(q.x),abs(q.y-.55)),abs(q.z)),.518)*.8;
  al*=1.-.65*g;if(uP.y>.5)em=uC*g*(.7+.3*sin(uT*1.7));if(uP.y>.5&&k>4.5&&k<5.5)em=uC*pow(max(dot(n,-rd),0.),3.)*(.3+.3*fbm(q.xy*3.+uT*.3));
  if(k>6.5&&k<7.5&&n.y>.7){al=mix(al,vec3(.12,.16,.3),step(.32,q.z)*.9);al=mix(al,vec3(.35),step(abs(q.x+.5),.22)*step(abs(q.z+.05),.27));al=mix(al,vec3(.15),step(-.15,q.x)*step(q.x,.7)*step(abs(q.z+.08),.24)*step(.55,fract(q.z*9.))*.7);}
  if(k>7.5&&k<8.5){if(q.y>.42&&q.x>.0&&abs(q.x-.38)<.3&&abs(q.z+.15)<.18){float l=step(.5,h2(floor(q.xz*vec2(30.,14.))));al=vec3(.03);em=uC*l*(uP.y>.5?.7:.05);}al=mix(al,vec3(.55,.3,.12),step(.62,fbm(q.xz*4.+q.y*3.))*.5);}
  if(uP.z>.5){float b=smoothstep(.35,.65,fbm(q.xz*2.3+3.));al=mix(al,vec3(.045,.04,.035),b*.85);sp*=1.-.8*b;}}
 else if(h.y<3.5){float x=(p.x+1.35)*10.;float tk=step(fract(x),.1)*step(p.z,mod(floor(x),5.)<.5?-1.5:-1.6);al=mix(vec3(.86,.85,.8),vec3(.05),max(tk,step(-1.45,p.z)*mod(floor(x*.5),2.)));sp=.1;}
 else{vec3 w=p-vec3(-1.75,0,.7);w.xz=rot(-.2)*w.xz;al=vec3(.88,.86,.76);al=mix(al,vec3(.15,.13,.2),step(abs(w.x),.27)*step(abs(w.z),.18)*step(.6,fract(w.z*13.))*step(.3,h2(floor(w.xz*vec2(22.,13.)))));sp=.05;}
 vec3 fl=ro+vec3(.9,.9,.1)-p;float d2=dot(fl,fl);vec3 l=fl/sqrt(d2);float s=sha(p+n*.004,l);vec3 c=al*.1*(.6+.4*n.y)+al*max(dot(n,l),0.)*s*17./(1.+d2)+vec3(1.)*pow(max(dot(reflect(rd,n),l),0.),gs)*sp*s*.5;
 if(h.y>1.5&&h.y<2.5){vec3 rf=reflect(rd,n);c+=al*(.12+.5*smoothstep(.2,.9,rf.y)*step(.5,fract(rf.x*1.2+.3)))*sp*.35;}
 float ao=clamp(map(p+n*.09).x/.09,0.,1.);c*=.5+.5*ao;c+=em;gl_FragColor=vec4(pow(max(c,0.)*1.1,vec3(.74)),1.);}`;

const POST = `precision highp float;uniform sampler2D uS;uniform vec2 uR;uniform float uT,uV,uG,uL;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
// uV: 0 colour 1 night 2 thermal 3 mono 4 clean 5 film 6 alien 7 sonar 8 dream. uL: 0 none 1 porthole 2 periscope 3 visor 4 cockpit 5 probe 7 robot 8 facets
void main(){vec2 u=gl_FragCoord.xy/uR;vec2 c=u-.5;bool tv=uV<3.5;if(tv)u=.5+c*(1.+.07*dot(c,c));if(uL>2.5&&uL<3.5)u=.5+c*(1.+.22*dot(c,c))*.93;float ft=floor(uT*18.);
 if(uL>7.5){vec2 g=c*vec2(1.6,1.)*46.;g.x*=1.1547;g.y+=.5*mod(floor(g.x),2.);vec2 k=fract(g)-.5;u-=k*vec2(.0118,.0217)*.6;}
 if(uV>4.5&&uV<5.5){float f=floor(uT*16.);u+=vec2(h(vec2(f,1.))-.5,h(vec2(f,2.))-.5)*vec2(.004,.009);u=.5+(u-.5)*.985;}
 if(uV>7.5)u+=.006*vec2(sin(u.y*9.+uT*.7),cos(u.x*8.+uT*.6));
 float band=step(.985-uG*.35,h(vec2(floor(u.y*38.),ft)));if(tv||uG>.12)u.x+=band*(h(vec2(ft,floor(u.y*38.)))-.5)*.16*uG;float roll=step(.93,h(vec2(floor(uT*1.3),3.)))*uG;if(tv&&roll>.05)u.y=fract(u.y+roll*.13*fract(uT*1.3));
 float ca=(tv?.0012:.0004)+.006*uG+(uV>5.5&&uV<6.5?.006:0.);vec3 a=vec3(texture2D(uS,u+vec2(ca,0)).r,texture2D(uS,u).g,texture2D(uS,u-vec2(ca,0)).b);float l=dot(a,vec3(.3,.59,.11));float n=h(gl_FragCoord.xy+fract(uT)*91.);
 if(uV<.5){a=mix(vec3(l),a,.72);a=mix(a,a*a*(3.-2.*a),.35);a+=(n-.5)*(.07+.12*uG);}
 else if(uV<1.5){l=pow(l*1.9,.72);a=vec3(.16,.95,.42)*l+(n-.5)*.17;}
 else if(uV<2.5){l=clamp(l*1.25,0.,1.);a=mix(mix(vec3(.02,0.,.14),vec3(.55,.02,.45),smoothstep(0.,.35,l)),mix(vec3(1.,.45,.05),vec3(1.,1.,.85),smoothstep(.65,1.,l)),smoothstep(.3,.68,l))+(n-.5)*.05;}
 else if(uV<3.5){a=vec3(l)+(n-.5)*.09;}
 else if(uV<4.5){a=mix(a,a*a*(3.-2.*a),.4);a+=(n-.5)*(.028+.1*uG);}
 else if(uV<5.5){l=smoothstep(.02,.92,l);a=mix(vec3(.07,.05,.035),vec3(.97,.88,.7),l);float f=floor(uT*16.);a*=.9+.13*h(vec2(f,4.));float sx=h(vec2(floor(uT*3.),8.));a+=.3*smoothstep(.0016,.0,abs(u.x-sx-.002*sin(u.y*20.)))*step(.45,h(vec2(floor(uT*3.),5.)));vec2 g=u*vec2(29.,18.),gi=floor(g),gr=vec2(h(gi*.713+f*.317),h(gi*1.31+f*.171));a-=.55*step(.988,gr.x)*smoothstep(.07*gr.y+.02,.0,length((fract(g)-.2-.6*gr.yx)*vec2(1.,.7+gr.y)));a+=(n-.5)*.13;}
 else if(uV<6.5){vec3 q=.5+.5*cos(6.283*(l*.45+vec3(.1,.36,.55)+.15*length(c))+.4*sin(uT*.2));a=mix(a*vec3(.95,1.02,1.08),q*l*1.35,.13);a*=.94+.06*sin(length(c)*90.-uT*2.);a+=(n-.5)*.03;}
 else if(uV<7.5){float an=atan(c.y+.62,c.x),r=length(c+vec2(0,.62));float sw=fract(uT*.16-0.);float rr=abs(r-sw*1.25);l=pow(l*1.5,1.25)*(.55+.9*exp(-rr*7.))*(.55+.75*vn(vec2(an*90.,r*60.)));a=vec3(1.,.62,.16)*l+vec3(1.,.6,.15)*(.35*smoothstep(.006,.0,rr)+.12*smoothstep(.0025,.0,abs(fract(r*5.)-.5)/5.));a*=step(abs(an-1.5708),1.02);a+=(n-.5)*.05*vec3(1.,.6,.2);}
 else{vec3 b=vec3(0);for(int i=1;i<9;i++){float f=float(i);b+=texture2D(uS,u-c*f*.022).rgb;}a=mix(a,b/8.,smoothstep(.05,.5,length(c))*.9+.1);a=mix(vec3(dot(a,vec3(.33))),a,1.25)*vec3(.95,1.,1.1)+pow(b/8.,vec3(2.))*.5;}
 if(tv)a*=.93+.07*sin(gl_FragCoord.y*2.2);a*=1.-.75*dot(c,c)*(tv?1.5:uV>4.5&&uV<5.5?2.3:.9);
 vec2 q=c*vec2(uR.x/uR.y,1.);float r=length(q);
 if(uL>.5&&uL<1.5){float m=smoothstep(.452,.446,r);vec3 rim=vec3(.1,.105,.105)*(.55+.9*pow(max(0.,1.-abs(r-.485)*24.),1.)*(.5+.5*q.y/r))*(.8+.3*vn(q*40.));float b=atan(q.y,q.x)*1.9099;float bo=length(vec2((fract(b)-.5)*.27,r-.488));rim=mix(rim,vec3(.17)*(1.-bo*30.),smoothstep(.022,.018,bo));rim*=smoothstep(.62,.52,r)*.8+.2;a=mix(rim,a*(1.-smoothstep(.36,.45,r)*.5),m);}
 else if(uL>1.5&&uL<2.5){float m=smoothstep(.462,.455,r);float ln=smoothstep(.0016,.0007,min(abs(q.x),abs(q.y)));vec2 tk=abs(fract(q*20.)-.5)/20.;ln=max(ln,smoothstep(.0014,.0006,.025-tk.x)*step(abs(q.y),.012));ln=max(ln,smoothstep(.0014,.0006,.025-tk.y)*step(abs(q.x),.012));a=mix(a,vec3(.01),ln*.85)*m;}
 else if(uL>2.5&&uL<3.5){float e=length(c*vec2(1.72,1.9)+vec2(0,.06));a*=smoothstep(1.03,.9,e);a+=vec3(.25,.32,.36)*.35*smoothstep(.022,.0,abs(e-.9))*smoothstep(-.1,.5,c.y);a+=vec3(.5)*.13*smoothstep(-.18,-.5,c.y)*vn(q*7.)*(.5+.5*sin(uT*1.3));}
 else if(uL>3.5&&uL<4.5){float y=u.y-.17-.045*cos(c.x*4.);float d=smoothstep(.006,-.004,y);float s=min(abs(abs(c.x)-.2-.28*(u.y-.2))-.013,.975-u.y-.05*c.x*c.x);d=max(d,smoothstep(.004,-.002,s));vec3 b=vec3(.022,.024,.026)*(1.+.8*vn(q*30.));vec2 g=vec2(c.x*22.,(u.y-.015)*26.);vec2 i=floor(g);float o=h(i);float dl=length(fract(g)-.5);if(y<-.018){b+=step(.45,o)*smoothstep(.38,.33,dl)*vec3(.03);b+=step(.45,o)*smoothstep(.05,.02,abs(dl-.3))*vec3(.18,.3,.22)*.6;b+=step(.86,o)*smoothstep(.16,.08,dl)*mix(vec3(1.,.35,.1),vec3(.3,1.,.6),step(.93,o))*(.5+.5*step(.4,fract(uT*.7+o*5.)));}a=mix(a,b,d);}
 else if(uL>4.5&&uL<5.5){vec2 g=(fract(q*4.+.5)-.5)/4.;a=mix(a,vec3(.02),.8*step(min(abs(g.x),abs(g.y)),.0011)*step(max(abs(g.x),abs(g.y)),.016));}
 else if(uL>6.5&&uL<7.5){vec2 g=abs(c);float b=step(.4,g.x)*step(abs(g.y-.4),.0022)*step(g.x,.44)+step(.35,g.y)*step(abs(g.x-.44),.0014)*step(g.y,.4);b+=step(abs(c.y),.0016)*step(abs(g.x-.022),.01)+step(g.x,.001)*step(abs(g.y-.036),.016);a=mix(a,vec3(.75,.85,.8),clamp(b,0.,1.)*.5);}
 else if(uL>7.5){vec2 g=c*vec2(1.6,1.)*46.;g.x*=1.1547;g.y+=.5*mod(floor(g.x),2.);vec2 k=abs(fract(g)-.5);a*=1.-.22*smoothstep(.36,.5,max(k.x,k.y));a*=smoothstep(.56,.44,length(c*vec2(1.,1.08)));}
 gl_FragColor=vec4(a,1.);}`;

const SRC = { hangar: HANGAR, containment: CONTAIN, portal: PORTAL, vista: VISTA, flir: FLIR, scan: SCAN, ship: SHIP, room: ROOM, outside: OUTSIDE, object: OBJECT };
export const GL_SCENES = new Set([...Object.keys(SRC), 'build']);

const CRAFT = ['saucer', 'triangle', 'tictac', 'orb', 'bell', 'cigar', 'egg', 'shard'];
const ENTITY = ['grey', 'tall', 'mantid', 'hybrid', 'luminous', 'shadow', 'empty'];
const idx = (list, v, d = 0) => { const s = String(v ?? '').toLowerCase().replace(/[^a-z]/g, ''); const i = list.findIndex((x) => s && (s.startsWith(x) || x.startsWith(s))); return i < 0 ? d : i; };
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);

const ROLES = ['guard', 'scientist', 'worker', 'cook', 'officer', 'cleaner', 'suit', 'child', 'civilian'], POSES = ['stand', 'walk', 'raise', 'carry', 'down'];
const crowd = (f) => [0, 1, 2].map((i) => { const p = (f.scene === 'room' || f.scene === 'outside') && Array.isArray(f.people) ? f.people[i] : null; return p ? idx(ROLES, p.role, 8) + 1 + 16 * idx(POSES, p.pose) : 0; });
function params(f) {
  const c = idx(CRAFT, f.craft);
  switch (f.scene) {
    case 'hangar': return [c, num(f.count, 1, 3, 1), num(f.crew, 0, 5, 3), idx(['work', 'dim', 'emergency'], f.light)];
    case 'containment': return [idx(ENTITY, f.entity), idx(['stand', 'sit', 'glass', 'tank', 'table'], f.pose), idx(['white', 'red', 'dark'], f.light), 0];
    case 'portal': return [idx(['dormant', 'unstable', 'open'], f.state, 2), idx(['void', 'desert', 'ocean', 'ruins', 'mirror'], f.world), f.figure ? 1 : 0, 0];
    case 'vista': return [idx(['moon', 'mars', 'ice', 'seafloor', 'desert', 'otherworld'], f.place), idx(['none', 'monolith', 'pyramid', 'spires', 'wreck', 'ring', 'dome'], f.structure), f.figure ? 1 : 0, 0];
    case 'flir': return [c, idx(['ocean', 'cloud', 'land'], f.over), num(f.count, 1, 3, 1), 0];
    case 'outside': return [idx(['gate', 'runway', 'road', 'pasture', 'bunker'], f.place), idx(['night', 'dusk', 'day'], f.time), idx(['none', 'car', 'truck', 'light', 'cattle'], f.thing), crowd(f).filter(Boolean).length];
    case 'object': return [idx(['disc', 'cube', 'ring', 'tablet', 'canister', 'sphere', 'shard', 'card', 'device', 'implant'], f.item, 8), f.glow ? 1 : 0, f.scorched ? 1 : 0, 0];
    case 'room': return [idx(['corridor', 'stairs', 'office', 'kitchen', 'lab', 'store'], f.place), idx(['white', 'dim', 'red', 'dark'], f.light), idx(['none', 'painting', 'door', 'boxes'], f.detail), crowd(f).filter(Boolean).length];
    case 'ship': return [idx(['dead', 'waking', 'awake'], f.state, 0), f.figure ? 1 : 0, 0, 0];
    case 'scan': { const e = idx(ENTITY, f.subject, -1); return e >= 0 && e < 6 ? [0, e, 0, 0] : [1, idx(CRAFT, f.subject), 0, 0]; }
    default: return [0, 0, 0, 0];
  }
}

function hex(v, scene) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v ?? ''));
  const n = parseInt(m ? m[1] : { containment: '7fd6c2', portal: '7aa8ff', vista: 'ff7a4d', scan: 'ff9a5c', hangar: '6fd0ff', ship: '8fe3d0' }[scene] || '6fd0ff', 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const half = (v) => Math.atan2(Math.sin(v), Math.cos(v));
export class SceneGL {
  constructor(canvas, width = 512) {
    this.canvas = canvas; this.w = width; this.prog = {}; this.z = 1.6; this.m = [0, 0]; this.slow = 0; this.eye = null; this.gain = 1; this.want = 1; this.met = 0; this.lens = { x: 0, y: 0, k: 1, yaw: 0, pitch: 0, roll: 0 }; this.goal = { ...this.lens };
    const gl = this.gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) { this.dead = true; return; }
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture(); this.fb = gl.createFramebuffer();
    this.resize(width);
  }
  resize(w) {
    const gl = this.gl; this.w = Math.round(w); this.h = Math.round(w * 10 / 16);
    this.canvas.width = Math.max(640, this.w); this.canvas.height = this.canvas.width * 10 / 16;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
  }
  // Returns the program, null if it cannot be built, or undefined while the graphics card is still working on it.
  program(name, source, sync = true) {
    const gl = this.gl; let e = this.prog[name];
    if (e === undefined) {
      const mk = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; };
      const p = gl.createProgram(), src = source || (name === 'post' ? POST : SRC[name]) || '', fs = mk(gl.FRAGMENT_SHADER, name === 'post' ? src : src.replace(/gl_FragCoord/g, 'FC').replace('precision highp float;', 'precision highp float;\nuniform vec3 uZ;\n#define FC (gl_FragCoord.xy*uZ.z+uZ.xy)\n'));
      gl.attachShader(p, mk(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(p, fs);
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); e = this.prog[name] = { p, fs };
    }
    if (!e || e.u) return e;
    if (!sync && this.par && !gl.getProgramParameter(e.p, this.par.COMPLETION_STATUS_KHR)) return undefined;
    if (!gl.getProgramParameter(e.p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error('scene failed', name.slice(0, 300), gl.getShaderInfoLog(e.fs), gl.getProgramInfoLog(e.p)); return (this.prog[name] = null); }
    e.u = {}; for (const k of ['uR', 'uT', 'uM', 'uA', 'uC', 'uP', 'uQ', 'uS', 'uV', 'uG', 'uL', 'uE', 'uW', 'uF', 'uK', 'uZ', 'uB', 'uO', 'uU', 'uJ']) e.u[k] = gl.getUniformLocation(e.p, k);
    return e;
  }
  // Composed scenes are cached by content; the last few are kept.
  built(feed, sync) {
    const key = `build:${signature(feed)}`, old = this.key; let s = this.program(key, key in this.prog ? '' : compose(feed, HEAD, PERSON), sync);
    this.settled = !!s; if (s === undefined) return old && this.keyFor === feed && this.prog[old]?.u ? this.prog[old] : undefined; // keep the old picture until the new one is ready
    if (s) this.keyFor = feed; if (s && key !== old) { this.key = key; this.gain = 1; this.met = 0; const all = Object.keys(this.prog).filter((k) => k.startsWith('build:') && k !== key); while (all.length > 5) { const k = all.shift(); if (this.prog[k]) this.gl.deleteProgram(this.prog[k].p); delete this.prog[k]; } }
    return s;
  }
  aim(feed, t, snap) { return this.turned(this.stand(feed, t, snap)); }
  // The player's own head: from where the camera points, turned round, up or down as far as they like.
  turned(e) {
    const L = this.lens, d = e.to.map((x, i) => x - e.at[i]), far = Math.hypot(...d) || 1; if (Math.abs(d[1] / far) > 0.985) d[2] += far * 0.18; const l = Math.hypot(...d) || 1;
    const y0 = Math.atan2(d[0], d[2]), p0 = Math.asin(Math.max(-1, Math.min(1, d[1] / l))), y = y0 + L.yaw, p = p0 + L.pitch, sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p), f = [sy * cp, sp, cy * cp], v = [-sy * sp, cp, -cy * sp], s = [cy, 0, -sy];
    return { ...e, to: e.at.map((x, i) => x + f[i] * l), up: v.map((x, i) => x * Math.cos(L.roll) - s[i] * Math.sin(L.roll)), yaw: y0, pitch: p0 };
  }
  // Whoever takes the wheel goes where they are looking: the view becomes the way ahead, and nothing on the screen jumps.
  face(feed) {
    const g = this.goal, L = this.lens, by = g.yaw; if (Math.abs(by) < 1e-4 && !(g.pitch && adrift(feed))) return; const a = feed.flight; if (a && !a.fix) return;
    if (a) a.h += (by * 180) / Math.PI; else {
      const e = eye(feed), d = e.to.map((x, i) => x - e.at[i]), free = adrift(feed), y = Math.atan2(d[0], d[2]) + by, p = Math.max(-1.35, Math.min(1.35, Math.asin(d[1] / (Math.hypot(...d) || 1)) + (free ? g.pitch : 0))), f = [Math.sin(y) * Math.cos(p) * 10, Math.sin(p) * 10, Math.cos(y) * Math.cos(p) * 10];
      feed.camera = { ...(feed.camera || {}), zoom: e.zoom, at: [...e.at], look: e.at.map((x, i) => x + f[i]), move: 'still', live: true }; delete feed.camera.path; if (free) { L.pitch -= g.pitch; g.pitch = 0; }
    }
    L.yaw -= by; g.yaw = 0; if (this.eye && this.eyeFor === feed) { const e = eye(feed); this.eye.to = this.eye.at.map((x, i) => x + e.to[i] - e.at[i]); }
  }
  stand(feed, t, snap) {
    const path = Array.isArray(feed.camera?.path) ? feed.camera.path.filter((x) => x && typeof x === 'object').slice(0, 10) : [];
    if (path.length > 1 && !feed.camera.live) { // a recorded clip: the camera follows its points, then starts again
      if (this.clipFor !== feed) { this.clipFor = feed; this.clip0 = t; } const leg = num(feed.camera.seconds, 1, 30, 5), x = snap ? 0 : ((t - this.clip0) / leg) % (path.length - 0.4), i = Math.min(path.length - 2, Math.floor(x)), u = Math.min(1, x - i), w = u * u * (3 - 2 * u), a = eye({ ...feed, camera: path[i] }), b = eye({ ...feed, camera: path[i + 1] }), mix = (p, q) => p.map((v, j) => v + (q[j] - v) * w);
      const at = mix(a.at, b.at), to = mix(a.to, b.to); to[0] += Math.sin(t * 1.3) * 0.03; to[1] += Math.sin(t * 1.7) * 0.03; return { at, to, zoom: a.zoom + (b.zoom - a.zoom) * w, lamp: a.lamp, round: a.round };
    }
    const g = eye(feed); if (!this.eye || snap || this.eyeFor !== feed) { this.eye = { at: [...g.at], to: [...g.to], zoom: g.zoom }; this.eyeFor = feed; }
    const e = this.eye, k = feed.camera?.live ? 0.3 : 0.035; for (let i = 0; i < 3; i++) { e.at[i] += (g.at[i] - e.at[i]) * k; e.to[i] += (g.to[i] - e.to[i]) * k; } e.zoom += (g.zoom - e.zoom) * k;
    const at = [...e.at], to = [...e.to], d = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]), s = Math.min(1, d / 10);
    if (g.move === 'drift') { at[0] += Math.sin(t * 0.13) * 0.35 * s; at[1] += Math.sin(t * 0.19) * 0.12 * s; } else if (g.move === 'handheld') { to[0] += (Math.sin(t * 1.1) + Math.sin(t * 2.3) * 0.5) * 0.012 * d; to[1] += (Math.sin(t * 1.4) + Math.sin(t * 2.9) * 0.4) * 0.01 * d; } else if (g.move === 'forward') { const f = Math.min(0.12, 0.02 * d) * (0.5 - 0.5 * Math.cos(t * 0.09)) * 1.5; for (let i = 0; i < 3; i++) at[i] += (to[i] - at[i]) * f; at[1] += Math.sin(t * 2.1) * 0.008; } else if (g.move === 'orbit') { const a = t * 0.07, x = at[0] - to[0], z = at[2] - to[2]; at[0] = to[0] + x * Math.cos(a) - z * Math.sin(a); at[2] = to[2] + x * Math.sin(a) + z * Math.cos(a); }
    to[0] += this.m[0] * d * 0.16; to[1] += this.m[1] * d * 0.09; return { at, to, zoom: e.zoom, lamp: g.lamp, round: g.round };
  }
  // The map of the ground below, as a small picture on the second texture unit. The last few are kept.
  ground(feed) {
    const gl = this.gl, key = mapKey(feed.below); this.maps ??= new Map(); gl.activeTexture(gl.TEXTURE1); let m = this.maps.get(key);
    if (!m) { m = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, paint(feed.below)); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); this.maps.set(key, m); while (this.maps.size > 3) { const [k, t] = this.maps.entries().next().value; gl.deleteTexture(t); this.maps.delete(k); } }
    gl.bindTexture(gl.TEXTURE_2D, m); gl.activeTexture(gl.TEXTURE0);
  }
  // Exposure like a real camera's: measured from the picture now and then, so no scene is lost in the dark or burnt out.
  meter() {
    const gl = this.gl, n = 28, px = new Uint8Array(this.w * 4), v = []; for (let j = 0; j < n; j++) { gl.readPixels(0, Math.floor(((j + 0.5) / n) * this.h), this.w, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 52) v.push((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255); }
    v.sort((a, b) => a - b); const hi = v[Math.floor(v.length * 0.8)], top = v[Math.floor(v.length * 0.97)]; let k = 1;
    if (hi < 0.3 && top < 0.8) k = Math.min((0.3 / Math.max(hi, 0.04)) ** 1.4, (0.85 / Math.max(top, 0.04)) ** 1.4); else if (hi > 0.78) k = (0.7 / hi) ** 2.2;
    return Math.min(5, Math.max(0.25, this.gain * k));
  }
  draw(feed, t, mouse, sync = false) {
    if (this.dead) return false; stage(feed); if (!sync) { const last = this.road?.feed === feed ? this.road : { feed, t, s: feed.went || 0 }, gone = clampStep(t - last.t) * (feed.auto ? 0 : num(feed.travel, -80, 80, 0)); if (feed.flight) drift(feed, clampStep(t - last.t)); this.road = { feed, t, s: last.s + gone }; now.t = t % 3600; now.s = this.road.s; }
    const gl = this.gl, custom = feed.scene === 'build', post = this.program('post'), s = custom ? this.built(feed, sync) : this.program(feed.scene); if (!custom) this.settled = !!s;
    if (!post || s === null) return false;
    const view = viewpoint(feed), P = params(feed), a = s ? num(feed.anomaly, 0, 1, 0) : 1;
    const v = idx(['color', 'night', 'thermal', 'mono', 'clean', 'film', 'alien', 'sonar', 'dream'], feed.vision || view.vision, feed.scene === 'flir' ? 3 : feed.scene === 'containment' && P[2] === 2 ? 1 : 0);
    const L = this.lens; for (const q in L) L[q] += (this.goal[q] - L[q]) * (sync ? 1 : 0.16); mouse = mouse.map((q) => q / (L.k * L.k)); // looking closer casts finer rays, so nothing blurs
    this.m[0] += (mouse[0] - this.m[0]) * 0.06; this.m[1] += (mouse[1] - this.m[1]) * 0.06;
    if (feed.scene === 'flir') { L.x = half(L.yaw) * 0.9; L.y = Math.max(-2, Math.min(2, half(L.pitch) * 1.3)); this.goal.x = L.x; this.goal.y = L.y; } // a tracker looks along its own beam: turning it slides the picture
    const target = P[1] === 2 ? -0.62 : 1.2; this.z += (target - this.z) * 0.025;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h);
    if (s) {
      gl.useProgram(s.p);
      gl.uniform2f(s.u.uR, this.w, this.h); gl.uniform1f(s.u.uT, t % 3600); gl.uniform2f(s.u.uM, ...this.m); gl.uniform1f(s.u.uA, a); gl.uniform3f(s.u.uZ, ((L.x + 1 - 1 / L.k) / 2) * this.w, ((L.y + 1 - 1 / L.k) / 2) * this.h, 1 / L.k);
      gl.uniform3f(s.u.uC, ...hex(feed.color, feed.scene)); gl.uniform4f(s.u.uP, ...P); gl.uniform4f(s.u.uQ, this.z, ...crowd(feed)); if (s.u.uJ) { gl.uniform3f(s.u.uJ, L.yaw, L.pitch, L.roll); this.eyeNow = this.turned({ at: [0, 1.6, 0], to: [0, 1.6, 10], zoom: 1.6, lamp: 0 }); }
      if (custom) { const e = this.eyeNow = this.aim(feed, t, sync); gl.uniform3f(s.u.uE, ...e.at); if (s.u.uO) { const o = new Float32Array(16); orbs(feed).forEach((b, i) => o.set([...b.dir, b.r], i * 4)); gl.uniform4fv(s.u.uO, o); } gl.uniform1f(s.u.uW, sync ? feed.went || 0 : this.road.s); gl.uniform3f(s.u.uF, ...e.to); gl.uniform3f(s.u.uU, ...e.up); if (feed.flight && s.u.uB) { const q = feed.flight, [bx, by, bz, bh] = q.fix || [q.x, q.y, q.z, q.h]; this.ground(feed); gl.uniform1i(s.u.uG, 1); gl.uniform4f(s.u.uB, bx, by, bz, (bh * Math.PI) / 180); } this.gain += (this.want - this.gain) * 0.06; const k = () => gl.uniform4f(s.u.uK, e.zoom, e.lamp, v === 2 ? 1 : v === 7 ? 2 : 0, this.gain); k();
        if (v !== 2 && v !== 7 && (!this.met || t - this.met > 3 || t < this.met)) { gl.drawArrays(gl.TRIANGLES, 0, 3); const first = !this.met; this.met = t || 0.01; for (let i = 0; i < (first ? 2 : 1); i++) { this.want = this.meter(); if (first) { this.gain = this.want; k(); gl.drawArrays(gl.TRIANGLES, 0, 3); } } } }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else { gl.clearColor(0.05, 0.055, 0.055, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.useProgram(post.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(post.u.uS, 0); gl.uniform2f(post.u.uR, this.canvas.width, this.canvas.height);
    gl.uniform1f(post.u.uT, t % 97); gl.uniform1f(post.u.uV, v); gl.uniform1f(post.u.uG, a * 0.8); gl.uniform1f(post.u.uL, view.lens || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return s ? true : 'wait';
  }
  // Drop resolution on slow GPUs instead of dropping frames.
  pace(ms) { if (ms > 250) return; this.slow = this.slow * 0.95 + ms * 0.05; if (this.slow > 70 && this.w > 340) { this.resize(this.w * 0.75); this.slow = 20; } }
}

const clampStep = (x) => (x > 0 && x < 0.5 ? x : 0);

// A still photograph, for documents.
let still;
export function photograph(feed) {
  try {
    still ??= new SceneGL(document.createElement('canvas'), 560);
    still.z = feed.pose === 'glass' ? -0.62 : 1.2;
    if (!still.draw({ vision: 'mono', ...feed, anomaly: feed.anomaly ?? 0.05 }, 7 + Math.random() * 60, [0, 0], true)) return null;
    return still.canvas.toDataURL('image/jpeg', 0.82);
  } catch { return null; }
}
