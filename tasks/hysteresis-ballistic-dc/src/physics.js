export const MU0=4*Math.PI*1e-7,TAU=2*Math.PI;
export const TIMES=[.05,.1,.2,.5,1,2,5,10,20,50];
export const VOLTS=[.002,.005,.01,.02,.05,.1,.2,.5,1,2,5];
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lower=(a,x)=>{let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m].value<x)lo=m+1;else hi=m;}return lo;};
export function makePreisach(p,nc=31,nb=41){
 const cells=[],cmin=Math.max(2,p.coercivity-3*p.coerciveSpread),cmax=p.coercivity+3*p.coerciveSpread,bmax=3*p.biasSpread;let sum=0;
 for(let i=0;i<nc;i++)for(let j=0;j<nb;j++){const c=cmin+(i+.5)*(cmax-cmin)/nc,b=-bmax+(j+.5)*2*bmax/nb,w=Math.exp(-.5*((c-p.coercivity)/p.coerciveSpread)**2-.5*(b/p.biasSpread)**2);cells.push({alpha:b+c,beta:b-c,weight:w});sum+=w;}
 cells.forEach(c=>c.weight/=sum);return {cells,Bs:p.Bs,relaxation:p.relaxation,up:cells.map((c,id)=>({value:c.alpha,id})).sort((a,b)=>a.value-b.value),down:cells.map((c,id)=>({value:c.beta,id})).sort((a,b)=>a.value-b.value)};
}
export function crossings(model,q,h0,h1){
 if(h1===h0)return [];const up=h1>h0,table=up?model.up:model.down,lo=lower(table,Math.min(h0,h1)),hi=lower(table,Math.max(h0,h1)+1e-10),events=[];
 for(let j=lo;j<hi;j++){const e=table[j],target=up?1:-1;if(q[e.id]!==target&&((up&&e.value>h0+1e-10)||(!up&&e.value<h0-1e-10)))events.push({field:e.value,id:e.id,target});}
 if(!up)events.reverse();return events;
}
export function relayMove(model,state,h){
 for(const e of crossings(model,state.q,state.H,h)){state.target+=model.Bs*model.cells[e.id].weight*(e.target-state.q[e.id]);state.q[e.id]=e.target;}state.H=h;return state.target+MU0*h;
}
export function majorLoop(model,samples=16384,peak=1000){
 const p={q:Array(model.cells.length).fill(-1),target:-model.Bs,H:-peak},ascending=[],descending=[];
 for(let j=0;j<=samples;j++){const H=-peak+2*peak*j/samples;ascending.push([H,relayMove(model,p,H)]);}
 for(let j=0;j<=samples;j++){const H=peak-2*peak*j/samples;descending.push([H,relayMove(model,p,H)]);}
 const zero=(a,k)=>{for(let j=1;j<a.length;j++)if(a[j-1][k]*a[j][k]<=0&&a[j-1][k]!==a[j][k])return a[j-1][1-k]+(a[j][1-k]-a[j-1][1-k])*(-a[j-1][k])/(a[j][k]-a[j-1][k]);return NaN;};
 let loss=0;for(const a of [ascending,descending])for(let j=1;j<a.length;j++)loss+=(a[j][0]+a[j-1][0])*.5*(a[j][1]-a[j-1][1]);
 return {Br:(Math.abs(zero(ascending,0))+Math.abs(zero(descending,0)))/2,Hc:(Math.abs(zero(ascending,1))+Math.abs(zero(descending,1)))/2,loss,ascending,descending};
}
export function initializeMagnet(model,history){
 const s={q:Array(model.cells.length).fill(-1),target:-model.Bs,H:-1000};for(const h of history)relayMove(model,s,h);relayMove(model,s,0);return {...s,magnetization:s.target,B:s.target,Y:0};
}
// Exact magnetization relaxation and physical passive RC response during a
// segment of constant relay targets and linearly varying applied field.
export function magneticSegment(s,model,dt,h1,coil,R,polarity=1){
 if(dt<=0)return;const hSlope=(h1-s.H)/dt,tm=model.relaxation,tr=R*coil.C,em=Math.exp(-dt/tm),er=Math.exp(-dt/tr),delta=s.magnetization-s.target,k=coil.N2*coil.area;
 const transient=Math.abs(tr-tm)<1e-12?-k*delta/tm*dt*er:k*delta/(tr-tm)*(em-er);
 s.Y=s.Y*er+polarity*(k*MU0*hSlope*(1-er)+transient);s.magnetization=s.target+delta*em;s.H=h1;s.B=MU0*h1+s.magnetization;s.emf=-k*(MU0*hSlope-(s.magnetization-s.target)/tm);
}
export function magneticStep(s,model,h1,dt,coil,R,polarity=1){
 const h0=s.H,events=crossings(model,s.q,h0,h1);let previous=0;
 for(const e of events){const fraction=(e.field-h0)/(h1-h0);magneticSegment(s,model,dt*(fraction-previous),e.field,coil,R,polarity);s.target+=model.Bs*model.cells[e.id].weight*(e.target-s.q[e.id]);s.q[e.id]=e.target;previous=fraction;}
 magneticSegment(s,model,dt*(1-previous),h1,coil,R,polarity);
}
export function driveStep(s,dt){
 const w=TAU*s.knobs.frequency,a=s.output?s.knobs.amplitude:0,x=w*s.coil.driverTau,part=p=>a/(1+x*x)*(Math.cos(p)+x*Math.sin(p)),next=s.drivePhase+w*dt;
 s.current=part(next)+(s.current-part(s.drivePhase))*Math.exp(-dt/s.coil.driverTau);s.drivePhase=next%TAU;
}
export function evolve(s,model,seconds,maxStep=5e-5){
 const steps=Math.max(1,Math.ceil(seconds/Math.min(maxStep,1/(s.knobs.frequency*512)))),dt=seconds/steps;
 if(!seconds)return;
 for(let j=0;j<steps;j++){driveStep(s,dt);magneticStep(s.magnet,model,s.coil.N1*s.current/s.coil.length,dt,s.coil,s.knobs.resistance,s.switches.polarity==='+'?1:-1);s.time+=dt;const m=s.magnet;s.history.push([s.time,s.current*s.coil.sense,m.Y,(s.switches.polarity==='+'?-1:1)*m.emf]);}
 const cutoff=s.time-1.1;let i=0;while(i<s.history.length-1&&s.history[i+1][0]<cutoff)i++;if(i)s.history.splice(0,i);
}
export function sampleHistory(s,t){
 const a=s.history;if(t<=a[0][0])return a[0].slice(1);let lo=0,hi=a.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(a[mid][0]<=t)lo=mid;else hi=mid-1;}const p=a[lo],q=a[Math.min(lo+1,a.length-1)],f=q[0]===p[0]?0:clamp((t-p[0])/(q[0]-p[0]),0,1);return [1,2,3].map(i=>p[i]+f*(q[i]-p[i]));
}
export function settings(s){return {time:TIMES[Math.round(s.knobs.time)],v1:VOLTS[Math.round(s.knobs.volts1)],v2:VOLTS[Math.round(s.knobs.volts2)],gain:.5+.5*s.knobs.variable};}
export function acquire(s){
 const cfg=settings(s),window=s.switches.mode==='XY'?2/s.knobs.frequency:cfg.time*.01,search=Math.max(window,2/s.knobs.frequency),ch=s.switches.triggerSource==='CH1'?0:s.switches.channel2==='INT'?1:2,sg=s.switches.slope==='+'?1:-1;
 let start=s.time-window,triggered=false,old=null;
 if(s.switches.mode!=='XY')for(let j=0;j<=1200;j++){const t=s.time-window-search+j*search/1200,v=sampleHistory(s,t)[ch]-s.knobs.triggerLevel;if(old&&old.v*sg<0&&v*sg>=0){start=old.t+(t-old.t)*(-old.v)/(v-old.v);triggered=true;}old={t,v};}
 if(s.switches.mode!=='XY'&&!triggered&&s.switches.triggerMode==='NORMAL')return {...s.capture,held:true};
 const n=s.instrument.kind==='digital'?1024:1600,points=[];
 for(let j=0;j<n;j++){const v=sampleHistory(s,start+j*window/(n-1)),values=[v[0],v[s.switches.channel2==='INT'?1:2]];if(s.instrument.kind==='digital')for(let k=0;k<2;k++){const div=k?cfg.v2:cfg.v1,u=s.switches[k?'coupling2':'coupling1']==='GND'?0:values[k]*cfg.gain;values[k]=clamp(Math.round(u/div*512),-2048,2047)/512*div;}points.push([j/(n-1)*10-5,...values]);}
 return {at:s.time,start,window,triggered,held:false,points};
}
export function traces(s){
 if(!s.power||!s.capture?.points?.length)return [];const cfg=settings(s),sample=(v,ch)=>{const div=ch?cfg.v2:cfg.v1;return s.instrument.kind==='digital'?v/div:s.switches[ch?'coupling2':'coupling1']==='GND'?0:v/div*cfg.gain;};
 if(s.switches.mode==='XY')return [{color:'#9fe9ac',alpha:1,channel:0,points:s.capture.points.map(p=>[sample(p[1],0)+s.knobs.horizontal,sample(p[2],1)+s.knobs.vertical])}];
 const channels=s.switches.trace==='DUAL'?[0,1]:[s.switches.trace==='CH1'?0:1];return channels.map(ch=>({color:ch?'#f2d477':'#83dfb3',alpha:1,channel:ch,points:s.capture.points.map(p=>[p[0]*s.capture.window/(cfg.time*.01)+s.knobs.horizontal,sample(p[ch+1],ch)+s.knobs.vertical])}));
}
export function traceReadback(s){
 const line=traces(s)[0];if(!line||s.switches.mode!=='XY')return {};const points=line.points.filter(p=>p[0]>=-5&&p[0]<=5&&p[1]>=-4&&p[1]<=4);if(!points.length)return {};const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys),cx=(xmin+xmax)/2,cy=(ymin+ymax)/2;
 function cuts(k,center){const out=[];for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j];if((a[k]-center)*(b[k]-center)<=0&&a[k]!==b[k])out.push(a[1-k]+(b[1-k]-a[1-k])*(center-a[k])/(b[k]-a[k]));}return out.length?[Math.min(...out),Math.max(...out)].map(x=>Math.round(x*100)/100):[];}
 return {xmin:Math.round(xmin*100)/100,xmax:Math.round(xmax*100)/100,ymin:Math.round(ymin*100)/100,ymax:Math.round(ymax*100)/100,center:[cx,cy].map(v=>Math.round(v*100)/100),yAtCenter:cuts(0,cx),xAtCenter:cuts(1,cy)};
}
