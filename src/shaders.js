// GLSL for the three kinds of thing on screen: the sky, flat painted scenery
// layers, and the orbs. Nothing here samples a pre-made picture of an orb or a
// sky. Both are drawn per pixel, every frame, so they can move and morph.

const NOISE = /* glsl */ `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
mat2 rot2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
`;

// The world starts as a warm grey underpainting. Each pop raises uReveal a
// little and the colour comes in everywhere at once.
const UNDER = /* glsl */ `
uniform sampler2D uMask; uniform vec2 uRes; uniform float uReveal;
vec3 underpaint(vec3 c){
  float m=clamp(texture2D(uMask, gl_FragCoord.xy/uRes).r+uReveal,0.,1.);
  float l=dot(c,vec3(.3,.59,.11));
  vec3 sep=mix(vec3(l)*vec3(1.12,1.,.84), c, .38)*1.02;
  return mix(sep,c,smoothstep(.03,.9,m));
}
`;

export const SKY_VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }
`;

export const SKY_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 cTop,cMid,cHor,cLow,cGlow;
uniform float uHor,uStars,uMoon,uMoonR,uWater,uMist,uRays,uMilky,uCloud,uGlowAmt,uAurora,uTime,uAspect,uWarp,uZoom;
uniform vec2 uMoonPos,uGlowPos,uPan;
${NOISE}
${UNDER}
void main(){
  vec2 p=(vUv-.5)*2.; p.x*=uAspect; p*=uZoom; p+=uPan;
  // during a world change the whole sky is stirred like wet paint
  if(uWarp>0.){
    float a=uWarp*2.4*exp(-length(p)*.7);
    p=rot2(a)*p; p+=uWarp*.35*(vec2(fbm(p*1.5+uTime*.4),fbm(p*1.5-uTime*.4+7.))-.5);
  }
  float boil=floor(uTime*6.);
  float w=fbm(p*1.3+vec2(uTime*.012,0.))-.5;
  float w2=fbm(p*vec2(.6,3.2)+vec2(-uTime*.008,3.));
  float h=p.y-uHor;
  float t=clamp(h/(1.-uHor)+w*.28,0.,1.);
  vec3 col=mix(cHor,cMid,smoothstep(0.,.45,t));
  col=mix(col,cTop,smoothstep(.35,1.,t));
  col*=.88+.26*w2;
  float gd=length((p-uGlowPos)*vec2(.55,1.));
  col+=cGlow*uGlowAmt*exp(-gd*gd*2.2)*(.85+.15*sin(uTime*.3));
  float up=smoothstep(0.,.3,h);
  // milky band
  float mb=exp(-pow((p.y-p.x*.42-.3)*2.3,2.));
  col+=uMilky*mb*vec3(.11,.11,.17)*(.4+fbm(p*3.+5.))*up;
  // stars on a jittered grid, two sizes
  for(int k=0;k<2;k++){
    float sc=k==0?16.:34.;
    vec2 sp=p*sc+float(k)*13.7; vec2 id=floor(sp); vec2 f=fract(sp)-.5;
    float rnd=hash(id); vec2 o=vec2(hash(id+3.1),hash(id+7.7))-.5;
    float d=length(f-o*.7);
    float tw=.55+.45*sin(uTime*(.8+rnd*3.)+rnd*40.);
    float on=step(rnd,uStars*(k==0?.35:.6));
    col+=on*up*tw*smoothstep(.05+.05*hash(id+1.3),0.,d)*vec3(1.,.93,.8)*(k==0?.9:.5);
  }
  // aurora curtains
  if(uAurora>0.){
    float ax=p.x*1.4+fbm(vec2(p.x*.8,uTime*.05))*1.6;
    float cur=pow(noise(vec2(ax*2.,uTime*.08)),2.)*smoothstep(.0,.5,h)*smoothstep(1.1,.3,h);
    float fine=.6+.4*noise(vec2(ax*14.,p.y*1.5-uTime*.2));
    col+=uAurora*cur*fine*mix(vec3(.2,.55,.42),vec3(.45,.3,.55),noise(vec2(ax,uTime*.03)))*.55;
  }
  // slow dark clouds
  float cl=smoothstep(.5,.74,fbm(p*vec2(.9,2.6)+vec2(uTime*.014,0.)+9.));
  col=mix(col,col*.5+cTop*.22,cl*uCloud*smoothstep(-.05,.3,h));
  // moon, with a hand-cut edge that boils
  float md=length(p-uMoonPos);
  float disc=smoothstep(uMoonR+.008,uMoonR-.008,md+(noise(p*26.+boil)-.5)*.012);
  vec3 moonc=vec3(.92,.88,.74)*(.82+.2*fbm(p*8.+2.));
  col=mix(col,moonc,disc*uMoon*up);
  col+=uMoon*vec3(.5,.56,.5)*.32*exp(-md*2.4);
  // shafts of light between trunks
  float rays=pow(noise(vec2(p.x*2.2+p.y*.55+uTime*.02,1.)),2.)*smoothstep(-.9,.6,p.y);
  col+=uRays*rays*vec3(.10,.19,.17);
  // mist on the horizon
  float mist=exp(-abs(h)*5.)*(.45+.55*fbm(p*vec2(1.,4.)+vec2(uTime*.025,0.)));
  col=mix(col,cHor*1.15+.05,mist*uMist);
  if(h<0.){
    float dp=-h/(1.+uHor);
    vec3 land=mix(cHor*.45,cLow,smoothstep(0.,.45,dp))*(.85+.3*w2);
    vec3 wat=mix(cHor*.7,cLow,smoothstep(0.,.8,dp));
    float rip=noise(vec2(p.x*3./(dp+.15),dp*60.-uTime*.6));
    wat*=.82+.36*rip;
    float lx=mix(uGlowPos.x,uMoonPos.x,uMoon);
    float gx=abs(p.x-lx+(rip-.5)*.1)/(.07+dp*.5);
    float glit=smoothstep(1.,0.,gx)*smoothstep(.5,.78,noise(vec2(p.x*38.,dp*90.-uTime*.9)));
    wat+=glit*mix(cGlow,vec3(.92,.88,.74),uMoon)*.6*(1.-dp*.6);
    col=mix(land,wat,uWater);
  }
  col*=.93+.14*noise(gl_FragCoord.xy*.7+boil*3.);
  gl_FragColor=vec4(underpaint(col),1.);
}
`;

export const FLAT_VS = /* glsl */ `
uniform float uTime,uSway,uSpeed,uPhase,uFlip;
varying vec2 vUv;
void main(){
  vUv=uv;
  float h=mix(uv.y,1.-uv.y,uFlip);
  vec4 wp=modelMatrix*vec4(position,1.);
  float g=sin(uTime*uSpeed+wp.x*.35+uPhase)+.5*sin(uTime*uSpeed*2.3+wp.x*.9+uPhase*2.);
  wp.x+=g*uSway*h*h;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`;

export const FLAT_FS = /* glsl */ `
precision highp float;
uniform sampler2D map; uniform vec3 uTint; uniform float uOpacity,uPaint;
varying vec2 vUv;
${UNDER}
void main(){
  vec4 t=texture2D(map,vUv);
  vec3 c=t.rgb*uTint;
  gl_FragColor=vec4(mix(c,underpaint(c),uPaint),t.a*uOpacity);
}
`;

export const ORB_VS = /* glsl */ `
attribute vec4 iA; // xyz, scale
attribute vec4 iB; // colour index, seed, rotation, wetness
attribute vec4 iC; // stretch dir xy, stretch amount, alpha
attribute float iD; // seconds since the orb began to unravel, 0 = whole
varying vec2 vP; varying vec4 vB; varying float vAlpha,vUn;
void main(){
  vec2 q=position.xy;
  // an unravelling orb needs room underneath for its yarn to fall into
  if(iD>0.){ q.x*=1.6; if(q.y<0.) q.y-=7.; }
  vP=q*1.45; vB=iB; vAlpha=iC.w; vUn=iD;
  vec2 d=iC.xy; float s=iC.z;
  vec2 along=d*dot(q,d), perp=q-along;
  vec2 qq=along*(1.+s)+perp*(1.-s*.35);
  vec4 mv=viewMatrix*vec4(iA.xyz,1.);
  mv.xy+=qq*iA.w*.5*1.45;
  gl_Position=projectionMatrix*mv;
}
`;

export const ORB_FS = /* glsl */ `
precision highp float;
varying vec2 vP; varying vec4 vB; varying float vAlpha,vUn;
uniform vec3 uPal[6];
uniform float uTime,uGloss,uGlow,uFuzz,uRibs,uCrater,uClear,uStem,uGrey;
${NOISE}
// Every orb is knitted: NR rows of stitches from pole to pole. It comes apart
// the way knitting does, one row at a time from the top, each row pulled out
// in the opposite direction to the one before. TU is how long that takes and
// TF how long a freed piece of yarn lasts while it falls.
const float NR=10., NC=10., RB=.94, TU=.7, TF=.85, PI=3.14159265;
float rowY(float j){ return -RB*cos((j+.5)/NR*PI); }
// when the stitch at x in row j is pulled loose, in seconds
float relT(float j,float x){
  float y=rowY(j), m=NR-1.-j;
  float f=clamp(x/sqrt(max(1e-3,RB*RB-y*y))*.5+.5,0.,1.);
  if(mod(m,2.)>.5) f=1.-f;
  return (m+f)*TU/NR;
}
// The freed yarn hangs in long threads. frontY is the height of the row being
// pulled out at time s, fallD how far a bit of yarn has dropped at a given age.
float frontY(float s){ return RB*cos(PI*clamp(s/TU,0.,1.)); }
float fallD(float tt){ return 5.5*tt+7.*tt*tt; }
// where a thread is, sideways, for the bit of it that came loose tau seconds ago
float threadX(float tau,float y,float T,float at,float ph){
  float yf=frontY(T-tau), loose=min(tau*5.,1.);
  float x=at*sqrt(max(0.,RB*RB-yf*yf))+at*tau*.9;
  x+=loose*(.06+.42*tau)*sin(tau*9.+ph-T*3.5);
  return x+loose*.04*sin(y*26.+ph*3.)*exp(-tau*1.2);
}
float seg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
float motif(vec2 q,int k){
  if(k==0){ return max(length(q)-.34, -(length(q-vec2(.16,.08))-.29)); }
  if(k==1){ float an=atan(q.y,q.x); return length(q)-(.09+.3*pow(abs(cos(an*4.)),10.)); }
  if(k==2){ vec2 u=rot2(.6)*q; float d=max(length(u-vec2(.22,0.))-.42,length(u+vec2(.22,0.))-.42); return max(d,-(abs(u.x)-.014)); }
  if(k==3){ float d=1.; for(int i=-1;i<=1;i++){ d=min(d,abs(q.y-float(i)*.2-sin(q.x*11.+float(i))*.055)-.036); } return max(d,abs(q.x)-.4); }
  if(k==4){
    vec2 a=vec2(-.32,.14), b=vec2(-.06,-.1), c=vec2(.1,.2), e=vec2(.33,-.06);
    float d=min(min(length(q-a),length(q-b)),length(q-c))-.065; d=min(d,length(q-e)-.09);
    return min(d,min(min(seg(q,a,b),seg(q,b,c)),seg(q,c,e))-.014);
  }
  return min(abs(length(q)-.27)-.04, length(q)-.075);
}
void main(){
  vec2 p=vP; float seed=vB.y, wet=vB.w;
  int ci=int(vB.x+.5);
  float boil=floor(uTime*7.);
  float ang=atan(p.y,p.x), r=length(p);
  // the hand-drawn edge redraws itself a few times a second
  float wob=(noise(vec2(ang*2.+seed*9.,boil*.7+seed))-.5)*.04;
  wob+=wet*(noise(vec2(ang*1.6+seed*3.,uTime*5.+seed))-.5)*.34;
  float fz=uFuzz*(1.-wet);
  float fuzz=fz*(noise(vec2(ang*13.+seed*5.,uTime*.9))-.3)*.2;
  // loose wool fibres round the edge
  float wool=(noise(vec2(ang*38.+seed*5.,r*4.+seed))-.45)*.05*(1.-wet);
  float R=.94+wob+fuzz+wool-wet*.06;
  float aa=fwidth(r)*1.3+fz*.05+.012*(1.-wet);
  float body=smoothstep(R+aa,R-aa,r);
  vec2 q=rot2(vB.z)*p;
  vec3 base=uPal[ci];
  // knit: stitches laid out by latitude and longitude, so they crowd together
  // towards the rim like on a real ball
  float ky=clamp(q.y/RB,-1.,1.);
  float kx=clamp(q.x/(RB*sqrt(max(1e-4,1.-ky*ky))),-1.,1.);
  float krow=(asin(ky)/PI+.5)*NR, kcol=asin(kx)/PI*NC;
  float body0=body, T=vUn;
  if(T>0.){
    float j=clamp(floor(krow),0.,NR-1.);
    body*=smoothstep(0.,.012,relT(j,q.x)-T);
  }
  float flow=uTime*(.06+wet*1.3);
  float pg=fbm(q*1.8+seed*13.+vec2(flow,-flow*.7));
  float gran=noise(q*36.+seed*7.);
  float z=sqrt(max(0.,1.-r*r/(R*R)));
  vec3 n=vec3(p/R,z);
  float dif=dot(n,normalize(vec3(-.5,.6,.65)));
  float band=dif+(pg-.5)*.55;
  float sh=smoothstep(.02,.2,band)*.5+smoothstep(.45,.62,band)*.5;
  vec3 c=base*mix(.6,1.1,sh);
  c=mix(c,c*vec3(.88,.93,1.12),(1.-sh)*.35);
  c*=(.9+.2*pg)*(.95+.1*gran);
  c*=1.-.3*smoothstep(R-.24,R,r);
  // stockinette: each stitch is a V of two yarn legs, with a twist in the ply
  float kfx=fract(kcol)-.5;
  float kv=fract(krow-abs(kfx)*1.15);
  float kh=1.-abs(kv*2.-1.);
  float leg=smoothstep(.0,.55,kh);
  float ply=.5+.5*sin(kv*7.+abs(kfx)*42.+seed);
  float kgap=smoothstep(.06,0.,abs(kfx))*.3+smoothstep(.34,.5,abs(kfx));
  float knit=mix(.62,1.12,leg)*(1.-kgap*.42)*(.93+.12*ply);
  c*=mix(1.,knit,1.-wet*.85);
  // moon style: craters and a slow terminator
  float cr=smoothstep(.52,.68,fbm(q*3.2+seed*31.));
  c=mix(c,c*.72,cr*uCrater);
  float ph=dot(n.xy,vec2(cos(uTime*.12+seed*6.),sin(uTime*.12+seed*6.)));
  c*=1.-uCrater*.4*smoothstep(-.1,.7,ph);
  // lantern style: paper ribs and a flame inside
  float lon=asin(clamp(q.x/max(.05,sqrt(max(0.,1.-q.y*q.y))),-1.,1.));
  float rib=1.-smoothstep(0.,.09,abs(fract(lon*1.45+.5)-.5));
  c=mix(c,c*.66,rib*uRibs*.7);
  float fl=.82+.18*sin(uTime*(3.+seed*4.)+seed*50.)*noise(vec2(uTime*2.,seed*9.));
  c+=uGlow*(base*(1.-r*r)*.8+vec3(.4,.27,.1)*exp(-r*r*5.))*fl;
  // drop style: clear middle, bright rim, rings travelling inward
  float alphaBody=mix(1.,.34+.66*smoothstep(.3,1.,r),uClear);
  c=mix(c,c*1.2+.07,uClear*smoothstep(.5,1.,r));
  c+=uClear*.09*sin(r*17.+uTime*2.+seed*6.);
  // spore style: glowing specks that breathe
  float spk=smoothstep(.72,.8,noise(q*7.+seed*3.))*(.5+.5*sin(uTime*1.7+seed*20.+q.x*5.));
  c+=uFuzz*spk*(base*.6+.25);
  // dry-brush highlight
  float hl=smoothstep(.55,0.,abs(ang-2.3))*smoothstep(.15,0.,abs(r-.66))
          *smoothstep(.3,.6,noise(vec2(ang*26.+seed,r*5.+boil*.3)));
  c=mix(c,vec3(.98,.95,.88),hl*(.22+uGloss*.3)*(1.-wet*.6)*(.4+.6*leg));
  c+=uGloss*smoothstep(.2,0.,length(p-vec2(-.38,.42)))*.3;
  // motif
  float m=motif(q*1.02,ci);
  vec3 mc=ci==5?base*.34:base*.42;
  c=mix(c,mc,smoothstep(.02,-.012,m+(noise(q*20.+boil)-.5)*.02)*(1.-wet)*.62);
  // ink outline, broken
  float inkN=noise(vec2(ang*3.+seed*17.,boil+seed));
  float ink=smoothstep(.055,0.,abs(r-R+.025))*smoothstep(.22,.4,inkN)*(1.-wet)*(1.-fz*.8)*(1.-uClear*.4);
  c=mix(c,vec3(.13,.09,.08),ink*.82);
  // fruit style: a stalk and one leaf above the orb
  float st=0.;
  if(uStem>0.){
    vec2 s0=vec2(.02,.86), s1=vec2(.1+.04*sin(uTime*1.3+seed*9.),1.24);
    st=smoothstep(.035,.015,seg(p,s0,s1));
    vec2 u=rot2(-.9)*(p-vec2(.16,1.14)); 
    float lf=max(length(u-vec2(.0,.1))-.2,length(u+vec2(.0,.1))-.2);
    float la=smoothstep(.02,0.,lf);
    st=max(st,la)*uStem*(1.-wet)*(1.-smoothstep(0.,.12,T));
    c=mix(c,mix(vec3(.16,.11,.09),vec3(.3,.36,.2),la),st*(1.-body));
  }
  float a=max(body*alphaBody,st);
  float halo=(uGlow*fl+fz*.5)*exp(-max(0.,r-R)*7.)*.42*(1.-body0)*(1.-smoothstep(0.,TU,T));
  vec3 outc=mix(base*1.3,c,max(body,st));
  a=max(a,halo);
  // the yarn that has come loose: three long threads, each paid out from the
  // edge of the shrinking ball for as long as it lasts, then let go
  if(T>0.){
    float lo=max(0.,T-TU);
    for(int k=0;k<3;k++){
      float fk=float(k), ph=seed*6.+fk*2.1;
      float at=(fk-1.)*.62+.14*sin(seed*7.+fk*2.);
      float sp=.82+.36*fract(seed*1.7+fk*.37);
      float ytop=frontY(T-lo)-sp*fallD(lo), ybot=RB-sp*fallD(T);
      if(p.y>ytop+.08||p.y<ybot) continue;
      // which bit of the thread is at this height: older yarn hangs lower
      float tl=lo, tr=T;
      for(int it=0;it<10;it++){ float tm=.5*(tl+tr); if(frontY(T-tm)-sp*fallD(tm)>p.y) tl=tm; else tr=tm; }
      float tau=.5*(tl+tr), vy=sp*(5.5+14.*tau);
      float xc=threadX(tau,p.y,T,at,ph);
      float sl=(threadX(tau+.008,p.y-.008*vy,T,at,ph)-xc)/(.008*vy);
      float dx=p.x-xc, d=abs(dx)/sqrt(1.+sl*sl);
      float th=.07*(1.-.3*smoothstep(0.,TF,tau));
      float cov=smoothstep(th+.02,th-.012,d)*smoothstep(ybot,ybot+.12,p.y)
               *smoothstep(ytop+.08,ytop,p.y)*(1.-smoothstep(TF*.72,TF,tau));
      float tw=.5+.5*sin(p.y*70.+dx*50.+fk);
      vec3 yc=base*mix(1.18,.55,smoothstep(-th,th,dx))*(.9+.16*tw);
      outc=mix(outc,yc,cov); a=max(a,cov);
    }
  }
  outc=mix(outc,vec3(dot(outc,vec3(.3,.59,.11)))*.8,uGrey);
  gl_FragColor=vec4(outc,a*vAlpha);
}
`;
