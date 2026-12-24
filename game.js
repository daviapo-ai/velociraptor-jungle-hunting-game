// Sickle Claw: rules, AI, player, camera, effects and interface
import * as T from './vendor/three.module.min.js';
import{Creature,clamp,lerp,smooth,damp,wrapA,TAU}from'./creature.js';
import{buildWorld,Post,height,normalAt,collide,blocked,inCover,obstacles,mud,SPOT,WATER,BOUND,uni,SUN}from'./world.js';
import{initAudio,sfx,setListener,tension,setMute,isMuted}from'./audio.js';
const $=q=>document.querySelector(q),R=Math.random,rr=(a,b)=>a+(b-a)*R(),pick=a=>a[R()*a.length|0];
const store={get(k){try{return JSON.parse(localStorage.getItem('sickle.'+k))}catch{return null}},set(k,v){try{localStorage.setItem('sickle.'+k,JSON.stringify(v))}catch{}}};
const coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;if(coarse)document.body.classList.add('touch');
const TIERS={low:{shadow:1536,shadowR:24,msaa:2,ao:false,foliage:.75,grass:5000,grassR:15,dpr:1.25,creatures:.75},medium:{shadow:2048,shadowR:30,msaa:4,ao:true,foliage:1.1,grass:11000,grassR:21,dpr:1.25,creatures:1},high:{shadow:4096,shadowR:36,msaa:4,ao:true,foliage:1.6,grass:22000,grassR:27,dpr:1.75,high:true,creatures:1}};
const tier=TIERS[store.get('gfx')]?store.get('gfx'):coarse?'low':'medium',Q=TIERS[tier];
const canvas=$('#c'),ren=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;ren.toneMapping=T.NoToneMapping;ren.outputColorSpace=T.LinearSRGBColorSpace;
const cam=new T.PerspectiveCamera(58,1,.15,520),post=new Post(ren,Q);let scale=1,W;
function resize(){const w=innerWidth,h=innerHeight,p=Math.min(devicePixelRatio||1,Q.dpr)*scale;ren.setPixelRatio(p);ren.setSize(w,h,false);post.size(Math.max(16,w*p|0),Math.max(16,h*p|0));cam.aspect=w/h;cam.updateProjectionMatrix()}addEventListener('resize',resize);

/* ---- species ---- */
const DEF={
  raptor:{r:.55,walk:3.4,run:11.6,mass:1},
  compy:{model:'compy',size:.36,hp:9,walk:1.5,run:7.4,food:14,sight:17,prey:1,r:.25,cry:'compy',label:'Compsognathus',flock:1},
  galli:{model:'galli',size:.95,hp:48,walk:1.9,run:10.6,food:48,sight:27,prey:1,r:.6,cry:'galli',label:'Gallimimus',flock:1},
  trike:{model:'trike',size:1,hp:340,walk:1.3,run:7.6,food:190,sight:11,neutral:1,dmg:34,reach:3.9,cd:2.6,atk:1.05,r:1.5,cry:'trike',label:'Triceratops',big:1},
  rival:{model:'rival',size:1,hp:72,walk:2.4,run:9.8,food:36,sight:25,dmg:9,reach:2.5,cd:1.7,atk:.62,r:.55,cry:'screech',label:'Rival raptor',foe:1},
  dilo:{model:'dilo',size:1,hp:125,walk:2.1,run:8.6,food:62,sight:27,dmg:15,reach:3.2,cd:2,atk:.8,r:.75,cry:'dilo',label:'Dilophosaurus',foe:1,spit:1},
  rex:{model:'rex',size:1,hp:950,walk:2.6,run:9.6,food:320,sight:46,dmg:38,reach:6,cd:2.3,atk:1.05,r:1.5,cry:'rex',label:'Tyrannosaurus',foe:1,big:1,boss:1},
  merc:{model:'merc',size:1,hp:44,walk:1.4,run:4.9,food:32,sight:33,dmg:4,r:.35,cry:'shout',label:'Mercenary',human:1,foe:1,burst:4,gap:.11},
  poacher:{model:'poacher',size:1,hp:30,walk:1.4,run:4.6,food:32,sight:29,dmg:12,r:.35,cry:'shout',label:'Poacher',human:1,foe:1,burst:1,gap:.2}};
const RANKS=[{n:'Juvenile',m:0,hp:100,d:1,s:.92},{n:'Hunter',m:120,hp:135,d:1.3,s:1},{n:'Alpha',m:380,hp:175,d:1.65,s:1.09},{n:'Apex',m:800,hp:225,d:2.1,s:1.18}];
const ents=[],V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),t1=V(),t2=V(),t3=V();
class Ent{
  constructor(type,x,z){this.type=type;this.d=DEF[type];const m=this.d.model||type;this.cr=new Creature(m);this.root=this.cr.root;this.root.rotation.order='YXZ';this.pos=V(x,height(x,z),z);this.home=V(x,0,z);this.yaw=R()*TAU;this.v=0;this.vel=V();this.kb=V();this.size=(this.d.size||1)*(type=='raptor'?1:rr(.94,1.07));this.root.scale.setScalar(this.size);this.max=this.hp=this.d.hp||100;this.food=this.d.food||0;this.mode='wander';this.tm=rr(0,4);this.aw=0;this.cdT=rr(.5,2);this.turnV=0;this.scent=0;this.goal=V(x,0,z);this.hungry=rr(25,80);this.far=0;W.scene.add(this.root);ents.push(this)}
  get dead(){return this.hp<=0}
  fwd(o=V()){return o.set(Math.sin(this.yaw),0,Math.cos(this.yaw))}
  dist(e){return Math.hypot(e.pos.x-this.pos.x,e.pos.z-this.pos.z)}
  to(e){return Math.atan2(e.pos.x-this.pos.x,e.pos.z-this.pos.z)}
  head(o=V()){(this.cr.b.head||this.cr.b.pelvis).getWorldPosition(o);return o}
  face(yaw,rate,dt){const d=wrapA(yaw-this.yaw),s=clamp(d,-rate*dt,rate*dt);this.yaw+=s;this.turnV=damp(this.turnV,s/dt/3,10,dt);return Math.abs(d)}
  // steer toward a heading, bending around trunks and rocks
  go(yaw,sp,dt,rate=3.2){let ax=Math.sin(yaw),az=Math.cos(yaw);const L=2+sp*.55;obstacles(this.pos.x+Math.sin(this.yaw)*L*.6,this.pos.z+Math.cos(this.yaw)*L*.6,o=>{const dx=this.pos.x-o[0],dz=this.pos.z-o[1],d=Math.hypot(dx,dz),m=o[2]+this.d.r+L*.75;if(d<m&&-(dx*Math.sin(this.yaw)+dz*Math.cos(this.yaw))>-.4){const k=(1-d/m)*1.9,s=Math.sign(dz*Math.sin(this.yaw)-dx*Math.cos(this.yaw))||1;ax+=dx/d*k*.7-s*Math.cos(this.yaw)*k*.9;az+=dz/d*k*.7+s*Math.sin(this.yaw)*k*.9}});const e=Math.hypot(this.pos.x,this.pos.z);if(e>BOUND-14){const k=(e-BOUND+14)/7;ax-=this.pos.x/e*k;az-=this.pos.z/e*k}
    const off=this.face(Math.atan2(ax,az),rate,dt);this.v=damp(this.v,sp*(off>1.4?.35:1),4,dt)}
  stop(dt){this.v=damp(this.v,0,6,dt)}
  move(dt){const wet=this.pos.y<WATER-.25?.72:1;this.pos.x+=(Math.sin(this.yaw)*this.v*wet+this.kb.x)*dt;this.pos.z+=(Math.cos(this.yaw)*this.v*wet+this.kb.z)*dt;const k=Math.exp(-6*dt);this.kb.x*=k;this.kb.z*=k;collide(this.pos,this.d.r);if(!this.air)this.pos.y=height(this.pos.x,this.pos.z)}
  sync(dt){const s=this.cr.s,r=this.root;const far=this.pos.distanceTo(cam.position);s.speed=this.back?Math.abs(this.v)/this.size:Math.max(0,this.v)/this.size;s.back=this.back;s.turn=clamp(this.turnV,-1,1);r.visible=far<Math.min(140,Q.shadowR*4.2)||this.d.boss;r.position.copy(this.pos);const n=normalAt(this.pos.x,this.pos.z,t1),f=n.x*Math.sin(this.yaw)+n.z*Math.cos(this.yaw),sl=this.d.human&&!this.dead?0:.8;this.pt=damp(this.pt||0,f*sl,8,dt);this.rl=damp(this.rl||0,(-n.x*Math.cos(this.yaw)+n.z*Math.sin(this.yaw))*sl*(this.dead?1:.35),8,dt);r.rotation.set(this.pt,this.yaw,this.rl);
    if(r.visible){this.cr.update(dt);this.cr.lod(far>(this.d.big?26:this.type=='compy'?8:15));if(this.cr.step&&far<45){const w=this.pos.y<WATER-.1;sfx(w?'splash':this.d.big?'bigstep':'step',this.pos,this.d.boss?1.1:this.d.big?.5:this==P?.35:.28);if(w)burst(V(this.pos.x,WATER+.05,this.pos.z),6,'water',2);else if(this.v>6)burst(this.pos,2,'dust',1);if(this.d.boss&&this.v>.5)shake(.28*clamp(1-far/34))}}
    const u=this.cr.u.uScent.value;const on=senseT>0&&this!=P&&this.pos.distanceTo(P.pos)<75?1:0;this.scent=damp(this.scent,on,5,dt);if(this.d.human||this.d.foe)u.set(1,.16,.05,this.scent*1.3);else u.set(1,.72,.2,this.scent*1.1);if(this.dead)u.set(.3,.9,.5,this.scent*.9)}
  swing(type,dur,reach,dmg,o={}){if(this.sw)return;this.cr.act=null;this.cr.play(type,dur);this.cr.act.side=o.side||1;this.sw={t:0,dur,reach,dmg,hit:false,...o}}
  runSwing(dt){const s=this.sw;if(!s)return;s.t+=dt/s.dur;if(!s.hit&&s.t>(s.at||.42)){s.hit=true;sfx('bite',this.pos,this.d.big?1.1:.55);let best=[];for(const e of ents){if(e==this||e.dead||(this!=P&&e!=this.target))continue;const d=this.dist(e)-e.d.r;if(d<s.reach&&Math.abs(wrapA(this.to(e)-this.yaw))<(s.arc||.95))best.push([d,e])}best.sort((a,b)=>a[0]-b[0]);for(const[,e]of best.slice(0,s.multi||1))hurt(e,s.dmg*rr(.88,1.15),this,s)}if(s.t>=1)this.sw=null}
}
let P,senseT=0,shk=0,slow=0,time=0,state='title',stage=0,meat=0,kills={all:0,human:0,foe:0},rank=0,hunger=70,stam=100,prog=0,elapsed=0,ded='',boss=null,lastHit=0,free=false,crouch=false,combo=0,comboT=0,hintI=0,capT=0,autoT=0,titleA=0;
const cds={grab:0,pounce:0,dodge:0,sense:0,roar:0},shake=v=>{if(!calm)shk=Math.min(1.2,Math.max(shk,v))};

/* ---- effects ---- */
const PN=900,pp=[];let pG,pI=0;const FX={blood:[[.15,.004,.003],8,.055,.75],dust:[[.3,.23,.15],-.3,.55,.9],water:[[.62,.7,.62],8,.12,.6],leaf:[[.16,.22,.06],2.4,.1,1.5],spark:[[6,3.2,.9],5,.05,.25],acid:[[.35,.6,.05],7,.13,.7],smoke:[[.32,.32,.3],-1,.45,1],meat:[[.14,.01,.007],9,.075,.9]};
function initFX(){pG=new T.BufferGeometry();pG.setAttribute('position',new T.BufferAttribute(new Float32Array(PN*3),3));pG.setAttribute('c',new T.BufferAttribute(new Float32Array(PN*4),4));pG.setAttribute('s',new T.BufferAttribute(new Float32Array(PN),1));for(let i=0;i<PN;i++)pp.push({l:0,p:V(),v:V()});
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:1}},vertexShader:'attribute vec4 c;attribute float s;varying vec4 k;uniform float h;void main(){k=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s*h/-p.z;}',fragmentShader:'varying vec4 k;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.18,d)*k.a;if(a<.01)discard;gl_FragColor=vec4(k.rgb,a);}'});
  const o=new T.Points(pG,m);o.frustumCulled=false;W.scene.add(o);pG.m=m;
  // drifting pollen in the light
  const n=260,g=new T.BufferGeometry(),a=new Float32Array(n*3);for(let i=0;i<a.length;i++)a[i]=R();g.setAttribute('position',new T.BufferAttribute(a,3));const mm=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{uT:uni.time,h:m.uniforms.h},vertexShader:'uniform float uT,h;varying float a;void main(){vec3 s=vec3(26.,9.,26.);vec3 p=position*s+vec3(sin(uT*.3+position.y*40.),sin(uT*.21+position.x*50.)*.6,cos(uT*.26+position.z*40.))*.9+vec3(uT*.25,0.,uT*.12);p=mod(p-cameraPosition+s*.5,s)-s*.5+cameraPosition;vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;a=smoothstep(13.,5.,-q.z)*smoothstep(.4,1.6,-q.z)*(.5+.5*sin(uT*1.3+position.x*90.));gl_PointSize=h*.028/-q.z;}',fragmentShader:'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.5,1.2,.6)*smoothstep(.5,.0,d)*a*.8,1.);}'});const q=new T.Points(g,mm);q.frustumCulled=false;W.scene.add(q);
  // blood decals
  const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d');c.fillStyle='#fff';for(let i=0;i<46;i++){const a=R()*TAU,r=Math.pow(R(),1.5)*50;c.globalAlpha=.85;c.beginPath();c.arc(64+Math.cos(a)*r,64+Math.sin(a)*r,(56-r)*.32*rr(.4,1)+1.2,0,7);c.fill()}const tx=new T.CanvasTexture(cv),mt=new T.MeshStandardMaterial({color:0x3a0403,alphaMap:tx,transparent:true,depthWrite:false,roughness:.25,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});for(let i=0;i<46;i++){const m=new T.Mesh(new T.PlaneGeometry(1,1),mt);m.visible=false;m.receiveShadow=true;W.scene.add(m);decals.push(m)}
  for(let i=0;i<18;i++){const m=new T.Mesh(new T.BoxGeometry(.018,.018,1),new T.MeshBasicMaterial({color:new T.Color(7,4.2,1.4),transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));m.visible=false;W.scene.add(m);tracers.push(m)}
  muz=new T.PointLight(0xffb45a,0,14,1.6);W.scene.add(muz);flash=new T.Mesh(new T.IcosahedronGeometry(.13,1),new T.MeshBasicMaterial({color:new T.Color(14,8,3),fog:false}));flash.visible=false;W.scene.add(flash);
  for(let i=0;i<8;i++){const m=new T.Mesh(new T.SphereGeometry(.13,10,8),new T.MeshStandardMaterial({color:0x9fc81a,emissive:0x4a6a08,roughness:.2}));m.visible=false;W.scene.add(m);spits.push({m,v:V(),on:0})}}
const decals=[],tracers=[],spits=[];let dI=0,tI=0,muz,flash,muzT=0;
function burst(p,n,k,sp=3,dir){const f=FX[k];for(let i=0;i<n;i++){const q=pp[pI++%PN];q.l=q.m=f[3]*rr(.6,1.2);q.k=k;q.p.copy(p);q.v.set(rr(-1,1),rr(.1,1.2),rr(-1,1)).multiplyScalar(sp);if(dir)q.v.addScaledVector(dir,sp);q.g=f[1];q.s=f[2]*rr(.5,1.5);q.c=f[0]}}
function decal(p,s){const x=p.x+rr(-.4,.4),z=p.z+rr(-.4,.4);if(height(x,z)<WATER)return;const m=decals[dI++%decals.length];m.visible=true;m.position.set(x,height(x,z)+.03,z);m.quaternion.setFromUnitVectors(V(0,0,1),normalAt(x,z));m.rotateZ(R()*TAU);m.scale.setScalar(s*rr(.7,1.3))}
function fx(dt){const a=pG.attributes.position,c=pG.attributes.c,s=pG.attributes.s;pp.forEach((q,i)=>{if(q.l>0){q.l-=dt;q.v.y-=q.g*dt;q.v.multiplyScalar(1-1.2*dt);q.p.addScaledVector(q.v,dt);const t=q.l/q.m;if((q.k=='blood'||q.k=='meat')&&q.p.y<height(q.p.x,q.p.z)+.02){q.l=0;if(R()<.09)decal(q.p,.45)}a.setXYZ(i,q.p.x,q.p.y,q.p.z);c.setXYZW(i,...q.c,Math.min(1,t*2)*(q.g<0?.3:.95));s.setX(i,q.s*(q.g<0?2-t:1))}else s.setX(i,0)});a.needsUpdate=c.needsUpdate=s.needsUpdate=true;pG.m.uniforms.h.value=ren.domElement.height/Math.tan(cam.fov*Math.PI/360)*.5;
  for(const m of tracers)if(m.visible&&(m.userData.l-=dt)<=0)m.visible=false;muzT-=dt;muz.intensity=muzT>0?60:0;flash.visible=muzT>0;
  for(const q of spits)if(q.on){q.v.y-=9*dt;q.m.position.addScaledVector(q.v,dt);const p=q.m.position;if(R()<.5)burst(p,1,'acid',.4);const e=q.tg;if(e&&!e.dead&&Math.hypot(p.x-e.pos.x,p.z-e.pos.z)<.8+e.d.r&&p.y<e.pos.y+2){hurt(e,q.dmg,q.o,{});q.on=0}if(p.y<height(p.x,p.z))q.on=0;if(!q.on){q.m.visible=false;burst(p,14,'acid',2.4)}}}

/* ---- damage and death ---- */
function hurt(e,d,by,o={}){if(e.dead||e.gone||((e.held||e.fly)&&by!=P))return;
  if(e==P){if(P.inv>0){if(P.inv>.02&&by){slow=Math.max(slow,.18)}return}if(state!='play')return;ded=by?by.d.label:'hunger';lastHit=time;crouch=false;shake(d>25?.9:.4);eating=null;if(P.hold&&d>25)release(3,1)}
  let crit=1;if(by==P){d*=RANKS[rank].d;const un=e.aw<1&&e.mode!='flee'&&e.mode!='fight'&&e.target!=P;if(un){crit=2.6;note('Ambush')}d*=crit;if(o.pounce&&(e.d.human||e.type=='compy'))d=999;shake(.2);lastHit=time;e.shown=5}
  e.hp-=d;e.cr.u.uHit.value=.07;const c=e.d.human?e.pos.clone().setY(e.pos.y+1.2):e.head();if(by){const n=t3.set(e.pos.x-by.pos.x,0,e.pos.z-by.pos.z).normalize();c.lerp(t2.set(e.pos.x,e.pos.y+e.cr.hipY*e.size*.8,e.pos.z),.5);burst(c,Math.min(60,20+d*.9),'blood',2.2,n);const m=e.d.big?.06:1;if(o.melee!==0){e.kb.x+=n.x*d*.09*m;e.kb.z+=n.z*d*.09*m}}else if(d>1)burst(c,5,'blood',1.5);if(d>4)decal(e.pos,.8);
  if(d>1.5)sfx('hit',e.pos,.8);if(e!=P){if(by&&(by==P||!e.target||R()<.5)){e.aw=1;if(!e.d.prey){e.target=by;e.mode='fight'}else{e.mode='flee';e.scare=by.pos.clone();e.tm=rr(6,10)}alertPals(e,by)}}
  if(e.hp<=0)return die(e,by);if(!e.d.big&&d>10&&e!=P&&!(e.sw&&e.sw.t>.3)){e.sw=null;e.cr.play('hit',.42);e.stun=.42}if(e==P&&d>11&&!P.act){P.cr.play('hit',.32)}if(R()<.7)sfx(e==P?'hurt':e.d.human?'scream':e.d.boss?'growl':e.d.cry,e.pos,.6)}
function die(e,by){e.hp=0;e.cr.die();e.v=0;e.sw=null;e.body=0;sfx(e==P?'raptorRoar':e.d.human?'scream':e.d.cry,e.pos,.9);for(let i=0;i<3;i++)decal(e.pos,e.d.big?2.4:1.3);if(e==P){if(P.hold)release(2,1);gameOver();return}
  if(by==P){kills.all++;if(e.d.human)kills.human++;else if(e.d.foe)kills.foe++;if(!calm)slow=e.d.boss?1.3:.32;if(stage==1&&(e.type=='rival'||e.type=='dilo'))advance(1);if(stage==2&&e.d.human)advance(1)}else{if(stage==1&&(e.type=='rival'||e.type=='dilo')&&e.dist(P)<30)advance(1);if(stage==2&&e.d.human&&e.dist(P)<45)advance(1)}
  if(e.d.boss){boss=null;if(stage==3)after(3.2,win)}}
function alertPals(e,by){for(const q of ents)if(q!=e&&!q.dead&&q!=P&&q.dist(e)<(e.d.human?32:16)){if(e.d.human&&q.d.human||q.type==e.type){if(q.d.prey){q.mode='flee';q.scare=by.pos.clone();q.tm=rr(5,9);q.aw=1}else if(q.mode!='fight'){q.mode='fight';q.target=by;q.aw=1;q.cdT=rr(.6,1.8)}}else if(q.d.prey&&q.dist(e)<13){q.mode='flee';q.scare=by.pos.clone();q.tm=5}}}

/* ---- creature minds ---- */
function think(e,dt){const d=e.d;if(e.stun>0){e.stun-=dt;e.stop(dt);return}
  const pd=e.dist(P);e.tm-=dt;e.cdT-=dt;e.hungry-=dt;
  // noticing the player
  if(!P.dead&&e.mode!='fight'&&e.mode!='flee'){let s=d.sight*(crouch?.42:1)*(P.hidden?.5:1)*(P.v>8?1.15:1);const off=Math.abs(wrapA(e.to(P)-e.yaw));if(off>1.25)s*=crouch?.12:P.v>5?.5:.3;if(pd<s&&(pd<6||!blocked(e.pos.clone().setY(e.pos.y+1.6),P.pos.clone().setY(P.pos.y+1.3))))e.aw+=dt*(.35+2.6*Math.pow(1-pd/s,1.3))*(d.neutral?.4:1);else e.aw-=dt*.22;e.aw=clamp(e.aw);if(e.aw>.35&&!d.neutral){e.cr.s.lookY=clamp(wrapA(e.to(P)-e.yaw),-1.2,1.2);e.sus=1}else e.sus=0;
    if(e.aw>=1){if(d.prey){e.mode='flee';e.scare=P.pos.clone();e.tm=rr(6,9);sfx(d.cry,e.pos,.7);alertPals(e,P)}else if(!d.neutral){e.mode='fight';e.target=P;e.cdT=rr(.7,1.4);sfx(d.cry,e.pos,1);if(d.boss){e.cr.play('roar',2.2);e.stun=2;shake(.7)}else if(!d.human){e.cr.play('roar',.8);e.stun=.7}alertPals(e,P)}else if(pd<7){e.warn=(e.warn||0)+dt;if(e.warn<.1)sfx('trike',e.pos);if(e.warn>3.5&&pd<5){e.mode='fight';e.target=P;alertPals(e,P)}}}}
  else if(!e.dead)e.sus=0;
  if(e.mode=='flee'){if(e.dist({pos:e.scare})<9||pd<13)e.scare.copy(pd<16&&!P.dead?P.pos:e.scare);const y=Math.atan2(e.pos.x-e.scare.x,e.pos.z-e.scare.z)+Math.sin(time*1.3+e.home.x)*.45;e.go(y,d.run*(e.hp<e.max*.5?.8:1),dt,3.8);if(e.tm<0&&pd>24){e.mode='wander';e.aw=0;e.home.copy(e.pos);e.goal.copy(e.pos)}else if(e.tm<0)e.tm=2;return}
  if(e.mode=='fight'){const g=e.target;if(!g||g.gone||g.dead){e.mode='wander';e.target=null;e.aw=0;e.tm=3;return}const gd=e.dist(g);if(g==P){const see=gd<(crouch&&P.hidden?7:d.sight*1.35);e.lost=see?0:(e.lost||0)+dt;if(e.lost>(d.boss?14:6)){e.mode='wander';e.target=null;e.aw=.3;e.goal.copy(P.pos);e.tm=6;return}}else if(gd>38){e.mode='wander';e.target=null;return}
    e.cr.s.lookY=clamp(wrapA(e.to(g)-e.yaw),-1.1,1.1);if(d.human)return soldier(e,g,gd,dt);
    const reach=d.reach*e.size+g.d.r-.4,off=Math.abs(wrapA(e.to(g)-e.yaw));
    if(e.sw){e.face(e.to(g),e.sw.t<.35?3:.5,dt);e.v=damp(e.v,e.sw.t>.25&&e.sw.t<.55&&gd>reach*.55?d.run*.55:0,9,dt);return}
    if(d.neutral&&gd>16){e.mode='wander';e.target=null;e.aw=0;e.warn=0;return}
    if(d.boss&&e.cdT<0&&gd>13&&gd<30&&R()<dt*.25){e.cr.play('roar',2);e.stun=1.9;e.cdT=1;sfx('rex',e.pos);shake(.6);return}
    if(gd<reach&&off<.8){if(e.cdT<0){const big=d.big;e.swing(R()<.25&&!big?'claw':'bite',d.atk,reach+.5,d.dmg*(g==P?1:1.8),{at:big?.44:.42,side:pick([-1,1])});e.cdT=d.cd*rr(.7,1.4);if(d.boss)sfx('growl',e.pos,.9)}else if(!d.big){e.stop(dt);e.face(e.to(g),3,dt)}else{e.stop(dt);e.face(e.to(g),1.6,dt)}return}
    if(d.spit&&gd>7&&gd<19&&e.cdT<0&&off<.5&&!blocked(t1.copy(e.pos).setY(e.pos.y+2).clone(),g.pos)){e.cr.play('bite',.8);e.stun=.55;e.cdT=rr(2.4,4);const s=spits.find(q=>!q.on);if(s){sfx('spit',e.pos);s.on=1;s.m.visible=true;e.head(s.m.position);const T0=gd/17,q=t2.copy(g.pos).addScaledVector(g.vel,T0*.55);s.v.set((q.x-s.m.position.x)/T0,(q.y+1-s.m.position.y)/T0+4.5*T0,(q.z-s.m.position.z)/T0);s.tg=g;s.o=e;s.dmg=11}return}
    // pack animals circle while waiting for an opening
    if(!d.big&&e.cdT>.35&&gd<7.5){e.cs=e.cs||pick([-1,1]);if(R()<dt*.4)e.cs*=-1;e.go(e.to(g)+e.cs*(gd<4.5?2:1.35),d.run*.42,dt,4.5);return}
    e.go(e.to(g),d.run*(gd<reach+2&&!d.big?.65:1),dt,d.big?1.9:3.6);return}
  // wandering, grazing, and hunting each other
  if(d.foe&&!e.d.human&&e.hungry<0){let b=null,bd=d.sight;for(const q of ents)if(q.d.prey&&!q.dead&&(!d.boss||q.type!='compy')){const k=e.dist(q);if(k<bd){bd=k;b=q}}if(b){e.target=b;e.mode='fight';e.lost=0}e.hungry=rr(30,90)}
  if(d.human&&R()<dt*.8){for(const q of ents)if(!q.dead&&(q.d.foe&&!q.d.human)&&e.dist(q)<24){e.target=q;e.mode='fight';e.cdT=rr(.5,1.2);sfx('shout',e.pos);alertPals(e,q);break}}
  if(d.prey||d.neutral){for(const q of ents)if(q.d.foe&&!q.d.human&&!q.dead&&q.mode=='fight'&&e.dist(q)<14&&d.prey){e.mode='flee';e.scare=q.pos.clone();e.tm=6;return}}
  const gd=Math.hypot(e.goal.x-e.pos.x,e.goal.z-e.pos.z);if(e.sus){e.stop(dt);if(d.human||d.foe)e.face(e.to(P),1.3,dt);e.cr.s.eat=0;return}
  if(gd>2.2&&e.tm<6){e.cr.s.eat=0;e.cr.s.lookY=damp(e.cr.s.lookY,Math.sin(time*.6+e.home.x)*.5,2,dt);e.go(Math.atan2(e.goal.x-e.pos.x,e.goal.z-e.pos.z),d.walk,dt,1.8);if(e.tm<-22)e.goal.copy(e.pos)}
  else{e.stop(dt);e.face(e.yaw,1,dt);if(e.tm<0){const r=d.human?9:d.boss?55:d.foe?26:15,a=R()*TAU;for(let i=0;i<6;i++){const x=e.home.x+Math.cos(a+i)*r*Math.sqrt(R()),z=e.home.z+Math.sin(a+i)*r*Math.sqrt(R());if(Math.hypot(x,z)<BOUND-8&&height(x,z)>WATER-.2){e.goal.set(x,0,z);break}}e.tm=rr(3,9);e.graze=R()<.6}e.cr.s.eat=(d.prey||d.neutral)&&e.graze?(d.neutral?1:.95):0;e.cr.s.lookY=Math.sin(time*.7+e.home.z)*.7}}
function soldier(e,g,gd,dt){const d=e.d;e.cr.s.ready=damp(e.cr.s.ready||0,1,6,dt);e.cr.s.aim=Math.atan2((g.pos.y+(g.cr.hipY*g.size*.8))-(e.pos.y+1.36),gd);const off=e.face(e.to(g),gd<6?5:3.4,dt);
  if(e.panic>0){e.panic-=dt;e.back=false;e.cr.s.ready=0;e.go(e.to(g)+Math.PI+Math.sin(time*3+e.home.x)*.4,d.run*1.1,dt,6);return}
  if(gd<4.2&&g==P&&R()<dt*.7){e.panic=rr(1.2,2.6);sfx('scream',e.pos,.8)}
  // keep distance while facing the target
  const want=gd<10?-1:gd>21?1:0,st=Math.sin(time*.55+e.home.z*3)*1.6;const mv=want*(want<0?2.3:3.6);e.v=damp(e.v,mv,4,dt);e.back=e.v<0;if(!want){e.pos.x+=Math.cos(e.yaw)*st*dt;e.pos.z-=Math.sin(e.yaw)*st*dt;e.v=damp(e.v,.01,4,dt)}
  if(e.shots>0){e.shT-=dt;if(e.shT<0){e.shT=d.gap;e.shots--;fire(e,g,gd)}return}
  if(e.cdT<0&&off<.14&&gd<36){if(blocked(t1.copy(e.pos).setY(e.pos.y+1.4).clone(),t2.copy(g.pos).setY(g.pos.y+1.1).clone())){e.go(e.to(g)+.5*Math.sign(st),3,dt);e.back=false;return}if(g==P&&ents.reduce((n,q)=>n+(q!=e&&!q.dead&&q.d.human&&q.target==P&&(q.shots>0||q.cdT>1.5)?1:0),0)>1){e.cdT=rr(.3,.9);return}e.shots=d.burst;e.shT=.28;e.cdT=rr(1.6,2.9)}}
function fire(e,g,gd){const a=V(-.075,1.372,.95);e.root.updateMatrixWorld();e.cr.b.gun.localToWorld(a.sub(V(-.08,1.36,.1)));const sp=Math.hypot(g.vel.x,g.vel.z),b=t2.copy(g.pos).setY(g.pos.y+g.cr.hipY*g.size*.85).clone();let p=clamp(.95-gd*.022-sp*.045-(g==P&&g.inv>0?1:0)-(g==P&&crouch?.15:0),.08,.92);const hit=R()<p;if(!hit)b.add(V(rr(-1,1),rr(-.5,.9),rr(-1,1)).multiplyScalar(1.1)).addScaledVector(t1.copy(b).sub(a).normalize(),4);
  e.cr.play('shoot',.14);sfx('shot',e.pos,.9);muzT=.05;muz.position.copy(a);flash.position.copy(a);const m=tracers[tI++%tracers.length],L=a.distanceTo(b);m.visible=true;m.userData.l=.06;m.position.lerpVectors(a,b,.5);m.scale.z=L;m.lookAt(b);burst(a,2,'smoke',.5);if(hit)hurt(g,e.d.dmg,e,{melee:0});else{if(g==P)sfx('whiz',P.pos,.6);const y=height(b.x,b.z);burst(b.setY(Math.max(y,Math.min(b.y,y+.2))),5,'dust',1.4)}}

/* ---- population ---- */
function place(type,cx,cz,r=8){for(let i=0;i<40;i++){const a=R()*TAU,q=Math.sqrt(R())*r,x=cx+Math.cos(a)*q,z=cz+Math.sin(a)*q;if(Math.hypot(x,z)>BOUND-6||height(x,z)<WATER+.2)continue;let ok=true;obstacles(x,z,o=>{if(Math.hypot(x-o[0],z-o[1])<o[2]+1)ok=false});if(ok)return new Ent(type,x,z)}return new Ent(type,cx,cz)}
function group(type,n,x,z,r=7){for(let i=0;i<n;i++)place(type,x,z,r)}
const away=(m,near)=>{for(let i=0;i<60;i++){const a=R()*TAU,r=Math.sqrt(R())*(BOUND-20),x=Math.cos(a)*r,z=Math.sin(a)*r,d=Math.hypot(x-P.pos.x,z-P.pos.z);if(d>m&&d<(near||999)&&height(x,z)>0&&Math.hypot(x-SPOT.camp[0],z-SPOT.camp[1])>34)return[x,z]}return[0,70]};
let popT=0;function populate(){const n=t=>ents.reduce((s,e)=>s+(e.type==t&&!e.dead?1:0),0),k=Q.creatures;
  if(n('compy')<4)group('compy',4,...away(48,95),4);if(n('galli')<4*k)group('galli',4,...away(55,100),8);if(n('trike')<2)group('trike',2,...away(70),7);if(n('rival')<3)group('rival',2,...away(65),6);if(n('dilo')<2)place('dilo',...away(65));
  if(n('merc')+n('poacher')<(stage==2?7:4))group(R()<.5?'merc':'poacher',2,...(stage==2||R()<.5?SPOT.camp:away(80)),10);if(stage>3&&!ents.some(e=>e.d.boss&&!e.dead))place('rex',...SPOT.den,8)}
function clear(){for(const e of ents){W.scene.remove(e.root);e.cr.mat.dispose();e.cr.mesh.skeleton.dispose()}ents.length=0}
function begin(save){clear();later.length=0;stage=save?.stage||0;meat=save?.meat||0;kills=save?.kills||{all:0,human:0,foe:0};elapsed=save?.elapsed||0;rank=0;while(RANKS[rank+1]&&meat>=RANKS[rank+1].m)rank++;hunger=62;stam=100;prog=0;boss=null;crouch=false;senseT=0;hintI=save?9:0;for(const k in cds)cds[k]=0;for(const s of spits){s.on=0;s.m.visible=false}
  P=new Ent('raptor',SPOT.nest[0]+3.2,SPOT.nest[1]-3);P.yaw=2.45;yawC=P.yaw;pitC=.16;setRank(true);
  group('compy',5,-54,66,5);group('compy',4,20,70,5);group('galli',4,-34,32,7);if(Q.creatures==1)group('galli',4,60,54,8);group('trike',2,-10,96,6);group('rival',2,-66,8,6);group('rival',2,50,10,6);place('dilo',-56,-40);place('dilo',26,-60);
  const c=SPOT.camp;group('merc',4,c[0],c[1],13);group('poacher',3,c[0],c[1]+4,14);group('poacher',2,56,-22,5);
  for(const e of ents)if(e.d.human)e.cr.s.ready=0;P.root.updateMatrixWorld(true)}
function setRank(quiet){const r=RANKS[rank];const f=P.hp/P.max;P.max=r.hp;P.hp=quiet?r.hp:Math.min(r.hp,P.max*f+45);P.size=r.s;P.root.scale.setScalar(r.s);if(!quiet){caption(r.n,rank==1?'You have grown. Your roar now scatters the weak.':rank==2?'Other hunters step aside.':'Nothing in this valley is safe from you.');sfx('rank');burst(P.head(),20,'leaf',3)}}

/* ---- story ---- */
const STAGE=[{t:'First blood',s:()=>`Eat to live: ${Math.min(80,prog|0)} of 80 meat`,n:80,c:'Your belly is empty. Something small is moving in the ferns.'},{t:'Claim the valley',s:()=>`Kill rival hunters: ${prog} of 5`,n:5,c:'Other teeth hunt here. Teach them whose valley this is.'},{t:'The trespassers',s:()=>`Hunt the humans: ${prog} of 8`,n:8,c:'Soft, slow and loud. But their sticks spit fire. Come at them from the ferns.'},{t:'The tyrant',s:()=>'Kill the Tyrannosaurus',n:1,c:'She has smelled every kill you made. She is coming to the den.'},{t:'Free hunt',s:()=>`${kills.all} kills, ${meat|0} meat eaten`,n:1e9,c:''}];
function setStage(i,quiet,keep=0){stage=i;prog=keep;if(!quiet&&STAGE[i].c)caption(STAGE[i].t,STAGE[i].c);if(i==3){boss=place('rex',...SPOT.den,8);boss.home.set(-60,0,-50);after(1.6,()=>{if(boss){sfx('rex',null,.75);shake(.6)}})}saveGame()}
const saveGame=()=>{if(stage<4)store.set('save',{stage,prog,meat,kills,elapsed})};
function advance(n){prog+=n;if(stage)saveGame();if(prog>=STAGE[stage].n&&stage<3){prog=STAGE[stage].n;const s=stage;after(1.7,()=>{if(stage==s&&!P.dead)setStage(s+1)})}}
function caption(a,b){$('#cap h2').textContent=a;$('#cap p').textContent=b||'';$('#cap').classList.add('on');capT=4.6}
let noteT=0;function note(s){$('#stealth').textContent=s;$('#stealth').hidden=false;noteT=1.3}
const mmss=s=>`${s/60|0}:${String(s%60|0).padStart(2,'0')}`;
function gameOver(){state='over';slow=.8;crouch=false;after(1.9,()=>{$('#dead p').textContent=ded=='hunger'?'Starved in a jungle full of meat.':`Killed by a ${ded}. You reached ${RANKS[rank].n} rank with ${kills.all} kills.`;show('dead');unlock()})}
function win(){if(state!='play')return;state='won';store.set('save',null);$('#win p').textContent=`The tyrant is dead and the valley is yours. ${kills.all} kills, ${kills.human} of them human, ${meat|0} meat eaten, in ${mmss(elapsed)}.`;show('win');unlock();sfx('rank')}

/* ---- input ---- */
const key={},inp={x:0,z:0,sprint:false,eat:false};let yawC=0,pitC=.16,locked=false,nolock=false,eating=null;
const prize=()=>{let b=null,s=3.5;for(const e of ents)if(e.d.human&&!e.dead&&!e.held&&!e.fly){const d=P.dist(e);if(d<s&&(d<1.5||Math.abs(wrapA(P.to(e)-P.yaw))<1.35)){s=d;b=e}}return b};
const act={grab(){if(P.dead||P.act||(cds.grab>0&&!P.hold))return;P.sw=null;if(P.hold){P.act={k:'toss',t:0,T:.75};P.cr.play('toss',.75);sfx('growl',P.pos,.7);return}const t=prize();cds.grab=.7;if(!t){P.cr.play('bite',.45);sfx('bite',P.pos,.5);return}P.act={k:'grab',t:0,T:.26,tg:t};P.cr.play('bite',.5);crouch=false;P.yaw=P.to(t);P.kb.addScaledVector(P.fwd(),Math.max(0,P.dist(t)-1.1)*6);sfx('whoosh',P.pos,.6)},
  bite(){if(P.act||P.dead)return;if(P.hold){const e=P.hold;release(1,.5);hurt(e,999,P);return}const t=nearest(4.6,1.5);combo=comboT>0?(combo+1)%3:0;comboT=.95;if(t)P.lockT=t;P.lock=.3;crouch=false;P.swing(combo==1?'claw':'bite',combo==2?.52:.42,2.4*P.size,combo==2?21:14,{side:combo%2?1:-1,at:.36,multi:combo==1?3:1,arc:combo==1?1.4:1.1});sfx('whoosh',P.pos,.5);const d=t?Math.max(0,P.dist(t)-1.8-t.d.r):.8;const f=P.fwd();P.kb.addScaledVector(f,Math.min(9,2.5+d*4.5))},
  pounce(){if(P.hold||P.act||cds.pounce>0||stam<18||P.dead||P.sw&&P.sw.t<.5)return;const t=nearest(11.5,.85,true);stam-=18;cds.pounce=1.3;P.sw=null;const T0=t?clamp(P.dist(t)/19,.32,.6):.5,f=t?t.pos.clone().addScaledVector(t.vel,T0):P.pos.clone().addScaledVector(P.fwd(),8);const d=t?Math.max(.2,P.pos.distanceTo(f)-t.d.r-.55):8;P.act={k:'pounce',t:0,T:T0,from:P.pos.clone(),dir:V(f.x-P.pos.x,0,f.z-P.pos.z).normalize(),d,tg:t,sneak:crouch};P.yaw=Math.atan2(P.act.dir.x,P.act.dir.z);crouch=false;sfx('screech',P.pos,.7);sfx('whoosh',P.pos,.8)},
  dodge(){if(P.hold||P.act||cds.dodge>0||stam<14||P.dead)return;stam-=14;cds.dodge=.65;P.sw=null;P.inv=.42;let y=P.yaw+Math.PI;if(inp.x||inp.z)y=yawC+Math.atan2(-inp.x,inp.z);P.act={k:'dodge',t:0,T:.34,dir:V(Math.sin(y),0,Math.cos(y))};sfx('whoosh',P.pos,.6);burst(P.pos,8,'dust',1.6);burst(P.pos,6,'leaf',2)},
  sense(){if(cds.sense>0||P.dead)return;cds.sense=9;senseT=5.5;sfx('scent')},
  roar(){if(P.hold||rank<1||cds.roar>0||P.act||P.dead)return;cds.roar=16;P.act={k:'roar',t:0,T:1.2};P.cr.play('roar',1.2);sfx('raptorRoar',P.pos);shake(.4);for(const e of ents){if(e==P||e.dead||e.dist(P)>17)continue;if(e.d.prey){e.mode='flee';e.scare=P.pos.clone();e.tm=6}else if(e.d.human)e.panic=rr(3,5),e.mode='fight',e.target=P,e.aw=1;else if(!e.d.big){e.stun=rr(1.4,2.2);e.sw=null;e.cr.play('hit',.8)}}},
  crouch(){crouch=!crouch}};
// carried in the jaws, then flung: up, tumbling, and down hard
function seize(e){P.hold=e;e.held=0.001;e.sw=null;e.shots=0;e.aw=1;e.mode='fight';e.target=P;e.v=0;e.back=false;sfx('bite',P.pos);sfx('scream',e.pos,.9);burst(P.head(),16,'blood',1.6);shake(.25);alertPals(e,P)}
function release(up,fw){const e=P.hold;if(!e)return;P.hold=null;e.held=0;e.fly={v:P.fwd().multiplyScalar(fw).addScaledVector(P.vel,.4).setY(up),c:jawPoint(V()),q:e.root.quaternion.clone(),ax:V(rr(.6,1),rr(-.3,.3),rr(-.5,.5)).normalize(),sp:up>5?rr(6,9):2,t:0,hit:new Set()}}
const jawPoint=o=>{P.root.updateMatrixWorld(true);return P.cr.b.head.localToWorld(o.set(0,-.09,.4))};
const eul=new T.Euler(0,0,0,'YXZ'),qa=new T.Quaternion();
function body(e,c,q,dt){const s=e.cr.s;s.speed=5.5;s.turn=0;s.ready=0;s.back=false;s.aim=0;s.lookY=Math.sin(time*13)*.8;e.root.visible=true;e.cr.update(dt);e.cr.lod(false);e.root.quaternion.copy(q);e.root.position.copy(c).sub(t3.set(0,1*e.size,0).applyQuaternion(q))}
function carry(dt){const e=P.hold;if(!e)return;e.held+=dt;const c=jawPoint(V());eul.set(Math.sin(time*11)*.16,P.yaw,Math.PI/2+Math.sin(time*8.5)*.14);qa.setFromEuler(eul);e.pos.set(c.x,P.pos.y,c.z);body(e,c,qa,dt);if(R()<dt*7)burst(c,2,'blood',.6);if(e.held>6&&!P.act&&!P.dead)act.grab()}
function fly(e,dt){const f=e.fly;f.t+=dt;f.v.y-=15*dt;f.c.addScaledVector(f.v,dt);collide(f.c,.35);f.q.premultiply(qa.setFromAxisAngle(f.ax,f.sp*dt));e.pos.set(f.c.x,Math.max(height(f.c.x,f.c.z),f.c.y-1),f.c.z);body(e,f.c,f.q,dt);const g=height(f.c.x,f.c.z);
  if(f.c.y<g+2)for(const o of ents)if(o!=e&&o!=P&&!o.dead&&!o.held&&!o.fly&&!f.hit.has(o)&&Math.hypot(o.pos.x-f.c.x,o.pos.z-f.c.z)<o.d.r+.75){f.hit.add(o);hurt(o,34,P);if(!o.dead&&!o.d.big){o.stun=1.4;o.cr.play('hit',.7)}}
  if(f.c.y<g+.3&&f.v.y<0){const n=f.v.length();e.fly=null;e.pos.set(f.c.x,g,f.c.z);e.yaw=Math.atan2(f.v.x,f.v.z);sfx('bigstep',e.pos,.7);sfx('hit',e.pos,.9);burst(e.pos,22,'dust',2.6);if(g<WATER)burst(e.pos,30,'water',4);if(n>7)shake(.3);hurt(e,999,P);e.cr.dead=.8;e.kb.set(f.v.x*.5,0,f.v.z*.5)}}
function nearest(r,arc,small){let b=null,s=1e9;const mv=inp.x||inp.z?yawC+Math.atan2(-inp.x,inp.z):null;for(const e of ents){if(e==P||e.dead||e.held||e.fly)continue;const d=P.dist(e)-e.d.r;if(d>r)continue;const a=Math.min(Math.abs(wrapA(P.to(e)-P.yaw)),Math.abs(wrapA(P.to(e)-yawC)));if(a>arc&&d>1.6)continue;const k=d+a*3.2;if(k<s){s=k;b=e}}return b}
function lock(){if(coarse||nolock)return;try{const p=canvas.requestPointerLock();p?.catch?.(()=>{nolock=true})}catch{nolock=true}}
const unlock=()=>{if(document.pointerLockElement)document.exitPointerLock()};
document.addEventListener('pointerlockerror',()=>nolock=true);document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement==canvas;if(locked&&!l&&state=='play')pause();locked=l});
const turn=(dx,dy,k)=>{yawC=wrapA(yawC-dx*k);pitC=clamp(pitC+dy*k,-.32,1.05);autoT=1.4};
addEventListener('mousemove',e=>{if(state!='play'||document.body.classList.contains('touch'))return;if(locked||nolock)turn(e.movementX,e.movementY,.0024)});
canvas.addEventListener('mousedown',e=>{if(state!='play')return;if(!locked&&!nolock&&!document.body.classList.contains('touch')){lock();if(!coarse)return}if(e.button==0)act.bite();if(e.button==2)act.pounce()});addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.repeat)return;key[e.code]=1;if(['Space','ArrowUp','ArrowDown'].includes(e.code)&&state=='play')e.preventDefault();if(e.code=='KeyP'||e.code=='Escape'){if(state=='play')pause();else if(state=='pause'&&e.code=='KeyP')resume();return}if(e.code=='KeyM')mute();if(state!='play')return;({Space:act.dodge,KeyQ:act.sense,KeyR:act.roar,KeyC:act.crouch,ControlLeft:act.crouch,KeyF:act.pounce,KeyG:act.grab,KeyJ:act.bite,KeyK:act.pounce})[e.code]?.()});addEventListener('keyup',e=>key[e.code]=0);addEventListener('blur',()=>{for(const k in key)key[k]=0;if(state=='play'&&!window.__test)pause()});
{const st=$('#stick'),nb=st.firstElementChild,lk=$('#look'),tc={};let sid=null,s0;const end=t=>{if(t==sid){sid=null;inp.tx=inp.tz=0;nb.style.transform='';st.style.cssText=''}delete tc[t]};
  lk.addEventListener('pointerdown',e=>{document.body.classList.add('touch');lk.setPointerCapture(e.pointerId);if(e.clientX<innerWidth*.45&&sid==null){sid=e.pointerId;s0=[e.clientX,e.clientY];st.style.cssText=`left:${s0[0]-62}px;top:${s0[1]-62}px;bottom:auto`}else tc[e.pointerId]=[e.clientX,e.clientY]});
  lk.addEventListener('pointermove',e=>{if(e.pointerId==sid){let x=(e.clientX-s0[0])/52,y=(e.clientY-s0[1])/52,l=Math.hypot(x,y);if(l>1){x/=l;y/=l}inp.tx=x;inp.tz=-y;inp.tl=l;nb.style.transform=`translate(${x*46}px,${y*46}px)`}else if(tc[e.pointerId]){const p=tc[e.pointerId];turn(e.clientX-p[0],e.clientY-p[1],.0062);tc[e.pointerId]=[e.clientX,e.clientY]}});lk.addEventListener('pointerup',e=>end(e.pointerId));lk.addEventListener('pointercancel',e=>end(e.pointerId));
  for(const b of document.querySelectorAll('#pad button')){const a=b.dataset.a;b.addEventListener('pointerdown',e=>{e.preventDefault();if(state!='play')return;if(a=='eat')inp.te=1;else act[a]()});for(const v of['pointerup','pointercancel','pointerleave'])b.addEventListener(v,()=>{if(a=='eat')inp.te=0})}addEventListener('touchstart',()=>document.body.classList.add('touch'),{passive:true,once:true});
  // iOS ignores user-scalable=no: stop pinch and double-tap page zoom by hand
  for(const v of['gesturestart','gesturechange','gestureend','dblclick'])document.addEventListener(v,e=>e.preventDefault(),{passive:false});document.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});$('#pad').addEventListener('touchstart',e=>e.preventDefault(),{passive:false});$('#pad').addEventListener('touchend',e=>e.preventDefault(),{passive:false})}

/* ---- player ---- */
function player(dt){const t=P;for(const k in cds)cds[k]=Math.max(0,cds[k]-dt);comboT-=dt;t.inv=Math.max(0,(t.inv||0)-dt);senseT=Math.max(0,senseT-dt);
  let x=(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0),z=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0),l=Math.hypot(x,z);if(l){x/=l;z/=l;l=1}let sprint=key.ShiftLeft||key.ShiftRight;if(inp.tx||inp.tz){x=inp.tx;z=inp.tz;l=Math.min(1,Math.hypot(x,z));sprint=inp.tl>1.25}inp.x=x;inp.z=z;
  t.hidden=inCover(t.pos.x,t.pos.z);t.sw?.t>=0&&t.runSwing(dt);
  hunger=Math.max(0,hunger-dt*(.42+(sprint&&l?.28:0)));if(hunger<=0&&time-(t.sT||0)>1){t.sT=time;t.hp-=1.6;if(t.hp<=0){ded='hunger';die(t)}}else if(hunger>35&&time-lastHit>6)t.hp=Math.min(t.max,t.hp+dt*1.8);
  const s=t.cr.s;s.jaw=damp(s.jaw,0,6,dt);
  if(t.act){const a=t.act;a.t+=dt/a.T;if(a.k=='pounce'){const q=Math.min(1,a.t);t.air=1;s.air=q<.88?1:0;s.jaw=1;const b=a.from;t.pos.x=b.x+a.dir.x*a.d*q;t.pos.z=b.z+a.dir.z*a.d*q;collide(t.pos,.3);t.pos.y=lerp(b.y,height(t.pos.x,t.pos.z),q)+Math.sin(q*Math.PI)*(1.15+a.d*.05);t.v=a.d/a.T;if(a.t>=1){t.air=0;s.air=0;t.act=null;t.v=3;burst(t.pos,10,'dust',2);let hit=a.tg&&!a.tg.dead&&P.dist(a.tg)-a.tg.d.r<2.4?a.tg:nearest(2,1.2);if(hit){hurt(hit,36,P,{pounce:1});t.swing('claw',.4,0,0,{hit:true});if(hit.d.big){t.kb.addScaledVector(a.dir,-6)}else if(!hit.dead){hit.stun=1.1}}}}
    else if(a.k=='dodge'){const k=(1-a.t)*21;t.pos.x+=a.dir.x*k*dt;t.pos.z+=a.dir.z*k*dt;s.air=a.t<.6?.45:0;t.v*=.9;if(a.t>=1){t.act=null;s.air=0}}
    else if(a.k=='grab'){t.stop(dt);t.face(t.to(a.tg),12,dt);if(a.t>=1){t.act=null;if(!a.tg.dead&&!a.tg.gone&&t.dist(a.tg)<2.5)seize(a.tg)}}
    else if(a.k=='toss'){t.stop(dt);if(a.t>.47&&t.hold){sfx('scream',t.pos,1);sfx('whoosh',t.pos,.9);release(10.6+rank*.6,5.5+rank*.5);if(!calm)slow=.22}if(a.t>=1)t.act=null}
    else{t.stop(dt);if(a.t>=1)t.act=null}}
  else{const mv=l>.12;let sp=0;if(mv){const y=yawC+Math.atan2(-x,z);sprint=sprint&&stam>1&&!t.sw&&!t.tired;sp=(crouch&&!sprint?2.5:sprint?DEF.raptor.run*(1+rank*.02):l>.85?5.4:3.2)*(t.sw?.55:t.hold?.72:1);if(sprint)crouch=false;const off=Math.abs(wrapA(y-t.yaw));t.face(y,t.sw?2:sprint?4.4:7,dt);if(off>1.6&&t.v>4)sp*=.35}else t.face(t.yaw,1,dt);if(t.lock>0&&t.lockT&&!t.lockT.dead){t.lock-=dt;t.face(t.to(t.lockT),13,dt)}
    t.v=damp(t.v,sp,sp>t.v?4.2:7,dt);const run=t.v>7.5&&sprint;stam=clamp(stam+dt*(run?-11.5:crouch||!mv?24:17),0,100);if(stam<1)t.tired=1;if(stam>26)t.tired=0;s.lookY=damp(s.lookY,mv?clamp(wrapA(yawC-t.yaw),-.8,.8)*.5:clamp(wrapA(yawC-t.yaw),-1.2,1.2)*.8,5,dt);s.lookP=damp(s.lookP,(pitC-.16)*.35,4,dt)}
  s.crouch=crouch?1:0;
  // eating
  let c=null,cd=1e9;for(const e of ents)if(e!=P&&e.dead&&e.food>0){const d=P.dist(e)-e.d.r;if(d<2.3&&d<cd){cd=d;c=e}}t.meal=c;if(t.hold)s.jaw=.42;const want=(key.KeyE||inp.te)&&c&&!t.hold&&!t.act&&!t.sw&&time-lastHit>.7;
  if(want){eating=c;t.stop(dt);t.v=Math.min(t.v,1);t.face(t.to(c),6,dt);const n=Math.min(c.food,dt*(c.d.big?30:17));c.food-=n;meat+=n;hunger=Math.min(100,hunger+n*.95);t.hp=Math.min(t.max,t.hp+n*.75);const u=t.cr.u.uBlood;u.value=Math.min(1,u.value+dt*.5);t.eT=(t.eT||0)-dt;if(t.eT<0){t.eT=rr(.22,.4);sfx('eat',t.pos,.6);const h=t.head();h.addScaledVector(P.fwd(),.35);burst(h,10,'meat',1.2);burst(h,12,'blood',1.5)}if(stage==0)advance(n);if(RANKS[rank+1]&&meat>=RANKS[rank+1].m){rank++;setRank();saveGame()}s.eat=1;if(c.food<=0.01)c.food=0}else{eating=null;s.eat=0;const u=t.cr.u.uBlood;u.value=Math.max(0,u.value-dt*(t.pos.y<WATER-.2?.3:.004))}
  const ox=t.pos.x,oz=t.pos.z;if(!(t.act&&t.act.k=='pounce'))t.move(dt);if(t.act?.k=='dodge'){t.pos.y+=Math.sin(Math.min(1,t.act.t)*Math.PI)*.45}}

/* ---- main step ---- */
const pvs=V();
const later=[],after=(t,f)=>later.push([time+t,f]);
function step(dt){time+=dt;for(let i=later.length;i--;)if(time>=later[i][0])later.splice(i,1)[0][1]();if(state=='play')elapsed+=dt;
  if(state=='play'||state=='over'||state=='won'){pvs.copy(P.pos);if(!P.dead&&state!='won')player(dt);else P.stop(dt);
    for(let i=ents.length;i--;){const e=ents[i];if(e==P)continue;if(e.dead){e.body+=dt;if(e.food<=0||e.body>150){e.sink=(e.sink||0)+dt*.35;if(e.sink>1.6){W.scene.remove(e.root);e.cr.mat.dispose();e.cr.mesh.skeleton.dispose();e.gone=true;ents.splice(i,1);continue}}e.sync(dt);if(e.sink)e.root.position.y-=e.sink;continue}
      if(e.held)continue;if(e.fly){fly(e,dt);continue}const ox=e.pos.x,oz=e.pos.z;if(e.dist(P)<120||e.d.boss){think(e,dt);if(e.gone)continue;e.runSwing(dt)}else e.stop(dt);e.move(dt);
      for(const q of ents)if(q!=e&&!q.dead&&!q.held&&!q.fly&&!(q==P&&P.air)){const dx=e.pos.x-q.pos.x,dz=e.pos.z-q.pos.z,d=Math.hypot(dx,dz),m=(e.d.r+q.d.r)*(q==P?1.05:1.15);if(d<m&&d>.001){const k=(m-d)/d,w=e.d.big&&!q.d.big?.05:.5;e.pos.x+=dx*k*w;e.pos.z+=dz*k*w;if(q==P){P.pos.x-=dx*k*(1-w);P.pos.z-=dz*k*(1-w)}}}
      e.vel.set((e.pos.x-ox)/dt,0,(e.pos.z-oz)/dt);if(e.shown)e.shown=Math.max(0,e.shown-dt);if(e.d.human&&e.mode!='fight')e.cr.s.ready=damp(e.cr.s.ready||0,0,4,dt),e.back=false;e.sync(dt)}
    P.vel.set((P.pos.x-pvs.x)/dt,0,(P.pos.z-pvs.z)/dt);P.sync(dt);carry(dt);popT-=dt;if(popT<0&&state=='play'){popT=9;populate()}}
  else if(state=='title')for(const e of ents){e.cr.s.lookY=Math.sin(time*.5)*.55;e.cr.s.jaw=smooth(.7,1,Math.sin(time*.43))*.5;e.sync(dt)}
  uni.player.value.copy(P.pos);fx(dt);
  let danger=0;for(const e of ents)if(!e.dead&&e.target==P&&e.mode=='fight')danger=Math.max(danger,e.d.boss?1:.65);tension(state=='play'?danger:0);if(state=='play'&&P.hp<P.max*.28&&time-(P.hb||0)>.85){P.hb=time;sfx('heart')}}
let camP=V(),camD=5.2,camLift=0,camTilt=0;
function camera(dt){const u=post.u;if(state=='title'){uni.cut.value.x=0;titleA+=dt*.05;const h=P.head(t1),a=P.yaw+(innerWidth<innerHeight?.5:.62)+Math.sin(titleA*2)*.12,pt=innerWidth<innerHeight,d=pt?3.9:2.9;cam.position.set(h.x+Math.sin(a)*d,h.y+.12,h.z+Math.cos(a)*d);const y=height(cam.position.x,cam.position.z)+.4;if(cam.position.y<y)cam.position.y=y;const sx=pt?0:.85;t2.set(h.x+Math.cos(a)*-sx,h.y-(pt?.75:.22),h.z+Math.sin(a)*sx);cam.fov=42;cam.updateProjectionMatrix();cam.lookAt(t2);u.uDof.value=1.5;u.uFoc.value=d-.1;return}
  autoT-=dt;if(document.body.classList.contains('touch')&&autoT<0&&P.v>2)yawC=wrapA(yawC+clamp(wrapA(P.yaw-yawC),-1,1)*dt*1.3);
  // the camera keeps one distance and one lens at all times: nothing in the world or in the action may zoom it
  const z=P.size,run=smooth(6,11,P.v),tY=P.pos.y+(crouch||eating?1.5:1.75)*z;camD=damp(camD,5.2*z*(innerWidth<innerHeight?1.25:1),2,dt);camP.x=P.pos.x;camP.z=P.pos.z;camP.y=damp(camP.y||tY,tY,9,dt);
  const sh=.55*z,cx=Math.cos(yawC),sx=Math.sin(yawC),cp=Math.cos(pitC),dir=t2.set(-sx*cp,Math.sin(pitC),-cx*cp);t1.set(camP.x-cx*sh,camP.y,camP.z+sx*sh);cam.position.copy(t1).addScaledVector(dir,camD);
  // rising ground lifts the camera instead of pushing it in
  let need=Math.max(height(cam.position.x,cam.position.z)+.35,WATER+.25)-cam.position.y;for(let k=1;k<5;k++){const f=k/5,X=lerp(t1.x,cam.position.x,f),Z=lerp(t1.z,cam.position.z,f);need=Math.max(need,(height(X,Z)+.2-lerp(t1.y,cam.position.y,f))/f)}camLift=damp(camLift,Math.max(0,need),need>camLift?14:3,dt);cam.position.y=Math.max(cam.position.y+camLift,height(cam.position.x,cam.position.z)+.25);
  shk=Math.max(0,shk-dt*1.8);const q=shk*shk*.35;cam.position.x+=Math.sin(time*61)*q;cam.position.y+=Math.sin(time*73)*q;if(cam.fov!=60){cam.fov=60;cam.updateProjectionMatrix()}{const f=ents.find(e=>e.fly&&e.fly.t<2.5);camTilt=damp(camTilt,f?clamp((f.fly.c.y-P.pos.y-2)*.55,0,2.6):0,f?7:3,dt)}cam.lookAt(t1.x-dir.x*4,t1.y-dir.y*4+.12+camTilt,t1.z-dir.z*4);cam.rotation.z+=clamp(-P.turnV,-1,1)*.012*run;
  uni.cut.value.set(camD-.4*z,post.main.width,post.main.height);
  u.uDof.value=damp(u.uDof.value,0,4,dt);if(u.uDof.value<.03)u.uDof.value=0;setListener(P.pos.x,P.pos.z,yawC)}

/* ---- interface ---- */
const el={hp:$('#stats .hp i'),hp2:$('#stats .hp u'),bars:document.querySelectorAll('#stats .bar i'),rank:$('#rank b'),rk2:$('#rank span'),ot:$('#obj b'),os:$('#obj span'),comp:$('#comp'),pr:$('#prompt'),boss:$('#boss'),st:$('#stealth')},tags=[...Array(10)].map(()=>{const d=document.createElement('div');d.className='tag';d.hidden=true;d.innerHTML='<em></em><div class="bar" style="--c:var(--blood)"><i></i></div>';$('#tags').append(d);return d}),pips=[...Array(14)].map(()=>{const s=document.createElement('span');el.comp.append(s);return s}),sx=(e,v)=>e.style.transform=`scaleX(${clamp(v)})`,tx=(e,s)=>{if(e.textContent!==s)e.textContent=s};
const HINT=[[()=>P.v>1,'<b>WASD</b> to move, <b>mouse</b> to look','Left thumb moves, right thumb looks'],[()=>senseT>0,'Press <b>Q</b> to catch the scent of prey','Tap <b>Scent</b> to smell out prey'],[()=>crouch,'Press <b>C</b> to stalk low. Ferns hide you','Tap <b>Stalk</b> to go low. Ferns hide you'],[()=>P.act?.k=='pounce','<b>Right click</b> to pounce. An unseen pounce hits hardest','Tap <b>Pounce</b>. Unseen, it hits hardest'],[()=>eating,'Hold <b>E</b> beside a kill to eat','Hold <b>Eat</b> beside a kill']];
function hud(dt){const touch=document.body.classList.contains('touch');sx(el.hp,P.hp/P.max);sx(el.hp2,P.hp/P.max);sx(el.bars[1],stam/100);sx(el.bars[2],hunger/100);tx(el.rank,RANKS[rank].n);const nx=RANKS[rank+1];tx(el.rk2,nx?`${meat|0} / ${nx.m} meat`:`${meat|0} meat`);tx(el.ot,STAGE[stage].t);tx(el.os,STAGE[stage].s());
  if(capT>0&&(capT-=dt)<=0)$('#cap').classList.remove('on');
  if(noteT>0)noteT-=dt;else{const s=crouch?(P.hidden?'Hidden':'Stalking'):'';el.st.hidden=!s;tx(el.st,s)}
  let msg='';const pz=!P.hold&&!P.act&&!P.dead&&prize();if(P.hold)msg=touch?'Tap <b>Throw</b> to fling him':'Press <b>G</b> to throw him in the air';else if(pz)msg=touch?'Tap <b>Grab</b>':'Press <b>G</b> to grab him';else if(P.meal&&!eating&&!P.dead)msg=touch?`Hold <b>Eat</b>: ${P.meal.d.label}`:`Hold <b>E</b> to eat ${P.meal.d.label}`;else if(hunger<18)msg='Starving. Find meat';else if(hintI<HINT.length&&capT<=0){const h=HINT[hintI];if(h[0]())hintI++;else msg=touch?h[2]:h[1]}el.pr.hidden=!msg||state!='play';if(msg&&el.pr.innerHTML!=msg)el.pr.innerHTML=msg;
  // compass
  let i=0;const put=(a,c,t)=>{const s=pips[i++];if(!s)return;const d=wrapA(yawC-a)/1.5;s.className=c;s.style.left=50+d*50+'%';s.style.display=Math.abs(d)>1?'none':'';tx(s,t||'')};put(0,'','S');put(Math.PI/2,'','E');put(Math.PI,'','N');put(-Math.PI/2,'','W');let g=null,b=1e9;if(stage==3&&boss)g=boss;else for(const e of ents){if(e==P)continue;const ok=stage==0?(e.d.prey||e.dead&&e.food>0):stage==1?(!e.dead&&(e.type=='rival'||e.type=='dilo')):stage==2?!e.dead&&e.d.human:false;if(ok&&P.dist(e)<b){b=P.dist(e);g=e}}if(g)put(P.to(g),'m');for(const e of ents)if(!e.dead&&e.target==P)put(P.to(e),'h');for(;i<pips.length;i++)pips[i].style.display='none';
  // enemy tags
  let n=0;for(const e of ents){if(n>=tags.length)break;if(e==P||e.dead||e.d.boss)continue;const d=e.dist(P);const al=e.aw>.12&&(e.mode=='wander')&&!e.d.neutral&&d<45,hot=e.target==P&&d<40;if(!(e.shown>0||al||hot||(senseT>0&&d<60)))continue;t1.copy(e.pos);t1.y+=(e.cr.kind=='human'?2.05:e.cr.hipY*1.95)*e.size;t1.project(cam);if(t1.z>1||Math.abs(t1.x)>1||Math.abs(t1.y)>1)continue;const q=tags[n++];q.hidden=false;q.classList.toggle('hot',hot);q.style.transform=`translate(${(t1.x*.5+.5)*innerWidth}px,${(.5-t1.y*.5)*innerHeight-34}px)`;tx(q.firstChild,hot?(e.d.human||e.sw?'!':''):al?'?':senseT>0?`${d|0} m`:'');q.firstChild.style.opacity=al&&!hot?.4+.6*e.aw:1;q.lastChild.style.visibility=e.shown>0||hot?'visible':'hidden';sx(q.lastChild.firstChild,e.hp/e.max)}for(;n<tags.length;n++)tags[n].hidden=true;
  const bz=boss&&!boss.dead&&boss.dist(P)<70;el.boss.hidden=!bz;if(bz){sx(el.boss.querySelector('i'),boss.hp/boss.max);sx(el.boss.querySelector('u'),boss.hp/boss.max)}
  for(const s of document.querySelectorAll('#cds span')){const k=s.dataset.k;s.classList.toggle('off',cds[k]>0||(k=='roar'&&rank<1))}for(const s of document.querySelectorAll('#pad button')){const a=s.dataset.a;s.classList.toggle('off',cds[a]>0||(a=='roar'&&rank<1)||(a=='eat'&&!P.meal));if(a=='grab'){tx(s,P.hold?'Throw':'Grab');s.classList.toggle('off',!P.hold&&!pz)}s.classList.toggle('hot',(a=='grab'&&!!(P.hold||pz))||(a=='eat'&&!!P.meal)||(a=='crouch'&&crouch))}
  const u=post.u;u.uSc.value=damp(u.uSc.value,senseT>0?1:0,5,dt);u.uH.value=damp(u.uH.value,time-lastHit<.35&&ded?.5:P.hp<P.max*.28?.5:0,6,dt);u.uLow.value=damp(u.uLow.value,P.dead?1:0,1.5,dt)}
const PAN=['pause','dead','win'];function show(id){for(const p of PAN)$('#'+p).hidden=p!=id;$('#title').hidden=id!='title';$('#hud').hidden=!!id;$('#mini').hidden=id=='title';$('#pad').classList.toggle('on',!id);if(id&&id!='title')$('#'+id+' .go').focus({preventScroll:true})}
function pause(){if(state!='play')return;state='pause';show('pause');unlock();tension(0)}function resume(){state='play';show('');lock();last=performance.now()}
function start(save){initAudio();sfx('ui');begin(save);state='play';show('');lock();post.u.uDof.value=.8;setStage(stage,false,save?.prog||0);capT=4.6;if(prog>=STAGE[stage].n&&stage<3)advance(0)}
function mute(){setMute(!isMuted());$('#snd .w').style.display=isMuted()?'none':'';store.set('mute',isMuted())}
$('#play').onclick=()=>start();$('#cont').onclick=()=>start(store.get('save'));$('#res').onclick=resume;$('#pz').onclick=pause;$('#snd').onclick=mute;$('#again').onclick=()=>start(store.get('save'));$('#new').onclick=()=>start();$('#free').onclick=()=>{state='play';setStage(4,true);show('');lock()};
{const n=['low','medium','high'],b=$('#gfx');b.textContent=`Graphics: ${tier}`;b.onclick=()=>{store.set('gfx',n[(n.indexOf(tier)+1)%3]);location.reload()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state=='play')pause()});

/* ---- loop ---- */
let last=0,acc=0,fr=0,fT=0,slowV=1;
function frame(now){requestAnimationFrame(frame);const raw=clamp((now-last)/1000,.001,.1);last=now;if(state=='pause')return;tick(raw);
  fT+=raw;if(++fr>=50){const ms=fT/fr*1000;fr=fT=0;if(!window.__test){if(ms>24&&scale>.55){scale=Math.max(.55,scale-.12);resize()}else if(ms<13.5&&scale<1){scale=Math.min(1,scale+.06);resize()}}}}
function tick(raw){slow=Math.max(0,slow-raw);slowV=damp(slowV,slow>0?.3:1,14,raw);let dt=raw*slowV;while(dt>1e-5){const h=Math.min(dt,1/30);step(h);dt-=h}camera(raw);if(state!='title')hud(raw);W.update(raw*slowV,state=='title'?P.pos:t3.copy(P.pos).addScaledVector(t2.set(Math.sin(yawC),0,Math.cos(yawC)),Q.shadowR*.45),cam);post.render(W.scene,cam)}
(async()=>{try{resize();const bar=$('#load i');W=await buildWorld(ren,Q,p=>bar.style.width=p*100+'%');initFX();P=new Ent('raptor',SPOT.nest[0]+2.6,SPOT.nest[1]-1.6);P.yaw=.75;P.root.updateMatrixWorld(true);P.sync(.016);
  if(store.get('mute'))mute();camera(.016);bar.style.width='96%';
  // compile and upload everything up front so nothing hitches mid-hunt
  for(const n of['compy','galli','trike','rival','dilo','rex','merc','poacher']){const c=new Creature(n);c.root.position.copy(P.pos);c.root.position.y-=30;W.scene.add(c.root);for(const m of[c.mesh,c.lo]){m.visible=true;m.frustumCulled=false}c.root.userData.pre=1;await new Promise(r=>setTimeout(r,0))}ren.compile(W.scene,cam);tick(.016);W.scene.children.filter(o=>o.userData.pre).forEach(o=>W.scene.remove(o));
  bar.parentNode.hidden=true;$('#menu').hidden=false;const s=store.get('save');if(s&&(s.stage||s.meat)){$('#cont').hidden=false;$('#cont').textContent=`Continue: ${STAGE[s.stage].t}`}
  window.__g={ents,sim(n,dt=1/30){for(let i=0;i<n;i++){step(dt);if(state=='play')hud(dt)}camera(dt);for(let i=0;i<60;i++)camera(dt)},get P(){return P},get state(){return state},tick,act,key,start,setStage,hurt,cam,ren,post,W,inp,place,DEF,get info(){return ren.info.render},get s(){return{stage,meat,prog,rank,hunger,stam,crouch,kills,scale}},look(y,p){yawC=y;pitC=p},grow(m){meat=m}};
  window.__ready=1;if(!window.__test){last=performance.now();requestAnimationFrame(frame)}
}catch(e){console.error(e);$('#title p').textContent='The jungle could not load. This game needs WebGL 2: try an up-to-date Chrome, Safari, Edge or Firefox with graphics acceleration on.';$('#load').hidden=true}})();
