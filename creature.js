// Creature loading, scaly skin shader and procedural animation (no canned clips: legs are solved with IK every frame)
import * as T from './vendor/three.module.min.js';
import MODELS from './models.js';
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
export const TAU=Math.PI*2,wrapA=a=>{a=(a+Math.PI)%TAU;return(a<0?a+TAU:a)-Math.PI};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

/* tileable scale texture: RG = slope, B = height */
function scaleTexture(){
  const N=256,cells=22,h=new Float32Array(N*N),pts=[];let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++)pts.push([(i+(j%2)*.5+(R()-.5)*.55)/cells,(j+.5+(R()-.5)*.55)/cells,R()]);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N,cj=Math.floor(v*cells),ci=Math.floor(u*cells);let a=9,b=9,id=0;
    for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const q=pts[((cj+dj+cells)%cells)*cells+(ci+di+cells)%cells];let dx=Math.abs(q[0]-u),dy=Math.abs(q[1]-v);dx=Math.min(dx,1-dx);dy=Math.min(dy,1-dy);const d=Math.hypot(dx,dy)*cells;if(d<a){b=a;a=d;id=q[2]}else if(d<b)b=d}
    h[y*N+x]=smooth(0,.42,b-a)*(.72+.28*id)}
  const D=new Uint8Array(N*N*4);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const g=(a,b)=>h[((b+N)%N)*N+(a+N)%N],i=(y*N+x)*4;D[i]=127+clamp((g(x+1,y)-g(x-1,y))*.9,-1,1)*127;D[i+1]=127+clamp((g(x,y+1)-g(x,y-1))*.9,-1,1)*127;D[i+2]=h[y*N+x]*255;D[i+3]=255}
  const t=new T.DataTexture(D,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t}
// shared by every hide: rim light strength, and the camera fade used for bodies that block the view
export const share={rim:{value:1},cut:{value:new T.Vector3(0,1,1)}};
let scaleTex;
function skin(o){
  scaleTex??=scaleTexture();
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
  m.userData.u={tS:{value:scaleTex},uF:{value:o.freq},uB:{value:o.bump},uHit:{value:0},uBlood:{value:0},uMuz:{value:new T.Vector4(...o.muz)},uScent:{value:new T.Vector4(0,0,0,0)},uRim:share.rim,uCut:share.cut,uFade:{value:1},uWet:{value:0},uWound:{value:0},uPalK:{value:0},uP0:{value:new T.Color()},uP1:{value:new T.Color()},uP2:{value:new T.Color()}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,m.userData.u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aMat;varying float vMat;varying vec3 vR,vRN;varying mat3 vTN;')
     .replace('#include <skinnormal_vertex>',`#include <skinnormal_vertex>
      vMat=aMat;vR=position;vRN=normal;
      #ifdef USE_SKINNING
      vTN=mat3(modelViewMatrix)*mat3(skinMatrix);
      #else
      vTN=mat3(modelViewMatrix);
      #endif`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tS;uniform float uF,uB,uHit,uBlood,uWet,uWound,uPalK,uRim,uFade;uniform vec3 uCut,uP0,uP1,uP2;uniform vec4 uMuz,uScent;varying float vMat;varying vec3 vR,vRN;varying mat3 vTN;float gH;vec3 gG;')
     .replace('#include <color_fragment>',`#include <color_fragment>
      if(uFade>0.){vec2 cq=(gl_FragCoord.xy/uCut.yz-.5)*vec2(uCut.y/uCut.z,1.);float cz=length(vViewPosition);if(cz<uCut.x-.9){float ck=smoothstep(.16,.42,length(cq))*smoothstep(.5,1.6,cz);if(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>=ck)discard;}}
      {vec3 w=pow(abs(normalize(vRN)),vec3(4.));w/=w.x+w.y+w.z;vec3 p=vR*uF;
      vec3 a=texture2D(tS,p.zy).xyz,b=texture2D(tS,p.xz).xyz,c=texture2D(tS,p.xy).xyz;vec3 a2=texture2D(tS,p.zy*.23).xyz;
      gH=a.z*w.x+b.z*w.y+c.z*w.z;a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;
      gG=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z;
      float sk=1.-smoothstep(.4,.6,vMat);gG*=sk;gH=mix(1.,gH,sk);
      if(uPalK>0.){float lm=pow(dot(diffuseColor.rgb,vec3(.35,.5,.15)),.45);vec3 pc=mix(mix(uP0,uP1,smoothstep(.12,.42,lm)),uP2,smoothstep(.45,.78,lm))*(.55+lm);float wr=smoothstep(.0,.05,diffuseColor.r-diffuseColor.g*1.9);diffuseColor.rgb=mix(diffuseColor.rgb,pc,uPalK*sk*(1.-wr*.8));}
      diffuseColor.rgb*=mix(1.-uB*.62,1.18,gH)*mix(.8,1.14,a2.z);
      {float wf=uF*.48;float bl=sin(vR.z*5.1*wf+1.)*sin(vR.y*6.3*wf+vR.x*4.*wf);float sl=smoothstep(.86,.98,sin(dot(vR,vec3(4.,23.,10.))*wf+a2.z*1.1));vWd=sl*smoothstep(.0,.2,uWound*1.25-.15-bl*.5-.45)*sk;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.008,.005),vWd*.9);}
      float mz=1.-smoothstep(uMuz.w*.45,uMuz.w,distance(vR,uMuz.xyz)+(a2.z-.5)*uMuz.w*.6);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.004,.003),mz*uBlood*.7);vWetK=mz*uBlood;}`)
     .replace('varying float vMat;','varying float vMat;float vWetK=0.,vWd=0.;')
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.9,.22,vMat)-.16*gH*uB;roughnessFactor=mix(roughnessFactor,.25,max(max(vWetK,vWd)*.8,uWet*.75));')
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal-vTN*gG*uB*.55);')
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.9,.08,.03)*uHit;
      {float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),1.6);totalEmissiveRadiance+=diffuseColor.rgb*pow(fr,2.2)*vec3(.5,.62,.6)*.55*uRim;totalEmissiveRadiance+=uScent.rgb*uScent.w*(.25+fr*1.8);}`)};
  return m}

const geoCache={};
function geo(name){if(geoCache[name])return geoCache[name];const M=MODELS[name],g=new T.BufferGeometry(),p=new Int16Array(bytes(M.p).buffer),P=new Float32Array(p.length);for(let i=0;i<p.length;i++)P[i]=p[i]/32767*M.scale;
  g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(bytes(M.n).buffer),3,true));
  const c=bytes(M.c),C=new Float32Array(c.length);for(let i=0;i<c.length;i++)C[i]=Math.pow(c[i]/255,2.2);g.setAttribute('color',new T.BufferAttribute(C,3));
  g.setAttribute('aMat',new T.BufferAttribute(bytes(M.m),1,true));g.setAttribute('skinIndex',new T.BufferAttribute(bytes(M.i),4));
  const w=bytes(M.w),W=new Float32Array(w.length);for(let i=0;i<w.length;i+=4){const s=w[i]+w[i+1]+w[i+2]+w[i+3];for(let j=0;j<4;j++)W[i+j]=w[i+j]/s}g.setAttribute('skinWeight',new T.BufferAttribute(W,4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(M.f).buffer),1));g.computeBoundingSphere();g.boundingSphere.radius*=1.3;return geoCache[name]=g}

const ang=(y,z)=>{const a=Math.atan2(z,y);return a<0?a+TAU:a};
export class Creature{
  constructor(name){
    const M=MODELS[name];this.name=name;this.kind=name=='trike'?'quad':name=='croc'?'croc':name=='ptera'?'ptera':(name=='merc'||name=='poacher')?'human':'theropod';
    const by={};this.rest={};const list=M.bones.map(([n,p,x,y,z])=>{const b=new T.Bone();b.name=n;by[n]=b;this.rest[n]=[x,y,z];const q=p<0?[0,0,0]:M.bones[p].slice(2);b.position.set(x-q[0],y-q[1],z-q[2]);b.userData.o=b.position.clone();if(p>=0)by[M.bones[p][0]].add(b);return b});
    this.b=by;const rk=this.rest,head=rk.head;const big={rex:2.9,trike:2.2,dilo:1.35,galli:1.25,croc:1.6,ptera:.8}[name]||1;
    this.mat=skin(this.kind=='human'?{freq:9,bump:.35,muz:[0,1.3,.2,.4]}:{freq:{rex:.62,trike:.75,dilo:1.5,galli:1.7,croc:1.1,ptera:3.2}[name]||2.1,bump:.95,muz:[0,head[1]-.06*big,head[2]+.45*big,.42*big]});
    this.mesh=new T.SkinnedMesh(geo(name),this.mat);this.mesh.add(list[0]);this.root=new T.Group();this.root.add(this.mesh);this.root.updateMatrixWorld(true);this.mesh.bind(new T.Skeleton(list));this.mesh.castShadow=this.mesh.receiveShadow=true;
    this.lo=new T.SkinnedMesh(geo(name+'_lo'),this.mat);this.lo.bind(this.mesh.skeleton,this.mesh.bindMatrix);this.lo.castShadow=this.lo.receiveShadow=true;this.lo.visible=false;this.root.add(this.lo);this.holder=this.mesh;
    this.side=1;this.tailWhip=0;this.phase=Math.random();this.t=Math.random()*50;this.s={speed:0,turn:0,crouch:0,jaw:0,lookY:0,lookP:0,air:0,eat:0,aim:0};this.act=null;this.dead=0;this.tail=0;this.crouch=0;this.eat=0;this.step=0;this.lag=0;this.breath=0;
    this.u=this.mat.userData.u;
    this.hipY=this.kind=='human'?.92:this.kind=='croc'?.6:this.kind=='ptera'?.3:this.kind=='quad'?1.5:rk.femurL[1];
  }
  lod(far){this.lo.visible=far;this.mesh.material=this.mat;this.mesh.layers.set(far?1:0);if(far){this.lo.position.copy(this.mesh.position);this.lo.rotation.copy(this.mesh.rotation)}}
  play(type,dur){this.act={type,t:0,dur}}
  r(n,x=0,y=0,z=0){const b=this.b[n];if(b)b.rotation.set(x,y,z)}
  // sagittal two-bone solve; returns absolute angles relative to rest
  leg(hip,knee,ank,hy,hz,ay,az,fwd){const R=this.rest,h=R[hip],k=R[knee],a=R[ank];const L1=Math.hypot(k[1]-h[1],k[2]-h[2]),L2=Math.hypot(a[1]-k[1],a[2]-k[2]);let dy=ay-hy,dz=az-hz,d=clamp(Math.hypot(dy,dz),Math.abs(L1-L2)*1.05,(L1+L2)*.995);const A=ang(dy,dz),al=Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)),f=Math.max(A-al*fwd,1.98),ky=hy+Math.cos(f)*L1,kz=hz+Math.sin(f)*L1,ey=hy+Math.cos(A)*d,ez=hz+Math.sin(A)*d,t=ang(ey-ky,ez-kz);return[f-ang(k[1]-h[1],k[2]-h[2]),t-ang(a[1]-k[1],a[2]-k[2])]}
  update(dt){
    const s=this.s;this.t+=dt;if(this.act){this.act.t+=dt/this.act.dur;if(this.act.t>=1)this.act=null}
    this.crouch=damp(this.crouch,s.crouch,7,dt);this.eat=damp(this.eat,s.eat,6,dt);this.lag=damp(this.lag,s.turn,3.5,dt);this.air=damp(this.air||0,s.air,12,dt);
    this.u.uHit.value=damp(this.u.uHit.value,0,9,dt);
    if(this.dead){this.dead=Math.min(1,this.dead+dt*1.5)}
    this[this.kind](dt,s)}
  die(){if(!this.dead){this.dead=.001;this.side=Math.random()<.5?1:-1;this.act=null}}
  theropod(dt,s){
    const R=this.rest,l=this.hipY,sp=s.speed,run=smooth(l*1.6,l*5.5,sp),t=this.t,D=this.dead?1-Math.pow(1-this.dead,2.5):0;
    const turnStep=Math.abs(s.turn)*.6*(1-smooth(.2,1,sp)),amp=D?0:Math.max(smooth(.05,l*1.0,sp),turnStep*.35);
    const S=l*lerp(1.25,3.5,run),duty=lerp(.64,.37,run);const old=this.phase;if(!D)this.phase=(this.phase+dt*Math.max(sp/S,turnStep*.9))%1;
    this.step=0;if(amp>.2&&(Math.floor(old*2)!=Math.floor(this.phase*2)))this.step=1;
    const ph=this.phase,w2=Math.cos(ph*2*TAU+.6),w1=Math.sin(ph*TAU);
    // overlays
    let nP=0,hP=0,jaw=s.jaw,nY=0,bP=0,lunge=0,hd=0,arms=0;const A=this.act;
    if(A){const q=A.t;if(A.type=='bite'){const wu=smooth(0,.28,q)*(1-smooth(.28,.42,q)),st=smooth(.28,.42,q)*(1-smooth(.55,1,q));nP=-.35*wu+.42*st;hP=.1*wu-.5*st;jaw=Math.max(jaw,q<.42?smooth(0,.25,q)*1.15:1.15*(1-smooth(.42,.5,q)));lunge=st*.16;nY=Math.sin(q*20)*.12*st*(A.side||1);bP=st*.08}
      if(A.type=='claw'){const wu=smooth(0,.3,q)*(1-smooth(.3,.45,q)),st=smooth(.3,.45,q)*(1-smooth(.6,1,q));bP=-.28*wu+.12*st;arms=st*1.2-wu*.5;nY=(A.side||1)*(.5*wu-.6*st);nP=.2*st;jaw=Math.max(jaw,.7*(wu+st))}
      if(A.type=='roar'){const e=smooth(0,.18,q)*(1-smooth(.8,1,q));nP=lerp(0,-.05,e);hP=-.22*e;jaw=Math.max(jaw,e*(1.05+Math.sin(t*40)*.05));nY=Math.sin(q*9)*.22*e;bP=-.1*e+Math.sin(t*47)*.006*e;arms=.4*e}
      if(A.type=='hit'){const e=Math.sin(q*Math.PI);nY=.5*e*(A.side||1);nP=-.2*e;jaw=Math.max(jaw,.8*e);hd=-.05*l*e}
      if(A.type=='toss'){const dip=smooth(0,.3,q)*(1-smooth(.3,.5,q)),up=smooth(.32,.52,q)*(1-smooth(.66,1,q));nP=.5*dip-.55*up;hP=.25*dip-.75*up;bP=.12*dip-.3*up;arms=.5*up;jaw=Math.max(jaw,q<.44?.45:1.1*(1-smooth(.7,1,q)))}
      if(A.type=='tail'){this.tailWhip=Math.sin(smooth(0,1,q)*TAU)*1.1}}
    else this.tailWhip=0;
    const cr=this.crouch,ea=this.eat,air=this.air,br=Math.sin(t*1.9);
    const drop=(.03+.05*run+.19*cr+.2*ea)*l-hd+D*l*.72,bob=w2*.022*l*amp*(1+run*.6);
    const pv=this.b.pelvis,py=R.pelvis[1]-drop+bob+br*.004*l,pz=R.pelvis[2]+ (lunge)*l;const pP=(.03+.05*run+.05*cr+.26*ea-.25*air+bP)*(1-D);
    pv.position.set(Math.sin(ph*TAU+1.2)*.018*l*amp,py,pz);pv.rotation.set(pP,w1*.06*amp-this.lag*.1,Math.sin(ph*TAU+.3)*.035*amp-this.lag*.12*run);
    if(D){this.mesh.rotation.z=this.side*1.42*D;this.mesh.position.y=D*l*.13*(this.name=='rex'?1.7:1.5)+0;this.mesh.position.x=this.side*D*l*.5}
    this.r('spine',.02*br+.07*ea-.02*cr,-w1*.05*amp+this.lag*.12);this.r('chest',.05*ea,-w1*.05*amp+this.lag*.14+nY*.2);
    const ly=clamp(s.lookY,-1.4,1.4),lp=s.lookP;const lk=D?0:1,ts=Math.sin(t*9)*ea;
    this.r('neck1',(nP*.6+.28*cr+.2*run+.62*ea-pP*.4)*lk+.25*D,(ly*.2+nY*.3+this.lag*.12)*lk+.1*D);
    this.r('neck2',(nP*.7+.16*cr+.12*run+.5*ea-w2*.012*amp)*lk+.3*D,(ly*.27+nY*.3+ts*.1)*lk);
    this.r('neck3',(nP*.4-.06*cr-.06*run+.22*ea)*lk+.15*D,(ly*.27+nY*.2+ts*.1)*lk);
    this.r('head',(hP-.32*cr-.24*run-.02*ea-pP*.5+lp-nP*.9+w2*.02*amp)*lk-.25*D,(ly*.26+nY*.2)*lk,(ts*.25+nY*.15)*lk);
    this.r('jaw',-.19+Math.max(jaw*.72+ea*(.35+.35*Math.sin(t*11)),.03+.025*br,D*.4));
    this.tail=damp(this.tail,this.lag,2.5,dt);const tw=this.tailWhip||0;
    for(let i=1;i<=5;i++)this.r('tail'+i,(-pP*(i==1?.8:.05)+Math.sin(t*1.3-i*.7)*.018+Math.cos(ph*2*TAU-i*.8)*.02*amp-.02*cr)*(1-D)+(.05-i*.012)*D,(-this.tail*.17+Math.sin(ph*TAU-i*.75)*.075*amp+Math.sin(t*.9-i*.8)*.045*(1-amp*.6)+tw*.22)*(1-D)+.12*D*this.side);
    // legs
    [['L',0],['R',.5]].forEach(([Q,off],i)=>{const p=(ph+off)%1,ank=R['meta'+Q],ball=R['toes'+Q];let z,y=0,mp,toe=0;const sw=S*duty*amp;
      if(p<duty){const u=p/duty;z=lerp(.5,-.5,u)*sw;mp=(u*u*.62-.08*(1-u)*run)*amp}else{const v=(p-duty)/(1-duty),e=v*v*(3-2*v);z=lerp(-.5,.5,e)*sw;y=Math.sin(Math.PI*Math.pow(v,.85))*l*(.14+.17*run)*amp;mp=lerp(.62,-.08*run,e)*amp+Math.sin(v*Math.PI)*.75*amp;toe=Math.sin(v*Math.PI)*.95*amp-smooth(.6,1,v)*.2*amp}
      z+=-.03*l*run+(i?-.1:.07)*l*(1-amp)*(1-.4*cr);
      if(air>.01){z=lerp(z,(.42+i*.1)*l,air);y=lerp(y,l*(.42+i*.06),air);mp=lerp(mp,-1.1,air);toe=lerp(toe,-.75,air)}
      if(D){z=lerp(z,(i?.25:-.1)*l,D);y=lerp(y,0,D);mp=lerp(mp,.35,D);toe=lerp(toe,.6,D)}
      const vy=ank[1]-ball[1],vz=ank[2]-ball[2],c=Math.cos(mp),n=Math.sin(mp),ay=ball[1]+y+vy*c-vz*n-(D?drop*.9:0),az=ball[2]+z+vy*n+vz*c;
      const o=R['femur'+Q],oy=o[1]-R.pelvis[1],oz=o[2]-R.pelvis[2],hy=py+oy*Math.cos(pP)-oz*Math.sin(pP),hz=pz+oy*Math.sin(pP)+oz*Math.cos(pP);
      const[f,tb]=this.leg('femur'+Q,'tibia'+Q,'meta'+Q,hy,hz,ay,az,1);this.r('femur'+Q,f-pP,0,-pv.rotation.z);this.r('tibia'+Q,tb-f);this.r('meta'+Q,mp-tb);this.r('toes'+Q,toe-mp);
      const sg=i?-1:1,as=Math.sin(ph*TAU+(i?0:Math.PI))*.12*amp;this.r('arm'+Q,.15*run+as-arms*.7-air*.8+.12*ea,0,sg*(arms*.25+air*.3));this.r('fore'+Q,-.12+as*.5-arms*.5-air*.3+Math.sin(t*1.7+i)*.03);this.r('hand'+Q,.1-arms*.4-air*.6)});
  }
  quad(dt,s){const R=this.rest,l=1.5,sp=s.speed,run=smooth(2,8,sp),D=this.dead?1-Math.pow(1-this.dead,2.5):0,amp=D?0:Math.max(smooth(.05,1.2,sp),Math.abs(s.turn)*.3),S=lerp(1.9,4,run),duty=lerp(.68,.45,run),old=this.phase;if(!D)this.phase=(this.phase+dt*Math.max(sp/S,Math.abs(s.turn)*.3))%1;this.step=amp>.2&&Math.floor(old*4)!=Math.floor(this.phase*4)?1:0;const ph=this.phase,t=this.t,br=Math.sin(t*1.5);
    let hP=0,A=this.act;if(A){const q=A.t;if(A.type=='bite'){hP=.45*smooth(0,.3,q)*(1-smooth(.3,.45,q))-.75*smooth(.3,.48,q)*(1-smooth(.6,1,q))}if(A.type=='roar')hP=-.25*Math.sin(q*Math.PI);if(A.type=='hit')hP=.2*Math.sin(q*Math.PI)}
    const pv=this.b.pelvis,py=R.pelvis[1]+Math.cos(ph*2*TAU)*.03*amp+br*.01-.04*run-D*.95,pP=Math.sin(ph*2*TAU)*.025*amp*(1+run);pv.position.set(0,py,R.pelvis[2]);pv.rotation.set(pP,Math.sin(ph*TAU)*.03*amp,Math.sin(ph*TAU+1)*.03*amp);
    if(D){this.mesh.rotation.z=this.side*1.35*D;this.mesh.position.y=.62*D;this.mesh.position.x=this.side*D*.9}
    this.r('chest',-pP,this.lag*.12);this.r('neck',hP*.5+.35*this.eat+.08*run+.1*D,s.lookY*.4+this.lag*.15);this.r('head',hP*.6+.35*this.eat+.15*run+br*.015,s.lookY*.4+this.lag*.1);this.r('jaw',-.05+Math.max(0,s.jaw*.4)+(this.eat>.3?Math.abs(Math.sin(t*5))*.2:0)+.2*D);
    for(let i=1;i<=3;i++)this.r('tail'+i,.02*br,Math.sin(t*1.1-i*.7)*.12+Math.sin(ph*TAU-i)*.08*amp-this.lag*.15);
    for(const[pre,up,lo,ft,off,fw]of[['b','bt','bs','bf',0,1],['f','ft','fs','ff',.25+.2*run,-1]])for(const[Q,o2]of[['L',0],['R',.5]]){const p=(ph+off+o2)%1,an=R[ft=='ff'&&pre=='f'?'ff'+Q:'bf'+Q],o=R[up+Q];let z,y=0,mp=0;const sw=S*duty*amp*.8;if(p<duty){const u=p/duty;z=lerp(.5,-.5,u)*sw;mp=u*u*.3*amp}else{const v=(p-duty)/(1-duty);z=lerp(-.5,.5,v*v*(3-2*v))*sw;y=Math.sin(v*Math.PI)*.28*amp;mp=Math.sin(v*Math.PI)*.8*amp}
      const base=R.pelvis,oy=o[1]-base[1],oz=o[2]-base[2],hy=py+oy-oz*Math.sin(pP)*(pre=='b'?1:.2),hz=base[2]+oz;const[f,tb]=this.leg(up+Q,lo+Q,(pre=='b'?'bf':'ff')+Q,hy,hz,an[1]+y-D*.7,an[2]+z,fw);const par=pre=='b'?pP:0;this.r(up+Q,f-par);this.r(lo+Q,tb-f);this.r((pre=='b'?'bf':'ff')+Q,mp-tb)}
  }
  croc(dt,s){const sp=s.speed,amp=this.dead?0:smooth(.05,2,sp),D=this.dead?1-Math.pow(1-this.dead,2.5):0;this.phase=(this.phase+dt*(.25+sp*.22))%1;this.step=0;const w=this.phase*TAU,t=this.t;let hP=0,jw=s.jaw*.6,A=this.act;if(A){const q=A.t;if(A.type=='bite'){hP=-.45*smooth(0,.3,q)*(1-smooth(.34,.46,q));jw=Math.max(jw,smooth(0,.28,q)*(1-smooth(.4,.48,q)))}if(A.type=='roar')jw=Math.sin(q*Math.PI);if(A.type=='hit')hP=-.2*Math.sin(q*Math.PI)}
    const pv=this.b.pelvis;pv.position.set(0,this.rest.pelvis[1]+Math.sin(t*1.4)*.012,this.rest.pelvis[2]);pv.rotation.set(-hP*.18,Math.sin(w)*.1*amp,0);this.r('chest',-hP*.1,-Math.sin(w+.5)*.16*amp+this.lag*.15);this.r('neck',hP*.5,-Math.sin(w+.9)*.08*amp+this.lag*.15+s.lookY*.2);this.r('head',hP*.7,s.lookY*.25);this.r('jaw',-.155+jw*.75+D*.3);
    for(let i=1;i<=5;i++)this.r('tail'+i,0,Math.sin(w-i*.85)*(.1+.2*amp)*(1-D)-this.lag*.1);
    ['L','R'].forEach((Q,i)=>{const g=i?-1:1;for(const[u,l,o]of[['bu','bl',0],['fu','fl',.5]]){const a=w+(i?Math.PI:0)+o*TAU,sw=Math.sin(a)*.45*amp*(s.swim?.3:1);this.r(u+Q,0,g*(-sw+(s.swim?(u=='bu'?.9:.9):0)),g*Math.max(0,Math.cos(a))*.35*amp*(s.swim?0:1));this.r(l+Q,0,0,0)}});
    if(D){this.mesh.rotation.z=this.side*2.7*D;this.mesh.position.y=.95*D}else this.mesh.rotation.z=(s.roll||0)}
  ptera(dt,s){const D=this.dead?1:0,fl=s.flap??.6;this.phase=(this.phase+dt*(.55+fl*1.5))%1;this.step=0;const w=this.phase*TAU,t=this.t;let jw=s.jaw;const A=this.act;if(A&&(A.type=='bite'||A.type=='roar'))jw=Math.sin(A.t*Math.PI);this.b.pelvis.position.set(0,Math.sin(w+1.4)*-.09*fl,this.rest.pelvis[2]);this.b.pelvis.rotation.set(0,0,0);
    this.r('chest',.04*Math.sin(w));this.r('neck1',.1+s.lookP*.5-(D?-.6:0),s.lookY*.4);this.r('head',-.06+s.lookP*.5,s.lookY*.5);this.r('jaw',-.05+jw*.5);
    for(const[Q,g]of[['L',1],['R',-1]]){const f=D?.25+.2*Math.sin(t*19+g):Math.sin(w)*.6*fl+.12,tk=s.tuck||0;this.r('w1'+Q,0,g*(tk*.55+D*.5),g*f);this.r('w2'+Q,0,g*(-tk*.5+D*.6),g*(D?.5:Math.sin(w-.7)*.38*fl-.05));this.r('w3'+Q,0,g*(tk*1.0+D*.9),g*(D?-.6:Math.sin(w-1.25)*.36*fl-.06))}}
  human(dt,s){const R=this.rest,sp=s.speed,run=smooth(1.8,4.5,sp),D=this.dead?1-Math.pow(1-this.dead,2.2):0,amp=D?0:Math.max(smooth(.05,1,sp),Math.abs(s.turn)*.25),S=lerp(1.35,2.5,run),duty=lerp(.6,.38,run),old=this.phase;if(!D)this.phase=(this.phase+dt*Math.max(sp/S,Math.abs(s.turn)*.5)*(s.back?-1:1)+1)%1;this.step=amp>.3&&Math.floor(old*2)!=Math.floor(this.phase*2)?1:0;const ph=this.phase,t=this.t,br=Math.sin(t*2);
    let rec=0,hit=0;const A=this.act;if(A){if(A.type=='shoot')rec=1-A.t;if(A.type=='hit')hit=Math.sin(A.t*Math.PI)}
    const cr=this.crouch,py=R.pelvis[1]-.03*amp-.05*run-.05-cr*.28+Math.cos(ph*2*TAU)*.025*amp,lean=.05+.2*run+cr*.12-hit*.3,pv=this.b.pelvis;pv.position.set(0,py,-cr*.05);pv.rotation.set(lean*.35,Math.sin(ph*TAU)*.13*amp,0);
    if(D){this.mesh.rotation.x=-1.5*D*(this.side>0?1:-1);this.mesh.position.y=.14*D;this.mesh.position.z=this.side*D*.6;this.mesh.rotation.z=.12*D}
    const aim=clamp(s.aim,-.7,.7),low=(1-s.ready||0);this.r('spine',(lean*.4-aim*.3)*(1-D),-Math.sin(ph*TAU)*.1*amp+.12*D);this.r('chest',(lean*.25-aim*.7+br*.01-rec*.05+.3*low)*(1-D)+.15*D,-Math.sin(ph*TAU)*.06*amp);this.r('neck',(-lean*.3+aim*.3-.12*low)*(1-D)+.2*D,s.lookY*.4);this.r('head',(-lean*.4+aim*.4-.14*low)*(1-D)-.4*D,s.lookY*.5+.6*D,.05);this.b.gun.position.z=this.b.gun.userData.o.z-rec*.035;
    for(const[Q,o2]of[['L',0],['R',.5]]){const p=(ph+o2)%1,o=R['femur'+Q],an=R['foot'+Q],g=Q=='L'?1:-1;let z,y=0,mp=0;const sw=S*duty*amp;if(p<duty){const u=p/duty;z=lerp(.5,-.5,u)*sw;mp=smooth(.55,1,u)*.6*amp}else{const v=(p-duty)/(1-duty);z=lerp(-.5,.5,v*v*(3-2*v))*sw;y=Math.sin(v*Math.PI)*(.12+.24*run)*amp;mp=lerp(.8,-.2,v)*amp}z+=g*.12*(1-amp)*(1+cr);y+=mp>0?mp*.07:0;if(D){z=g*.18*D;y=-.0;mp=.5*D}
      const[f,tb]=this.leg('femur'+Q,'tibia'+Q,'foot'+Q,py+o[1]-R.pelvis[1],o[2],an[1]+y,an[2]+z,1);this.r('femur'+Q,f-pv.rotation.x,-pv.rotation.y,g*.05);this.r('tibia'+Q,tb-f);this.r('foot'+Q,mp-tb);this.r('arm'+Q,D*.8,0,D*g*.6)}if(D)this.b.gun.rotation.set(1.45*D,0,.3*D)
  }
}
