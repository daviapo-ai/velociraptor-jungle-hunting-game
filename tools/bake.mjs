// Sculpts every creature as a signed-distance field, meshes it, skins it and writes models.js
// Run: node tools/bake.mjs
import fs from 'fs';
const V=(x,y,z)=>[x,y,z],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),norm=a=>mul(a,1/(len(a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a,b,t)=>a+(b-a)*t,mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)],clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const hash=(x,y,z)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647-1234567);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const noise=(x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);const h=(a,b,c)=>hash(i+a,j+b,k+c);return mix(mix(mix(h(0,0,0),h(1,0,0),u),mix(h(0,1,0),h(1,1,0),u),v),mix(mix(h(0,0,1),h(1,0,1),u),mix(h(0,1,1),h(1,1,1),u),v),w)};
const hex=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];

class Sculpt{
  constructor(){this.prims=[];this.cuts=[];this.bones=[];this.bi={};this.hard=[]}
  bone(n,parent,pos){this.bi[n]=this.bones.length;this.bones.push({n,p:parent?this.bi[parent]:-1,pos});}
  cone(bone,a,b,ra,rb,o={}){this.prims.push({bone:this.bi[bone],a,ba:sub(b,a),l2:dot(sub(b,a),sub(b,a))||1e-9,ra,rb,sx:o.sx||1,k:o.k??.08,col:o.col,sm:o.sm||0});}
  ball(bone,c,r,o={}){this.cone(bone,c,add(c,[0,0,1e-5]),r,r,o)}
  d1(q,x,y,z){const ax=(x-q.a[0])/q.sx,ay=y-q.a[1],az=z-q.a[2],h=clamp((ax*q.ba[0]+ay*q.ba[1]+az*q.ba[2])/q.l2),dx=ax-h*q.ba[0],dy=ay-h*q.ba[1],dz=az-h*q.ba[2];return(Math.sqrt(dx*dx+dy*dy+dz*dz)-(q.ra+(q.rb-q.ra)*h))*Math.min(1,q.sx)}
  f(x,y,z){let d=1e3;for(const q of this.prims){const e=this.d1(q,x,y,z),h=Math.max(q.k-Math.abs(d-e),0)/q.k;d=Math.min(d,e)-h*h*q.k*.25}for(const c of this.cuts)d=Math.max(d,-c(x,y,z));if(this.disp)d+=this.disp(x,y,z);return d}
  grad(p,e=.004){const[x,y,z]=p;return[this.f(x+e,y,z)-this.f(x-e,y,z),this.f(x,y+e,z)-this.f(x,y-e,z),this.f(x,y,z+e)-this.f(x,y,z-e)].map(v=>v/(2*e))}
  march(o,d,max=2){let t=0;for(let i=0;i<400&&t<max;i++){const s=this.f(...add(o,mul(d,t)));if(s<.0006)return add(o,mul(d,t));t+=Math.max(.0006,s*.6)}return null}
  // hard parts: curved horn / claw / tooth
  horn(bone,base,dir,bend,L,r,col,o={}){const n=o.seg||6,rs=o.rings||5,v=[],c=[],m=[],f=[];let d=norm(dir),p=base;const flat=o.flat||1;
    for(let i=0;i<=rs;i++){const t=i/rs,rr=r*Math.pow(1-t,o.pow||.8)+.0004;let s=norm(cross(d,Math.abs(d[1])>.95?[0,0,1]:[0,1,0]));if(o.side)s=norm(sub(o.side,mul(d,dot(o.side,d))));const u=cross(s,d);
      for(let j=0;j<n;j++){const a=j/n*Math.PI*2;v.push(add(p,add(mul(s,Math.cos(a)*rr*flat),mul(u,Math.sin(a)*rr))));c.push(mix3(col,o.tip||col,t));m.push(o.mat??.75)}
      p=add(p,mul(d,L/rs));d=norm(add(d,mul(bend,1/rs)))}
    for(let i=0;i<rs;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n;f.push([a,b,a+n],[b,b+n,a+n])}
    this.hard.push({v,c,m,f,bone:this.bi[bone]})}
  sphere(bone,c0,r,colf,o={}){const v=[],c=[],m=[],f=[],a=o.a||18,b=o.b||12;for(let i=0;i<=b;i++)for(let j=0;j<a;j++){const t=i/b*Math.PI,s=j/a*2*Math.PI,ax=[Math.cos(t),Math.sin(t)*Math.cos(s),Math.sin(t)*Math.sin(s)];if(c0[0]<0)ax[0]*=-1;v.push(add(c0,mul(ax,r)));c.push(colf(ax));m.push(1)}
    for(let i=0;i<b;i++)for(let j=0;j<a;j++){const p=i*a+j,q=i*a+(j+1)%a;f.push([p,q,p+a],[q,q+a,p+a])}this.hard.push({v,c,m,f,bone:this.bi[bone]})}
  box(bone,c0,s,col,mat=.4){const v=[],c=[],m=[],f=[];for(let ax=0;ax<3;ax++)for(const sg of[-1,1]){const o=v.length,u=(ax+1)%3,w=(ax+2)%3;for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const p=[0,0,0];p[ax]=sg*s[ax]/2;p[u]=a*s[u]/2;p[w]=b*s[w]/2;v.push(add(c0,p));c.push(col);m.push(mat)}f.push([o,o+1,o+2],[o,o+2,o+3])}this.hard.push({v,c,m,f,bone:this.bi[bone]})}
  mesh(cell,color,fine){
    let lo=[9,9,9],hi=[-9,-9,-9];for(const q of this.prims)for(const e of[q.a,add(q.a,q.ba)])for(let i=0;i<3;i++){const r=Math.max(q.ra,q.rb)*(i?1:Math.max(1,q.sx))+cell*3;lo[i]=Math.min(lo[i],e[i]-r);hi[i]=Math.max(hi[i],e[i]+r)}
    const axis=i=>{const a=[lo[i]];while(a[a.length-1]<hi[i]){const p=a[a.length-1];a.push(p+cell*(fine?fine(i,p):1))}return a};
    const X=axis(0),Y=axis(1),Z=axis(2),nx=X.length,ny=Y.length,nz=Z.length,g=new Float32Array(nx*ny*nz),id=(i,j,k)=>i+nx*(j+ny*k);
    for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)g[id(i,j,k)]=this.f(X[i],Y[j],Z[k]);
    const vi=new Int32Array(nx*ny*nz).fill(-1),P=[],F=[];
    for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let c=0,s=[0,0,0],mask=0;for(let q=0;q<8;q++)if(g[id(i+(q&1),j+(q>>1&1),k+(q>>2))]<0)mask|=1<<q;if(!mask||mask==255)continue;
      for(let q=0;q<8;q++)for(const b of[1,2,4]){if(q&b)continue;const r=q|b;if((mask>>q&1)==(mask>>r&1))continue;const g0=g[id(i+(q&1),j+(q>>1&1),k+(q>>2))],g1=g[id(i+(r&1),j+(r>>1&1),k+(r>>2))],t=g0/(g0-g1);s[0]+=mix(X[i+(q&1)],X[i+(r&1)],t);s[1]+=mix(Y[j+(q>>1&1)],Y[j+(r>>1&1)],t);s[2]+=mix(Z[k+(q>>2)],Z[k+(r>>2)],t);c++}
      vi[id(i,j,k)]=P.length;P.push(mul(s,1/c))}
    for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const a=g[id(i,j,k)]<0;const q=(o,A,B,C,D)=>{const t=[A,B,C,D].map(e=>vi[e]);if(t.some(e=>e<0))return;o?F.push([t[0],t[1],t[2]],[t[0],t[2],t[3]]):F.push([t[0],t[2],t[1]],[t[0],t[3],t[2]])};
      if(a!=(g[id(i+1,j,k)]<0))q(a,id(i,j-1,k-1),id(i,j,k-1),id(i,j,k),id(i,j-1,k));
      if(a!=(g[id(i,j+1,k)]<0))q(a,id(i-1,j,k-1),id(i-1,j,k),id(i,j,k),id(i,j,k-1));
      if(a!=(g[id(i,j,k+1)]<0))q(a,id(i-1,j-1,k),id(i,j-1,k),id(i,j,k),id(i-1,j,k))}
    const N=[],C=[],M=[],SI=[],SW=[];
    P.forEach((p,i)=>{for(let s=0;s<2;s++){const d=this.f(...p),gr=this.grad(p),l=dot(gr,gr);if(l>.05){const st=clamp(d/l,-cell*.4,cell*.4);p=sub(p,mul(gr,st))}}P[i]=p;const n=norm(this.grad(p,cell*.35));N.push(n);
      const ds=this.prims.map(q=>this.d1(q,...p)),mn=Math.min(...ds),near=this.prims[ds.indexOf(mn)];
      const w={};this.prims.forEach((q,j)=>{const s=(q.sm||Math.max(.012,.3*Math.max(q.ra,q.rb)));const e=Math.exp(-(ds[j]-mn)/s*1.6);if(e>.02)w[q.bone]=Math.max(w[q.bone]||0,e)});
      let l=Object.entries(w).sort((a,b)=>b[1]-a[1]).slice(0,4),t=l.reduce((a,b)=>a+b[1],0);while(l.length<4)l.push([0,0]);SI.push(l.map(e=>+e[0]));SW.push(l.map(e=>e[1]/t));
      let ao=0;for(let q=1;q<=5;q++){const h=cell*2.2*q;ao+=(h-Math.max(0,this.f(...add(p,mul(n,h)))))/h/5}ao=1-.75*clamp(ao);
      const c=color(p,n,near,this.bones[l[0][0]].n);C.push(c.slice(0,3).map(v=>clamp(v*ao)));M.push(c[3]??.2)});
    for(const h of this.hard){const o=P.length;h.v.forEach((p,i)=>{P.push(p);C.push(h.c[i]);M.push(h.m[i]);N.push([0,0,0]);SI.push([h.bone,0,0,0]);SW.push([1,0,0,0])});let cen=mul(h.v.reduce(add),1/h.v.length);const vol=h.f.reduce((s,f)=>s+dot(sub(h.v[f[0]],cen),cross(sub(h.v[f[1]],cen),sub(h.v[f[2]],cen))),0);
      for(let f of h.f){if(vol<0)f=[f[0],f[2],f[1]];const n=cross(sub(h.v[f[1]],h.v[f[0]]),sub(h.v[f[2]],h.v[f[0]]));for(const e of f)N[o+e]=add(N[o+e],n);F.push(f.map(e=>e+o))}for(let i=o;i<P.length;i++)N[i]=norm(N[i])}
    return{P,N,C,M,SI,SW,F}}
}
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
function pack(s,m){const mx=Math.max(...m.P.map(p=>Math.max(...p.map(Math.abs)))),n=m.P.length;if(n>65535)throw'too many '+n;
  return{bones:s.bones.map(b=>[b.n,b.p,...b.pos.map(v=>+v.toFixed(4))]),scale:mx,p:b64(Int16Array.from(m.P.flat().map(v=>Math.round(v/mx*32767)))),n:b64(Int8Array.from(m.N.flat().map(v=>Math.round(v*127)))),c:b64(Uint8Array.from(m.C.flat().map(v=>Math.round(clamp(v)*255)))),m:b64(Uint8Array.from(m.M.map(v=>Math.round(v*255)))),i:b64(Uint8Array.from(m.SI.flat())),w:b64(Uint8Array.from(m.SW.flat().map(v=>Math.round(v*255)))),f:b64(Uint16Array.from(m.F.flat()))}}

/* ---------- theropods ---------- */
function theropod(o){const s=new Sculpt(),B=(n,p,y,z,x=0)=>s.bone(n,p,[x,y,z]);
  const sp=o.spine; // [y,z,r,sx] : pelvis, spine, chest, neck1, neck2, neck3, head
  const names=['pelvis','spine','chest','neck1','neck2','neck3','head'];names.forEach((n,i)=>B(n,i?names[i-1]:null,sp[i][0],sp[i][1]));
  const H=o.head,hy=sp[6][0],hz=sp[6][1],L=H.L,W=H.H; // skull length & height
  const hingeY=hy-W*.18,hingeZ=hz+L*.12,open=.2;
  B('jaw','head',hingeY,hingeZ);
  const tl=o.tail;tl.forEach((t,i)=>{if(i<tl.length-1)B('tail'+(i+1),i?'tail'+i:'pelvis',t[0],t[1])});
  for(const[S,sg]of[['L',1],['R',-1]]){const g=o.leg,a=o.arm,X=v=>v*sg;
    B('femur'+S,'pelvis',g.hip[1],g.hip[2],X(g.hip[0]));B('tibia'+S,'femur'+S,g.knee[1],g.knee[2],X(g.knee[0]));B('meta'+S,'tibia'+S,g.ankle[1],g.ankle[2],X(g.ankle[0]));B('toes'+S,'meta'+S,g.ball[1],g.ball[2],X(g.ball[0]));
    B('arm'+S,'chest',a.sh[1],a.sh[2],X(a.sh[0]));B('fore'+S,'arm'+S,a.el[1],a.el[2],X(a.el[0]));B('hand'+S,'fore'+S,a.wr[1],a.wr[2],X(a.wr[0]))}
  const pt=i=>[0,sp[i][0],sp[i][1]];
  for(let i=0;i<6;i++)s.cone(names[i],pt(i),pt(i+1),sp[i][2],sp[i+1][2],{sx:sp[i][3],k:.1*o.k});
  s.ball('chest',[0,sp[2][0]-sp[2][2]*.35,sp[2][1]+.02],sp[2][2]*.9,{sx:sp[2][3],k:.12*o.k}); // keel
  s.ball('spine',[0,sp[1][0]-sp[1][2]*.28,sp[1][1]],sp[1][2]*.92,{sx:sp[1][3],k:.12*o.k});
  s.cone('neck1',[0,sp[3][0]-sp[3][2]*.5,sp[3][1]+sp[3][2]*.2],[0,sp[5][0]-sp[5][2]*.6,sp[5][1]+sp[5][2]*.3],sp[3][2]*.5,sp[5][2]*.42,{k:.06*o.k}); // throat
  for(let i=0;i<tl.length-1;i++)s.cone('tail'+(i+1),[0,tl[i][0],tl[i][1]],[0,tl[i+1][0],tl[i+1][1]],tl[i][2],tl[i+1][2],{sx:.86,k:.06*o.k});
  // skull
  const hp=(x,y,z)=>[x*W,hy+y*W,hz+z*L],q=o.k;
  s.cone('head',hp(0,.06,-.02),hp(0,.1,.3),W*.46,W*.44,{sx:H.w,k:.05*q});
  s.cone('head',hp(0,.1,.28),hp(0,-.05,.95),W*.42,W*H.tip,{sx:H.w*.92,k:.05*q});
  s.cone('head',hp(0,-.1,.3),hp(0,-.18,.92),W*.3,W*H.tip*.8,{sx:H.w*1.12,k:.04*q}); // upper lip
  s.cone('head',hp(0,.1,.88),hp(0,.02,.96),W*.17,W*.14,{sx:H.w*1.1,k:.03*q});
  for(const sg of[1,-1]){s.cone('head',hp(sg*.3*H.w,.4,.12),hp(sg*.3*H.w,.36,.4),W*.1,W*.07,{k:.03*q}); // brow
    s.cone('head',hp(sg*.32*H.w,-.12,.02),hp(sg*.28*H.w,-.1,.3),W*.2,W*.14,{k:.04*q});  // cheek
    s.cone('head',hp(sg*.13*H.w,.37,.4),hp(sg*.12*H.w,.16,.9),W*.07,W*.05,{k:.03*q})} // nasal ridge
  const jl=(x,y,t)=>[x*W,hingeY-y*W-Math.sin(open)*t*L*.86,hingeZ+Math.cos(open)*t*L*.84];
  s.cone('jaw',jl(0,.16,-.06),jl(0,.12,.5),W*.24,W*.17,{sx:H.w*1.25,k:.03*q});s.cone('jaw',jl(0,.12,.5),jl(0,.07,1),W*.17,W*.12,{sx:H.w*1.15,k:.03*q});
  const curve=z=>Math.sin(clamp((z-hingeZ)/(L*.85))*Math.PI*2)*W*.035,mz=hingeZ+L*.1;
  const yu=z=>hingeY-W*.05+curve(z)-(z-hingeZ)*.03,yl=z=>hingeY-W*.03+curve(z)*.8-(z-hingeZ)*Math.tan(open);
  const mouth=(x,y,z)=>Math.max(y-yu(z),yl(z)-y,mz-z);s.cuts.push(mouth);
  for(const sg of[1,-1]){s.cuts.push((x,y,z)=>{const p=hp(sg*.2*H.w,.13,.93);return Math.hypot(x-p[0],(y-p[1])*1.4,(z-p[2])*.7)-W*.045});} // nostril
  const eyeZ=hz+L*(H.eye||.27),eyeY=hy+W*.2,er=W*(H.er||.115);
  let eyeP=null;
  if(H.crest)for(const sg of[1,-1]){s.cone('head',hp(sg*.14,.45,.25),hp(sg*.2,1.0,.3),W*.2,W*.2,{sx:.22,k:.02,col:'crest'});s.cone('head',hp(sg*.16,.35,.4),hp(sg*.19,.78,.55),W*.24,W*.1,{sx:.2,k:.02,col:'crest'})}
  eyeP=s.march([1,eyeY,eyeZ],[-1,0,0]);for(const sg of[1,-1]){const c=[sg*(eyeP[0]-er*.3),eyeY,eyeZ];s.cuts.push((x,y,z)=>Math.hypot(x-c[0],(y-c[1])*1.15,(z-c[2])*.85)-er*1.08);
    s.sphere('head',c,er,ax=>{const y=ax[1],z=ax[2],r=Math.hypot(y,z),sl=Math.abs(z)<.13*(1-Math.abs(y)*1.5);return r>.72?[.06,.05,.03]:sl?[.01,.01,.01]:mix3(hex(H.iris||0xffb020),[.35,.12,.02],ss(.3,.7,r))},{a:28,b:18})}
  // limbs
  for(const[S,sg]of[['L',1],['R',-1]]){const X=p=>[p[0]*sg,p[1],p[2]],g=o.leg,a=o.arm,r=g.r,hip=X(g.hip),kn=X(g.knee),an=X(g.ankle),ba=X(g.ball);
    s.cone('femur'+S,hip,kn,r[0],r[1],{sx:.78,k:.07*q});s.cone('femur'+S,add(hip,[sg*.01*q,-r[0]*.2,-r[0]*.55]),mix3(hip,kn,.75),r[0]*.8,r[1]*.75,{sx:.75,k:.06*q});
    s.cone('tibia'+S,kn,an,r[1]*.82,r[3],{k:.03*q});s.cone('tibia'+S,add(mix3(kn,an,.12),[0,0,-r[1]*.35]),mix3(kn,an,.62),r[1]*.72,r[3]*.9,{sx:.85,k:.04*q}); // calf
    s.cone('meta'+S,an,ba,r[3]*1.02,r[4],{k:.025*q});
    const tl=g.toe;[[-.42,.86],[0,1],[.42,.86]].forEach(([an2,l],i)=>{const d=[Math.sin(an2),0,Math.cos(an2)],m=add(ba,add(mul(d,tl*.45*l),[0,-ba[1]*.25,0])),e=add(ba,mul(d,tl*l));e[1]=g.tr*.9;
      s.cone('toes'+S,ba,m,r[4]*.8,g.tr*1.1,{k:.012*q,sm:.02*q});s.cone('toes'+S,m,e,g.tr*1.15,g.tr*.85,{k:.012*q,sm:.02*q});s.horn('toes'+S,add(e,[0,g.tr*.15,0]),add(d,[0,.1,0]),[0,-.9,0],tl*.36,g.tr*.8,[.13,.1,.08],{tip:[.04,.03,.03]})});
    if(g.sickle){const b=add(ba,[-sg*.045*q,.03*q,.02*q]),e=add(b,[-sg*.02*q,.075*q,.075*q]);s.cone('toes'+S,b,e,g.tr*1.2,g.tr*.95,{k:.01*q});s.horn('toes'+S,e,[0,.75,.65],[0,-2.1,.6],g.sickle,g.tr*1.05,[.16,.12,.09],{tip:[.03,.02,.02],rings:9,seg:8,flat:.5})}
    const sh=X(a.sh),el=X(a.el),wr=X(a.wr),ar=a.r;s.cone('arm'+S,sh,el,ar[0],ar[1],{k:.04*q});s.cone('fore'+S,el,wr,ar[1]*1.05,ar[2],{k:.02*q});
    a.f.forEach((f,i)=>{const e=add(wr,X(f)),m=add(mix3(wr,e,.5),[sg*.01*q,.02*q,.02*q]);s.cone('hand'+S,wr,m,ar[2]*.75,ar[2]*.5,{k:.01*q});s.cone('hand'+S,m,e,ar[2]*.5,ar[2]*.42,{k:.008*q});s.horn('hand'+S,e,norm(sub(e,m)),[0,-.9,-1],a.claw,ar[2]*.42,[.13,.1,.08],{tip:[.03,.02,.02]})});
    // teeth
    if(H.teeth)for(const up of[1,0])for(let i=0;i<H.teeth;i++){const t=(i+.4+up*.3)/H.teeth,z=mix(mz+L*.07,hz+L*(up?1.0:.93),t),y=up?yu(z)+W*.035:yl(z)-W*.03,p=s.march([sg*W,y,z],[-sg,0,0],W);if(!p)continue;const big=(.6+.6*Math.sin(t*Math.PI*1.0+.35))*(hash(i,up,3)*.4+.8);
      s.horn(up?'head':'jaw',add(p,[-sg*W*.05,up?W*.02:-W*.02,0]),[sg*.12,up?-1:1,up?0:.2],[0,0,-.5],W*(up?.2:.15)*big*(H.tl||1),W*.036*(H.tl||1),[.78,.72,.55],{tip:[.95,.92,.82],seg:5,rings:3,mat:.9})}}
  // tongue
  if(H.teeth)s.cone('jaw',jl(0,.0,.12),jl(0,.02,.72),W*.07,W*.05,{sx:H.w*2,k:.008,col:'mouth'});
  const spY=z=>{for(let i=0;i<6;i++)if(z<=sp[i+1][1])return z<sp[0][1]?null:mix(sp[i][0],sp[i+1][0],(z-sp[i][1])/(sp[i+1][1]-sp[i][1]));return hy};
  const tlY=z=>{for(let i=0;i<tl.length-1;i++)if(z>=tl[i+1][1])return mix(tl[i][0],tl[i+1][0],(z-tl[i][1])/(tl[i+1][1]-tl[i][1]));return tl[tl.length-1][0]};
  s.disp=(x,y,z)=>(noise(x*38/q,y*20/q,z*20/q)-.5)*.0055*q+(noise(x*14/q,y*9/q,z*16/q)-.5)*.007*q;
  const col=(p,n,near,bone)=>{const u=mix3(p,p,0).map(v=>v/q),[x,y,z]=u;
    if(near.col=='mouth')return[.62,.2,.2,.85];
    if(Math.abs(mouth(...p))<W*.03&&p[2]>mz-W*.05){const dd=Math.max(Math.abs(p[0])-W*H.w*.24,0)/(W*.2);return[...mix3([.5,.13,.13],[.2,.08,.07],clamp(dd*2)),.8]}
    if(near.col=='crest')return[...mix3(hex(0xb5301c),hex(0xe0952c),noise(x*30,y*14,z*30)),.3];
    const c=o.color,leg=/femur|tibia|meta|toes|arm|fore|hand/.test(bone),ref=p[2]<0?tlY(p[2]):(spY(p[2])??p[1]);
    let up=leg?clamp(.5+x*Math.sign(x)*0+n[0]*Math.sign(p[0])*.45+n[1]*.2):clamp(.52+n[1]*.55+((p[1]-ref)/q)*.8);
    let b=mix3(hex(c.belly),hex(c.mid),ss(.15,.5,up));b=mix3(b,hex(c.back),ss(.5,.95,up));
    const nw=noise(x*7,y*5,z*7),st=Math.sin(z*c.freq+nw*4.5+(leg?y*c.freq*1.1:-Math.abs(x)*4)+y*3),sm=ss(c.th??.25,(c.th??.25)+.35,st+ (noise(x*22,y*22,z*22)-.5)*.6);
    b=mix3(b,hex(c.stripe),sm*ss(.3,.62,up)*(c.amt??.8));
    if(/meta|toes|hand|fore/.test(bone))b=mix3(b,hex(c.foot),bone[0]=='f'?.4:.7);
    if(/head|jaw/.test(bone)){b=mix3(b,hex(c.face||c.mid),.35);const e=Math.hypot(p[1]-eyeY,(p[2]-eyeZ)*.7)/W;b=mix3(b,hex(c.stripe),.75*ss(.36,.16,e));if(c.streak){const k2=Math.abs(p[1]-eyeY-(p[2]-eyeZ)*-.18)/W;b=mix3(b,hex(c.streak),.8*ss(.12,.04,k2)*ss(.1,.2,e)*(p[2]>eyeZ?0:1))}}
    const f=.78+.44*noise(x*26,y*26,z*26);return[...b.map(v=>v*f),.2]};
  const hs=sp[5][1];const m=s.mesh(o.cell*LOD,col,(i,p)=>i==2?(p>hs?.6:p<tl[1][1]?1.9:1):i==1?(p<g0(o)?.72:p>sp[4][0]?.7:1):.8);
  return pack(s,m)}
const g0=o=>o.leg.ball[1]*2.2;
const raptorBase=()=>({k:1,cell:.0165,
  spine:[[1.16,0,.2,.8],[1.19,.34,.205,.8],[1.22,.64,.185,.82],[1.3,.88,.13,.85],[1.47,1.03,.098,.88],[1.66,1.1,.085,.9],[1.8,1.2,.08,.9]],
  tail:[[1.17,-.05,.18],[1.18,-.42,.125],[1.19,-.86,.085],[1.2,-1.32,.058],[1.21,-1.8,.036],[1.2,-2.35,.012]],
  head:{L:.52,H:.21,w:.72,tip:.24,teeth:13,eye:.27,er:.125,iris:0xffb41e},
  leg:{hip:[.13,1.1,.02],knee:[.19,.8,.3],ankle:[.17,.42,-.1],ball:[.17,.07,.1],toe:.24,tr:.025,r:[.17,.085,0,.045,.036],sickle:.15},
  arm:{sh:[.13,1.1,.74],el:[.2,.9,.62],wr:[.19,.8,.86],r:[.058,.04,.028],f:[[-.04,-.13,.08],[0,-.16,.07],[.035,-.12,.05]],claw:.075}});
const raptor=()=>theropod({...raptorBase(),color:{belly:0xc9bd8c,mid:0x7d8248,back:0x4a5a2c,stripe:0x1e2314,foot:0x595a34,face:0x7d8448,streak:0xc4481e,freq:17,th:.2,amt:.88}});
const rival=()=>{const o=raptorBase();return theropod({...o,cell:.021,head:{...o.head,iris:0xe8f03c},color:{belly:0xc7b59a,mid:0x8d5a34,back:0x5d2f20,stripe:0x170f10,foot:0x4a352a,face:0x9a5a32,streak:0x3a7f92,freq:14,th:.0,amt:.92}})};
const compy=()=>{const o=raptorBase();o.spine[4][0]=1.52;o.spine[5][0]=1.76;o.spine[6]=[1.92,1.16,.075,.9];o.spine[5][1]=1.1;o.head={...o.head,L:.42,H:.2,tip:.18,er:.17,teeth:7};o.leg.sickle=0;o.arm.claw=.05;return theropod({...o,cell:.042,color:{belly:0xe0d8a4,mid:0x86a04a,back:0x4f7a3c,stripe:0x2b4a2a,foot:0x8a8a4a,freq:22,th:.3,amt:.7}})};
const galli=()=>theropod({k:1.25,cell:.026,
  spine:[[1.62,0,.27,.78],[1.65,.42,.28,.8],[1.68,.8,.23,.8],[1.8,1.1,.125,.85],[2.12,1.3,.088,.9],[2.45,1.4,.075,.9],[2.68,1.52,.07,.9]],
  tail:[[1.64,-.05,.23],[1.64,-.5,.15],[1.62,-1,.1],[1.6,-1.5,.07],[1.58,-2,.045],[1.55,-2.6,.012]],
  head:{L:.42,H:.17,w:.72,tip:.17,teeth:0,eye:.24,er:.19,iris:0x8a4a18},
  leg:{hip:[.15,1.56,.02],knee:[.21,1.14,.36],ankle:[.18,.62,-.16],ball:[.18,.08,.1],toe:.26,tr:.03,r:[.22,.1,0,.05,.04]},
  arm:{sh:[.15,1.5,.9],el:[.22,1.2,.76],wr:[.21,1.02,1.04],r:[.06,.042,.03],f:[[-.03,-.2,.08],[0,-.22,.06],[.03,-.19,.04]],claw:.07},
  color:{belly:0xe2cfa6,mid:0xb88e58,back:0x8a5f38,stripe:0x4a2f20,foot:0x7a6248,face:0x5f86a0,freq:9,th:.45,amt:.65}});
const dilo=()=>theropod({k:1.35,cell:.024,
  spine:[[1.6,0,.27,.8],[1.64,.46,.28,.8],[1.68,.88,.25,.8],[1.8,1.2,.17,.85],[2.05,1.4,.13,.88],[2.3,1.5,.115,.9],[2.46,1.62,.11,.9]],
  tail:[[1.62,-.05,.25],[1.62,-.55,.18],[1.6,-1.15,.12],[1.58,-1.8,.08],[1.56,-2.4,.05],[1.52,-3.1,.014]],
  head:{L:.7,H:.29,w:.62,tip:.23,teeth:13,eye:.27,er:.1,crest:1,iris:0xff5a1e,tl:1.05},
  leg:{hip:[.17,1.52,.02],knee:[.25,1.1,.38],ankle:[.22,.58,-.14],ball:[.22,.09,.12],toe:.32,tr:.034,r:[.23,.115,0,.06,.05]},
  arm:{sh:[.17,1.5,1],el:[.25,1.24,.86],wr:[.24,1.1,1.14],r:[.072,.05,.035],f:[[-.04,-.17,.09],[0,-.2,.08],[.04,-.16,.05]],claw:.1},
  color:{belly:0xd8c27a,mid:0x4f7d78,back:0x27474e,stripe:0x0e1a20,foot:0x3f5450,face:0xb98a34,freq:7.5,th:.1,amt:.85}});
const rex=()=>theropod({k:2.9,cell:.05,
  spine:[[3.3,0,.74,.8],[3.35,1,.86,.82],[3.44,1.95,.78,.82],[3.76,2.6,.6,.85],[4.15,2.95,.52,.86],[4.46,3.22,.47,.86],[4.66,3.5,.45,.88]],
  tail:[[3.36,-.1,.7],[3.38,-1.1,.52],[3.36,-2.3,.3],[3.34,-3.6,.2],[3.32,-4.9,.12],[3.26,-6.4,.03]],
  head:{L:1.75,H:1.06,w:.68,tip:.32,teeth:12,eye:.3,er:.06,iris:0xffa21a,tl:1.15},
  leg:{hip:[.42,3.1,.05],knee:[.6,2.2,.85],ankle:[.52,1.15,-.25],ball:[.52,.2,.2],toe:.72,tr:.105,r:[.74,.42,0,.24,.19]},
  arm:{sh:[.42,3,2.2],el:[.52,2.62,2.12],wr:[.48,2.5,2.42],r:[.12,.085,.06],f:[[-.05,-.16,.14],[.05,-.16,.1]],claw:.13},
  color:{belly:0xb59a72,mid:0x6d5236,back:0x3c2c22,stripe:0x16100e,foot:0x3d3026,face:0x6a4a34,freq:4.6,th:.25,amt:.75}});

/* ---------- triceratops ---------- */
function trike(){const s=new Sculpt(),c={belly:0xb8a27a,mid:0x7c6f50,back:0x55503c};
  s.bone('pelvis',null,[0,1.75,-.6]);s.bone('chest','pelvis',[0,1.65,.7]);s.bone('neck','chest',[0,1.6,1.45]);s.bone('head','neck',[0,1.6,1.8]);s.bone('jaw','head',[0,1.32,1.95]);
  s.bone('tail1','pelvis',[0,1.65,-1.5]);s.bone('tail2','tail1',[0,1.4,-2.2]);s.bone('tail3','tail2',[0,1.15,-2.9]);
  for(const[S,g]of[['L',1],['R',-1]]){s.bone('bt'+S,'pelvis',[g*.5,1.55,-.75]);s.bone('bs'+S,'bt'+S,[g*.56,.9,-.55]);s.bone('bf'+S,'bs'+S,[g*.55,.25,-.75]);s.bone('ft'+S,'chest',[g*.52,1.35,.95]);s.bone('fs'+S,'ft'+S,[g*.6,.78,.8]);s.bone('ff'+S,'fs'+S,[g*.55,.22,.95])}
  s.cone('pelvis',[0,1.72,-.8],[0,1.72,.1],.72,.86,{k:.2});s.cone('chest',[0,1.68,.1],[0,1.58,1],.86,.6,{k:.2});s.ball('pelvis',[0,1.35,-.1],.75,{k:.25});
  s.cone('neck',[0,1.58,1.1],[0,1.6,1.8],.5,.42,{k:.2});s.cone('tail1',[0,1.68,-1.2],[0,1.4,-2.2],.55,.3,{k:.2});s.cone('tail2',[0,1.4,-2.2],[0,1.15,-2.9],.3,.17,{k:.1});s.cone('tail3',[0,1.15,-2.9],[0,.95,-3.6],.17,.04,{k:.1});
  s.cone('head',[0,1.62,1.85],[0,1.42,2.45],.36,.25,{sx:.85,k:.1});s.cone('head',[0,1.4,2.4],[0,1.22,2.82],.23,.09,{sx:.6,k:.08,col:'beak'});s.cone('jaw',[0,1.25,2],[0,1.08,2.62],.17,.08,{sx:.8,k:.03});
  for(const g of[1,-1]){s.ball('head',[g*.3,1.42,2.05],.16,{k:.1});s.ball('head',[g*.24,1.78,2.12],.13,{k:.08})}
  // frill: ring of flattened balls leaning back
  s.frill=1;const fr=(x,y,z)=>{const dy=y-1.95,dz=z-1.62,u=dy*.86-dz*.5,w=dy*.5+dz*.86;const r=Math.hypot(x*.9,u-.28);const th=w-r*r*.18+.02;return Math.max(r-.82-.028*Math.cos(Math.atan2(x,u-.28)*18),Math.abs(th)-.055)};
  s.prims.push({bone:s.bi.head,fr,k:.12,col:'frill',ra:.25,rb:.25,a:[0,2.2,1.4],ba:[0,.7,-.5],l2:1,sx:3.4});const od=s.d1.bind(s);s.d1=(q,x,y,z)=>q.fr?q.fr(x,y,z):od(q,x,y,z);
  for(const g of[1,-1])for(const[S]of[g>0?'L':'R']){const J=n=>s.bones[s.bi[n+S]].pos;
    s.cone('bt'+S,J('bt'),J('bs'),.44,.26,{sx:.8,k:.15});s.cone('bs'+S,J('bs'),J('bf'),.25,.19,{k:.06});s.cone('bf'+S,J('bf'),[g*.55,.12,-.68],.2,.22,{k:.05});
    s.cone('ft'+S,J('ft'),J('fs'),.33,.21,{sx:.85,k:.14});s.cone('fs'+S,J('fs'),J('ff'),.2,.16,{k:.06});s.cone('ff'+S,J('ff'),[g*.55,.11,1.02],.17,.19,{k:.05});
    for(let i=-1;i<=1;i++){s.horn('bf'+S,[g*.55+i*.12,.1,-.55+(i?-.03:0)],[i*.3,-.2,1],[0,-.5,0],.16,.075,[.25,.21,.16]);s.horn('ff'+S,[g*.55+i*.11,.09,1.13+(i?-.03:0)],[i*.3,-.2,1],[0,-.5,0],.14,.065,[.25,.21,.16])}
    s.horn('head',[g*.24,1.82,2.1],[g*.18,.6,.9],[0,.35,.35],1.05,.11,[.45,.38,.26],{tip:[.85,.8,.65],seg:12,rings:9});
    const e=[g*.315,1.6,2.16];s.sphere('head',e,.05,ax=>Math.hypot(ax[1],ax[2])<.45?[.02,.01,.01]:[.35,.2,.08]);}
  s.horn('head',[0,1.52,2.52],[0,.9,.45],[0,.2,.5],.28,.085,[.45,.38,.26],{tip:[.8,.74,.6],seg:10});
  s.disp=(x,y,z)=>(noise(x*9,y*9,z*7)-.5)*.028+(noise(x*22,y*13,z*22)-.5)*.02;
  const col=(p,n,near)=>{const up=clamp(.5+n[1]*.5+(p[1]-1.7)*.25);let b=mix3(hex(c.belly),hex(c.mid),ss(.1,.5,up));b=mix3(b,hex(c.back),ss(.5,.95,up));b=mix3(b,hex(0x2e2c22),.6*ss(.5,.7,noise(p[0]*3,p[1]*3,p[2]*3)));
    if(near.fr){const r=Math.hypot(p[0]*.9,(p[1]-1.95)*.86-(p[2]-1.62)*.5-.28);b=mix3(b,hex(0xa8472c),.75*ss(.2,.06,Math.abs(r-.55)));b=mix3(b,hex(0xd9b46a),.6*ss(.72,.8,r))}if(near.col=='beak')b=hex(0x3a3226);
    const f=.75+.5*noise(p[0]*11,p[1]*11,p[2]*11);return[...b.map(v=>v*f),.18]};
  return pack(s,s.mesh(.05*LOD,col,(i,p)=>i==2&&p>1.7?.75:1))}

/* ---------- humans ---------- */
function human(o){const s=new Sculpt();
  s.bone('pelvis',null,[0,.96,0]);s.bone('spine','pelvis',[0,1.1,0]);s.bone('chest','spine',[0,1.28,0]);s.bone('neck','chest',[0,1.5,0]);s.bone('head','neck',[0,1.6,.02]);
  for(const[S,g]of[['L',1],['R',-1]]){s.bone('femur'+S,'pelvis',[g*.1,.92,0]);s.bone('tibia'+S,'femur'+S,[g*.115,.51,.02]);s.bone('foot'+S,'tibia'+S,[g*.12,.1,-.02]);s.bone('arm'+S,'chest',[g*.19,1.42,-.01])}
  s.bone('gun','chest',[-.08,1.36,.1]);
  const sh='shirt',pa='pants',ve='vest';
  s.cone('pelvis',[0,.93,0],[0,1.02,0],.135,.13,{sx:1.2,k:.05,col:pa});s.cone('spine',[0,1.03,0],[0,1.2,.005],.125,.135,{sx:1.2,k:.05,col:sh});s.cone('chest',[0,1.22,.005],[0,1.4,0],.145,.13,{sx:1.32,k:.06,col:sh});
  s.cone('chest',[0,1.17,.012],[0,1.37,.012],.158,.142,{sx:1.16,k:.012,col:ve});
  s.cone('chest',[-.1,1.45,-.01],[.1,1.45,-.01],.065,.065,{k:.05,col:sh});s.cone('neck',[0,1.46,0],[0,1.58,.015],.06,.055,{k:.03,col:'skin'});
  s.cone('head',[0,1.69,-.005],[0,1.63,.03],.1,.075,{sx:.86,k:.03,col:'skin'});s.cone('head',[0,1.575,.06],[0,1.6,.04],.036,.05,{k:.04,col:'skin'});s.cone('head',[0,1.665,.1],[0,1.635,.122],.011,.017,{k:.015,col:'skin'});
  for(const g of[1,-1]){s.ball('head',[g*.088,1.645,0],.022,{sx:.5,k:.01,col:'skin'});s.cone('head',[g*.016,1.682,.096],[g*.05,1.68,.081],.0135,.012,{k:.012,col:'hair'});s.cone('head',[g*.012,1.601,.103],[g*.024,1.6,.096],.009,.007,{k:.008,col:'lip'});s.sphere('head',[g*.034,1.662,.0755],.0145,a=>a[2]>.72?[.05,.03,.02]:[.5,.46,.42],{a:14,b:10})}
  if(o.helmet){s.cone('head',[0,1.738,-.014],[0,1.742,.006],.111,.109,{sx:.95,k:.008,col:'hat'});s.cone('head',[0,1.7,-.05],[0,1.66,-.055],.1,.08,{sx:1,k:.02,col:'hat'});s.box('head',[0,1.762,.112],[.05,.035,.03],[.05,.05,.05])}
  else{s.cone('head',[0,1.75,-.008],[0,1.765,-.008],.108,.095,{sx:.95,k:.01,col:'hat'});s.prims.push({bone:s.bi.head,brim:1,k:.012,col:'hat',ra:.17,rb:.17,a:[0,1.73,0],ba:[0,.001,0],l2:1,sx:1});const od=s.d1.bind(s);s.d1=(q,x,y,z)=>q.brim?Math.max(Math.hypot(x,z)-.185,Math.abs(y-1.722-Math.abs(x)*.16+Math.hypot(x,z)*.12)-.0085):od(q,x,y,z)}
  for(const[S,g]of[['L',1],['R',-1]]){
    s.cone('femur'+S,[g*.095,.9,0],[g*.112,.54,.015],.094,.066,{k:.03,col:pa});s.cone('tibia'+S,[g*.114,.51,.015],[g*.12,.24,-.01],.064,.05,{k:.03,col:pa});s.ball('tibia'+S,[g*.114,.5,.05],.045,{k:.015,col:'pad'});
    s.cone('tibia'+S,[g*.12,.27,-.012],[g*.12,.1,-.015],.053,.047,{k:.012,col:'boot'});s.cone('foot'+S,[g*.12,.05,-.035],[g*.13,.042,.13],.047,.042,{k:.02,col:'boot'});
    s.box('femur'+S,[g*.2,.74,.0],[.05,.13,.09],hex(o.vest).map(v=>v*.8),.25)}
  const hR=[-.085,1.29,.2],eR=[-.3,1.19,-.01],hL=[-.05,1.325,.47],eL=[.2,1.16,.23];
  for(const[S,g,e,h]of[['L',1,eL,hL],['R',-1,eR,hR]]){const a=[g*.185,1.425,-.01];s.cone('arm'+S,a,e,.063,.047,{k:.03,col:sh});s.cone('arm'+S,e,mix3(e,h,.8),.047,.034,{k:.012,col:o.sleeve?'skin':sh});s.cone('arm'+S,mix3(e,h,.82),h,.034,.037,{k:.015,col:'glove'});s.cone('arm'+S,h,add(h,[g*-.03,.03,.01]),.026,.018,{k:.012,col:'glove'})}
  for(let i=-1;i<=1;i++)s.box('chest',[i*.085,1.2,.178-Math.abs(i)*.012],[.07,.1,.05],hex(o.vest).map(v=>v*.85),.25);s.box('chest',[0,1.3,-.2],[.27,.34,.12],hex(o.vest).map(v=>v*.7),.2);s.box('chest',[0,1.49,-.2],[.3,.09,.09],hex(o.roll||0x4a4630),.15);s.box('pelvis',[0,.985,0],[.315,.045,.262],[.1,.08,.06],.3);
  const m=[.055,.058,.06],w=o.wood?hex(0x4a2e18):[.07,.075,.07];s.box('gun',[-.075,1.365,.22],[.038,.07,.26],m,.7);s.box('gun',[-.075,1.355,.02],[.034,.09,.2],w,.4);s.box('gun',[-.075,1.36,.45],[.042,.052,.22],w,.4);s.box('gun',[-.075,1.372,.7],[.018,.018,.34],m,.8);s.box('gun',[-.075,1.372,.88],[.028,.028,.07],m,.8);s.box('gun',[-.075,1.29,.27],[.028,.13,.055],m,.6);s.box('gun',[-.075,1.43,.24],[.028,.035,.14],m,.7);s.box('gun',[-.075,1.29,.15],[.028,.09,.04],m,.6);
  const pal={skin:o.skin,shirt:o.shirt,pants:o.pants,vest:o.vest,boot:0x2a2018,hat:o.hat,glove:0x2a2a24,hair:0x2a1a10,lip:o.skin-0x140f0c,pad:0x26261f};
  s.disp=(x,y,z)=>y<1.5?(noise(x*30,y*17,z*30)-.5)*.011:0;
  return pack(s,s.mesh(.0135*LOD,(p,n,near)=>{let b=hex(pal[near.col]);if(/shirt|pants|hat/.test(near.col)&&o.camo){const q=noise(p[0]*13+5,p[1]*11,p[2]*13),r=noise(p[0]*17,p[1]*15+9,p[2]*17+4);if(q>.58)b=mix3(b,hex(o.camo[0]),.85);if(r>.62)b=mix3(b,hex(o.camo[1]),.85)}const f=.85+.3*noise(p[0]*45,p[1]*45,p[2]*45);return[...b.map(v=>v*f),near.col=='skin'?.35:near.col=='boot'?.45:.12]},(i,p)=>i==1&&p>1.5?.62:1))}
const merc=()=>human({helmet:1,skin:0xb98663,shirt:0x5a5c42,pants:0x55573e,vest:0x33362a,hat:0x474a34,camo:[0x2c3220,0x7a6d4a]});
const poacher=()=>human({sleeve:1,wood:1,skin:0xa8714c,shirt:0x8c7648,pants:0x5a4a34,vest:0x54402a,hat:0x7a6236,roll:0x7a3a26});

/* ---------- river crocodile ---------- */
function croc(){const s=new Sculpt(),hy=.46,hz=1.75,op=.16;
  s.bone('pelvis',null,[0,.55,-.6]);s.bone('chest','pelvis',[0,.55,.5]);s.bone('neck','chest',[0,.55,1.2]);s.bone('head','neck',[0,.56,1.6]);s.bone('jaw','head',[0,hy,hz]);
  const tz=[-1.15,-1.85,-2.55,-3.3,-4.05,-4.9],tr=[.36,.29,.22,.16,.1,.03];for(let i=0;i<5;i++)s.bone('tail'+(i+1),i?'tail'+i:'pelvis',[0,.5-.03*i,tz[i]]);
  for(const[S,g]of[['L',1],['R',-1]]){s.bone('bu'+S,'pelvis',[g*.36,.46,-.75]);s.bone('bl'+S,'bu'+S,[g*.78,.4,-.62]);s.bone('fu'+S,'chest',[g*.36,.44,.85]);s.bone('fl'+S,'fu'+S,[g*.72,.36,.75])}
  s.cone('pelvis',[0,.52,-1.1],[0,.55,.1],.36,.44,{sx:1.25,k:.1});s.cone('chest',[0,.55,.1],[0,.53,1.1],.44,.33,{sx:1.22,k:.1});s.cone('neck',[0,.53,1.1],[0,.56,1.7],.32,.23,{sx:1.2,k:.1});
  for(let i=0;i<5;i++)s.cone('tail'+(i+1),[0,.5-.03*i,tz[i]],[0,.47-.03*i,tz[i+1]],tr[i],tr[i+1],{sx:i<2?1:.72,k:.05});
  s.cone('head',[0,.62,1.65],[0,.57,2.12],.2,.16,{sx:1.25,k:.06});s.cone('head',[0,.545,2.1],[0,.525,2.95],.115,.075,{sx:1.5,k:.06});s.ball('head',[0,.55,2.98],.1,{sx:1.35,k:.04});
  s.cone('jaw',[0,.38,1.7],[0,.33,2.2],.13,.085,{sx:1.5,k:.05});s.cone('jaw',[0,.33,2.2],[0,.215,2.98],.08,.055,{sx:1.7,k:.03});
  const yu=z=>hy+.018*Math.sin(z*11),yl=z=>hy-(z-hz)*Math.tan(op)+.012*Math.sin(z*11),mouth=(x,y,z)=>Math.max(y-yu(z),yl(z)-y,hz+.02-z);s.cuts.push(mouth);
  for(const g of[1,-1]){s.ball('head',[g*.15,.8,1.93],.075,{k:.05});s.sphere('head',[g*.19,.81,1.95],.045,a=>Math.abs(a[2])<.18?[.01,.01,.01]:[.75,.6,.12],{a:18,b:12});s.ball('head',[g*.05,.64,3.02],.035,{k:.03});const S=g>0?'L':'R';
    s.cone('bu'+S,[g*.3,.46,-.75],[g*.78,.38,-.62],.2,.12,{k:.08});s.cone('bl'+S,[g*.78,.38,-.62],[g*.86,.08,-.78],.11,.075,{k:.04});s.cone('fu'+S,[g*.3,.44,.85],[g*.72,.34,.76],.16,.1,{k:.08});s.cone('fl'+S,[g*.72,.34,.76],[g*.8,.08,.92],.095,.065,{k:.04});
    for(let i=-1;i<=1;i++){for(const[b,x,z]of[['bl',.86,-.78],['fl',.8,.92]]){const e=[g*(x+i*.09),.045,z+.24-Math.abs(i)*.03];s.cone(b+S,[g*x,.07,z],e,.055,.035,{k:.015});s.horn(b+S,e,[i*.2*g,-.1,1],[0,-.5,0],.1,.03,[.12,.1,.07])}}
    for(let i=0;i<17;i++){const z=1.95+i*.063;for(const up of[1,0]){const p=s.march([g*.6,up?yu(z)+.02:yl(z)-.02,z+up*.03],[-g,0,0],.8);if(p)s.horn(up?'head':'jaw',add(p,[-g*.012,up?.01:-.01,0]),[g*.15,up?-1:1,0],[0,0,0],.075+.05*hash(i,up,1),.018,[.75,.7,.55],{seg:5,rings:2,mat:.9})}}}
  for(let i=0;i<26;i++){const z=1.05-i*.225,b=z>0?'chest':z>-1.15?'pelvis':'tail'+(1+tz.findIndex((v,j)=>z<=v&&z>tz[j+1]));for(const x of z>-2.5?[-.3,-.11,.11,.3]:[-.06,.06]){const p=s.march([x*(z<-1.5?.7:1),1.4,z],[0,-1,0],1.5);if(p)s.horn(b,add(p,[0,-.02,0]),[x*.5,1,-.35],[0,0,-.4],z<-1.2?.15:.1,.055,[.17,.17,.1],{seg:5,rings:2,flat:.45,mat:.35})}}
  s.disp=(x,y,z)=>(noise(x*19,y*19,z*15)-.5)*.022;
  return pack(s,s.mesh(.034*LOD,(p,n,near)=>{if(Math.abs(mouth(...p))<.012&&p[2]>hz)return[.55,.3,.24,.7];const up=clamp(.5+n[1]*.55+(p[1]-.5)*.5);let b=mix3(hex(0xb8ab78),hex(0x5d6038),ss(.2,.5,up));b=mix3(b,hex(0x363a22),ss(.5,.9,up));b=mix3(b,hex(0x1c1f13),.7*ss(.1,.5,Math.sin(p[2]*5.5+noise(p[0]*4,p[1]*4,p[2]*4)*3))*ss(.35,.6,up));const f=.75+.5*noise(p[0]*16,p[1]*16,p[2]*16);return[...b.map(v=>v*f),.32]},(i,p)=>i==2&&p>1.6?.62:1))}

/* ---------- pteranodon ---------- */
function ptera(){const s=new Sculpt();s.bone('pelvis',null,[0,0,-.2]);s.bone('chest','pelvis',[0,.02,.12]);s.bone('neck1','chest',[0,.07,.42]);s.bone('head','neck1',[0,.26,.82]);s.bone('jaw','head',[0,.2,.92]);
  for(const[S,g]of[['L',1],['R',-1]]){s.bone('w1'+S,'chest',[g*.14,.08,.2]);s.bone('w2'+S,'w1'+S,[g*.85,.1,.36]);s.bone('w3'+S,'w2'+S,[g*1.6,.08,.56])}
  s.cone('pelvis',[0,-.01,-.42],[0,0,-.02],.09,.17,{k:.06});s.cone('chest',[0,0,-.02],[0,.04,.34],.18,.15,{k:.06});s.cone('neck1',[0,.05,.34],[0,.25,.8],.1,.065,{k:.06});s.cone('pelvis',[0,0,-.4],[0,.02,-.68],.05,.015,{k:.03});
  s.cone('head',[0,.27,.8],[0,.25,1.08],.095,.065,{sx:.8,k:.05});s.cone('head',[0,.255,1.05],[0,.17,1.95],.055,.014,{sx:.65,k:.03,col:'beak'});s.cone('head',[0,.32,.84],[0,.62,.2],.075,.02,{sx:.34,k:.04,col:'crest'});s.cone('jaw',[0,.185,.92],[0,.085,1.8],.034,.012,{sx:.75,k:.006,col:'beak'});
  const lead=x=>x<.85?mix(.2,.36,x/.85):x<1.6?mix(.36,.56,(x-.85)/.75):mix(.56,-.3,Math.pow((x-1.6)/1.85,1.15)),trail=x=>mix(-.56,-.32,x/3.45)+.2*Math.sin(clamp(x/3.45)*Math.PI);
  const od=s.d1.bind(s);s.d1=(q,x,y,z)=>q.fr?q.fr(x,y,z):od(q,x,y,z);
  for(const[S,g]of[['L',1],['R',-1]]){s.cone('w1'+S,[g*.1,.07,.2],[g*.85,.1,.36],.068,.05,{k:.03});s.cone('w2'+S,[g*.85,.1,.36],[g*1.6,.08,.56],.048,.04,{k:.02});s.cone('w3'+S,[g*1.6,.08,.56],[g*2.5,.06,.2],.036,.028,{k:.015});s.cone('w3'+S,[g*2.5,.06,.2],[g*3.45,.03,-.32],.028,.013,{k:.015});
    for(let i=-1;i<=1;i++)s.horn('w2'+S,[g*1.6,.06,.58],[g*.2+i*.4,-.4,1],[0,-.9,0],.14,.018,[.15,.12,.1]);
    [['w1',0,.85],['w2',.85,1.6],['w3',1.6,3.45]].forEach(([b,x0,x1])=>s.prims.push({bone:s.bi[b+S],col:'web',k:.02,ra:.36,rb:.36,sx:1,l2:1,a:[g*x0,.06,-.3],ba:[g*(x1-x0),0,.5],fr:(X,y,z)=>{const x=X*g,c=clamp(x,x0,x1);return Math.max(x0-x,x-x1,z-lead(c),trail(c)-z,Math.abs(y-.07-.03*Math.sin(c*2))-.017)}}));
    s.cone('pelvis',[g*.08,-.03,-.32],[g*.17,-.07,-.62],.055,.03,{k:.03});s.cone('pelvis',[g*.17,-.07,-.62],[g*.19,-.05,-.95],.028,.016,{k:.02});for(let i=-1;i<=1;i++)s.horn('pelvis',[g*.19,-.05,-.95],[i*.4,-.1,-1],[0,-.6,0],.13,.013,[.2,.15,.1]);
    s.sphere('head',[g*.064,.3,.93],.026,a=>Math.hypot(a[1],a[2])<.5?[.02,.01,.01]:[.85,.35,.08],{a:14,b:10})}
  return pack(s,s.mesh(.03*LOD,(p,n,near)=>{const q=noise(p[0]*9,p[1]*9,p[2]*9);if(near.col=='crest')return[...mix3(hex(0xc8452a),hex(0xe8b04a),ss(.3,.6,p[1])),.3];if(near.col=='beak')return[...mix3(hex(0xc99a52),hex(0x3a2a20),ss(1.2,1.9,p[2])),.5];
    if(near.col=='web'){const v=Math.abs(p[0]);let b=mix3(hex(0x8a5a44),hex(0x4a2f2a),ss(.4,3.2,v));b=mix3(b,hex(0x2a1c1c),.6*ss(.6,.95,Math.sin(v*17+p[2]*5)));return[...b.map(e=>e*(.8+.4*q)),.35]}
    const b=mix3(hex(0xd6c4a4),hex(0x6a4c40),ss(.35,.7,.5+n[1]*.5));return[...b.map(e=>e*(.8+.4*q)),.2]},(i,p)=>i==1?.55:i==2&&p>.75?.7:1))}
let LOD=1;const only=process.argv[2]?.split(',');
const all={raptor,rival,compy,galli,dilo,rex,trike,merc,poacher,croc,ptera},out={};
if(only){for(const n of only){const t=Date.now();LOD=1;const hi=all[n]();LOD=n=='compy'?1.5:2.1;const lo=all[n]();fs.writeFileSync(`${process.env.OUT}/${n}.json`,JSON.stringify([hi,lo]));console.log(n,Buffer.from(hi.m,'base64').length,'/',Buffer.from(lo.m,'base64').length,'verts',Date.now()-t,'ms')}}
else{ // one process per creature, 4 at a time
  const{spawn}=await import('child_process'),os=await import('os'),path=await import('path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bake-')),me=new URL(import.meta.url).pathname,q=Object.keys(all);
  await Promise.all([0,1,2,3].map(async()=>{while(q.length){const n=q.shift();await new Promise((r,j)=>spawn(process.execPath,[me,n],{stdio:'inherit',env:{...process.env,OUT:dir}}).on('exit',c=>c?j(Error(n)):r()))}}));
  for(const n of Object.keys(all)){const[h,l]=JSON.parse(fs.readFileSync(path.join(dir,n+'.json')));out[n]=h;out[n+'_lo']=l}
  fs.rmSync(dir,{recursive:true});
  fs.writeFileSync(new URL('../models.js',import.meta.url),'// Generated by tools/bake.mjs: sculpted, skinned creature meshes\nexport default '+JSON.stringify(out).replace(/("\w+":\{"bones")/g,'\n$1')+';\n');
}
