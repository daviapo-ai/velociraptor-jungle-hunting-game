// Every sound is synthesised here: no samples
let A,master,noiseB,dist,verb,amb,drum,listener={x:0,z:0,yaw:0},muted=false;const R=Math.random;
export function initAudio(){if(A){A.resume();return}try{A=new(window.AudioContext||window.webkitAudioContext)()}catch{return}
  master=A.createGain();master.gain.value=muted?0:.8;const cp=A.createDynamicsCompressor();cp.threshold.value=-14;cp.ratio.value=5;master.connect(cp).connect(A.destination);
  noiseB=A.createBuffer(1,A.sampleRate*3,A.sampleRate);const d=noiseB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=R()*2-1;
  dist=x=>{const w=A.createWaveShaper(),c=new Float32Array(1024);for(let i=0;i<1024;i++){const v=i/512-1;c[i]=Math.tanh(v*x)}w.curve=c;return w};
  const ir=A.createBuffer(2,A.sampleRate*1.8,A.sampleRate);for(let c=0;c<2;c++){const q=ir.getChannelData(c);for(let i=0;i<q.length;i++)q[i]=(R()*2-1)*Math.pow(1-i/q.length,3.2)}verb=A.createConvolver();verb.buffer=ir;const vg=A.createGain();vg.gain.value=.33;verb.connect(vg).connect(master);
  amb=A.createGain();amb.gain.value=.5;amb.connect(master);
  const loop=(f,q,g,type='bandpass',lf=.1,ld=.4)=>{const s=A.createBufferSource();s.buffer=noiseB;s.loop=true;s.playbackRate.value=.8+R()*.4;const b=A.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const v=A.createGain();v.gain.value=g;const o=A.createOscillator(),og=A.createGain();o.frequency.value=lf;og.gain.value=g*ld;o.connect(og).connect(v.gain);o.start();s.connect(b).connect(v).connect(amb);s.start()};
  loop(320,.5,.10,'lowpass',.07);loop(5200,9,.05,'bandpass',.23,.8);loop(6900,14,.045,'bandpass',7,.95);loop(4100,16,.04,'bandpass',11,.95);loop(900,.7,.018);
  const bird=()=>{if(A.state=='running'){const t=A.currentTime,p=A.createStereoPanner(),g=A.createGain();p.pan.value=R()*2-1;g.gain.value=.018+R()*.03;g.connect(p);p.connect(amb);p.connect(verb);const k=R()*4|0,n=2+R()*6|0,f=1300+R()*2200;for(let i=0;i<n;i++){const o=A.createOscillator(),e=A.createGain(),s=t+i*(k==1?.09:.17);o.frequency.setValueAtTime(f*(k==2?1-.05*i:1),s);o.frequency.exponentialRampToValueAtTime(f*(k==0?1.6:k==3?.55:1.15),s+.1);e.gain.setValueAtTime(0,s);e.gain.linearRampToValueAtTime(1,s+.02);e.gain.exponentialRampToValueAtTime(.001,s+.14);o.connect(e).connect(g);o.start(s);o.stop(s+.2)}}setTimeout(bird,700+R()*3800)};bird();
  // weather and engine loops, silent until needed
  const bed=(type,f,q,rate)=>{const n=A.createBufferSource();n.buffer=noiseB;n.loop=true;n.playbackRate.value=rate;const b=A.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const g=A.createGain();g.gain.value=0;n.connect(b).connect(g).connect(master);n.start();return g};
  rainG=[bed('highpass',2600,.4,1),bed('bandpass',620,.5,.7)];
  engG=A.createGain();engG.gain.value=0;{const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=420;const d=dist(4);engO=[1,1.51,.5].map(k=>{const o=A.createOscillator();o.type='sawtooth';o.frequency.value=48*k;o.k=k;o.connect(d);o.start();return o});d.connect(f).connect(engG).connect(master)}
  // score: low strings that follow the danger, a pulse of drums, and a rising figure in the worst fights
  drum=A.createGain();drum.gain.value=0;drum.connect(master);pad=A.createGain();pad.gain.value=.05;const pf=A.createBiquadFilter();pf.type='lowpass';pf.frequency.value=340;pf.connect(pad);pad.connect(master);pad.connect(verb);
  const vo=[0,1,2,3].map(i=>{const g=A.createGain();g.gain.value=.2;const os=[-6,7].map(c=>{const o=A.createOscillator();o.type='sawtooth';o.detune.value=c;o.frequency.value=55;o.connect(g);o.start();return o});g.connect(pf);return os});
  const CH=[[38,45,53,57],[34,46,53,58],[36,43,51,55],[33,45,49,52]],hz=m=>440*Math.pow(2,(m-69)/12);let b=0,ch=0;
  setInterval(()=>{if(A.state!='running')return;const t=A.currentTime+.03,st=b++%16;if(b%64==1){ch=(ch+1)%4;vo.forEach((os,i)=>os.forEach(o=>o.frequency.setTargetAtTime(hz(CH[ch][i]),t,.5)))}pf.frequency.setTargetAtTime(300+tn*900,t,1);if(tn<.05)return;
    const pat=(tn>.9?[1,0,.6,.4,.8,0,.7,.5,1,.4,.6,0,.9,.6,.8,.8]:[1,0,0,.5,0,.7,0,.4,.9,0,.5,0,.8,0,.6,.6])[st];if(pat){const o=A.createOscillator(),g=A.createGain();o.frequency.setValueAtTime(st==0?92:118+20*(b%3),t);o.frequency.exponentialRampToValueAtTime(42,t+.2);g.gain.setValueAtTime(pat*.6,t);g.gain.exponentialRampToValueAtTime(.001,t+.34);o.connect(g).connect(drum);g.connect(verb);o.start(t);o.stop(t+.4)}
    if(tn>.5&&(tn>.9||st%2==0)){const n=CH[ch][[0,2,1,3,2,1,3,2][b%8]]+24,o=A.createOscillator(),g=A.createGain(),f=A.createBiquadFilter();o.type='sawtooth';o.frequency.value=hz(n);f.type='lowpass';f.frequency.value=900+900*tn;g.gain.setValueAtTime(.11*tn,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);o.connect(f).connect(g).connect(drum);g.connect(verb);o.start(t);o.stop(t+.2)}
    if(tn>.9&&st==0){const o=A.createOscillator(),g=A.createGain(),f=A.createBiquadFilter();o.type='sawtooth';o.frequency.value=hz(CH[ch][0]);f.type='lowpass';f.frequency.setValueAtTime(900,t);f.frequency.exponentialRampToValueAtTime(160,t+.9);g.gain.setValueAtTime(.4,t);g.gain.exponentialRampToValueAtTime(.001,t+1);o.connect(f).connect(g).connect(drum);o.start(t);o.stop(t+1.1)}},132)}
let rainG,engG,engO,pad;
export const rainLevel=v=>{if(A){rainG[0].gain.setTargetAtTime(v*.10,A.currentTime,.6);rainG[1].gain.setTargetAtTime(v*.16,A.currentTime,.6)}};
export const engine=(v,sp)=>{if(A){engG.gain.setTargetAtTime(v*.4,A.currentTime,.15);for(const o of engO)o.frequency.setTargetAtTime((42+sp*6)*o.k,A.currentTime,.12)}};
export const setMute=m=>{muted=m;if(master)master.gain.value=m?0:.8};export const isMuted=()=>muted;
export const setListener=(x,z,yaw)=>{listener.x=x;listener.z=z;listener.yaw=yaw};
let tn=0;export const tension=v=>{if(A&&Math.abs(v-tn)>.05){tn=v;drum.gain.setTargetAtTime(v*.55,A.currentTime,.8);pad.gain.setTargetAtTime(.05+v*.11,A.currentTime,1.4)}};
function out(pos,vol){const g=A.createGain();let v=vol,p=0;if(pos){const dx=pos.x-listener.x,dz=pos.z-listener.z,d=Math.hypot(dx,dz);v*=1/(1+Math.pow(d/13,1.5));p=-Math.sin(Math.atan2(dx,dz)-listener.yaw)*Math.min(1,d/5)}if(v<.004)return null;g.gain.value=v;const s=A.createStereoPanner();s.pan.value=p*.8;g.connect(s);s.connect(master);const w=A.createGain();w.gain.value=.6;s.connect(w).connect(verb);return g}
function nz(o,t,f0,f1,dur,q,g,type='bandpass'){const s=A.createBufferSource(),b=A.createBiquadFilter(),e=A.createGain();s.buffer=noiseB;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f0,t);b.frequency.exponentialRampToValueAtTime(f1,t+dur);e.gain.setValueAtTime(g,t);e.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(b).connect(e).connect(o);s.start(t,R()*2);s.stop(t+dur+.02)}
function tone(o,t,f0,f1,dur,g,type='sine'){const s=A.createOscillator(),e=A.createGain();s.type=type;s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(f1,t+dur);e.gain.setValueAtTime(g,t);e.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(e).connect(o);s.start(t);s.stop(t+dur+.02)}
function voice(o,t,base,dur,rasp,g,forms){const mixr=A.createGain(),e=A.createGain(),ds=dist(3);for(const k of[1,1.498,.501]){const s=A.createOscillator();s.type='sawtooth';s.frequency.setValueAtTime(base*k*.8,t);s.frequency.linearRampToValueAtTime(base*k*1.35,t+dur*.22);s.frequency.linearRampToValueAtTime(base*k*.62,t+dur);const l=A.createOscillator(),lg=A.createGain();l.frequency.value=22+R()*18;lg.gain.value=base*k*rasp;l.connect(lg).connect(s.frequency);l.start(t);l.stop(t+dur);const sg=A.createGain();sg.gain.value=.3;s.connect(sg).connect(mixr);s.start(t);s.stop(t+dur)}
  const n=A.createBufferSource(),ng=A.createGain();n.buffer=noiseB;ng.gain.value=.5*rasp+.12;n.connect(ng).connect(mixr);n.start(t,R());n.stop(t+dur);mixr.connect(ds);for(const f of forms){const b=A.createBiquadFilter();b.type='bandpass';b.Q.value=2.6;b.frequency.setValueAtTime(f*.75,t);b.frequency.linearRampToValueAtTime(f*1.25,t+dur*.25);b.frequency.linearRampToValueAtTime(f*.6,t+dur);ds.connect(b).connect(e)}
  e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(g,t+dur*.12);e.gain.setValueAtTime(g,t+dur*.55);e.gain.exponentialRampToValueAtTime(.001,t+dur);e.connect(o)}
export function sfx(n,pos,vol=1){if(!A||A.state!='running')return;const o=out(pos,vol);if(!o)return;const t=A.currentTime,r=.9+R()*.2;
  switch(n){
    case'step':nz(o,t,260*r,90,.1,.8,.35,'lowpass');nz(o,t,2600*r,1200,.05,1,.05);break;
    case'bigstep':tone(o,t,62*r,28,.38,1.2);nz(o,t,200,60,.3,.7,.8,'lowpass');break;
    case'splash':nz(o,t,900*r,2400,.25,.7,.3);break;
    case'bite':nz(o,t+.02,2600*r,700,.05,1,.9);tone(o,t+.02,240,90,.07,.6,'triangle');break;
    case'whoosh':nz(o,t,500,1700*r,.2,1.2,.4);break;
    case'hit':nz(o,t,900*r,160,.16,.8,1.1);tone(o,t,150,50,.16,.9);nz(o,t+.03,3300,900,.09,2,.25);break;
    case'eat':nz(o,t,1300*r,300,.13,2,.6);nz(o,t+.09,700*r,240,.12,3,.5);break;
    case'screech':voice(o,t,430*r,.55,.5,.5,[1100,2300,3400]);break;
    case'hurt':voice(o,t,360*r,.28,.6,.5,[1000,2000]);break;
    case'raptorRoar':voice(o,t,210*r,1.25,.55,.8,[600,1500,2700]);voice(o,t+.05,420*r,.9,.6,.3,[1700,3200]);break;
    case'growl':voice(o,t,85*r,.8,.5,.5,[300,800]);break;
    case'dilo':voice(o,t,280*r,.8,.4,.5,[800,1700]);break;
    case'rex':voice(o,t,68*r,2.5,.55,1.7,[190,480,1050]);voice(o,t+.08,140*r,2,.6,.8,[700,1500]);tone(o,t,48,26,2.2,1);break;
    case'trike':voice(o,t,105*r,1.2,.35,.9,[260,620]);break;
    case'galli':voice(o,t,620*r,.3,.3,.32,[1500,2800]);break;
    case'compy':for(let i=0;i<3;i++)tone(o,t+i*.08,1700*r,2500*r,.06,.18,'square');break;
    case'shot':nz(o,t,5200,500,.16,.4,1.6,'lowpass');tone(o,t,170,42,.14,1.2);nz(o,t+.03,900,180,.5,.5,.3,'lowpass');break;
    case'whiz':nz(o,t,5200,2200,.12,6,.45);break;
    case'shout':voice(o,t,165*r,.33,.06,.7,[700,1150,2500]);if(R()<.6)voice(o,t+.36,185*r,.28,.06,.6,[480,1500,2400]);break;
    case'scream':voice(o,t,340*r,.75,.12,.65,[900,1400,2800]);break;
    case'spit':nz(o,t,1200,3400,.18,2,.5);break;
    case'heart':tone(o,t,64,38,.14,1);tone(o,t+.2,58,34,.14,.7);break;
    case'scent':tone(o,t,180,420,.9,.18);nz(o,t,400,2400,.8,2,.16);break;
    case'rank':for(const[i,f]of[[0,98],[.16,147],[.32,196],[.5,294]])tone(o,t+i,f,f*.995,1.2,.28,'triangle');break;
    case'jump':nz(o,t,300,1500,.22,1,.45);voice(o,t,390*r,.2,.4,.22,[1200,2400]);break;
    case'land':tone(o,t,95,36,.2,.9);nz(o,t,500,120,.18,.7,.7,'lowpass');break;
    case'slam':tone(o,t,80,24,.5,1.5);nz(o,t,900,80,.4,.6,1.2,'lowpass');break;
    case'thunder':nz(o,t,2400,120,.35,.4,1.3,'lowpass');nz(o,t+.12,420*r,40,2.6,.5,1.7,'lowpass');tone(o,t+.1,58,24,2,.9);break;
    case'flame':nz(o,t,700*r,380,.32,.6,.6);nz(o,t,2400,1500,.25,.8,.14);break;
    case'net':tone(o,t,240,70,.14,.8,'triangle');nz(o,t+.03,900,2600,.3,1.4,.45);break;
    case'boom':nz(o,t,2600,60,1.1,.4,2.2,'lowpass');tone(o,t,88,20,1.1,1.7);nz(o,t+.12,600,50,1.8,.5,.9,'lowpass');break;
    case'crunch':nz(o,t,1800*r,260,.12,1.4,1.2);nz(o,t+.05,900,200,.14,2,.9);tone(o,t,120,40,.18,.8);break;
    case'ptera':voice(o,t,720*r,.7,.45,.55,[1900,3300,4600]);break;
    case'croc':voice(o,t,58*r,1.1,.7,1.1,[160,420,900]);nz(o,t,1800,900,.8,.6,.25);break;
    case'frenzy':voice(o,t,170*r,1,.6,.7,[500,1300,2600]);tone(o,t,70,140,.8,.5,'triangle');break;
    case'ui':tone(o,t,300,190,.09,.3,'triangle');break;
  }}
