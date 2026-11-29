export const TRACE_CHANNELS=['GND','+1.000 V','-1.000 V','1.000 Hz','X','Y','SUM'];
export const TRACE_RANGES=[.1,.2,.5,1,2];
export const TRACE_TIMES=[.05,.1,.2,.5,1,2];
export const PSD_SIZE=[900,250];
export const TRACE_POSITION=[-330,-260,405];
export const TRACE_PARTS=[
 {id:'trace',size:[260,65,245],position:[-330,-226,405],material:'black'},
 {id:'tracePost',size:[18,35,277.5],position:[-330,-205,138.75],material:'metal'},
 {id:'traceFoot',size:[250,135,10],position:[-330,-205,5],material:'black'},
 ...[-425,-360,-295,-230].map((x,i)=>({id:'traceKnob'+i,type:'cylinder',radius:11,halfLength:5,position:[x,-265,317],collisionOnly:true})),
 {id:'traceArm',type:'cylinder',radius:9,halfLength:4,position:[-225,-265,495],collisionOnly:true}
];

function clip(poly,axis,bound,sign){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],inside=p=>sign*(p[axis]-bound)<=0;
  const ai=inside(a),bi=inside(b);
  if(ai)out.push(a);
  if(ai!==bi){const t=(bound-a[axis])/(b[axis]-a[axis]);out.push(a.map((v,k)=>v+t*(b[k]-v)));}
 }
 return out;
}

// Exact conic projection inside the aperture; clipped moments use a bounded
// 256-edge approximation shared by the voltage acquisition and visible coating.
export function projectedShadow(position,radius){
 const depth=1000-position[2],den=depth*depth-radius*radius;
 if(depth<=radius)return {polygon:[],centroid:[0,0],area:0,coverage:0};
 const [x,y]=position,rho=Math.hypot(x,y),u=rho?[x/rho,y/rho]:[1,0];
 const center=[1000*x*depth/den,1000*y*depth/den];
 const major=1000*radius*Math.sqrt(rho*rho+den)/den,minor=1000*radius/Math.sqrt(den);
 const extent=[Math.hypot(major*u[0],minor*u[1]),Math.hypot(major*u[1],minor*u[0])];
 let polygon=Array.from({length:256},(_,i)=>{
  const a=2*Math.PI*i/256,p=major*Math.cos(a),q=minor*Math.sin(a);
  return [center[0]+u[0]*p-u[1]*q,center[1]+u[1]*p+u[0]*q];
 });
 const fullArea=Math.PI*major*minor;
 if(center.every((v,i)=>Math.abs(v)+extent[i]<=PSD_SIZE[i]/2))return {polygon,centroid:center,area:fullArea,coverage:1};
 for(let axis=0;axis<2;axis++)for(const sign of [-1,1])polygon=clip(polygon,axis,sign*PSD_SIZE[axis]/2,sign);
 let twiceArea=0,mx=0,my=0;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],cross=a[0]*b[1]-b[0]*a[1];
  twiceArea+=cross;mx+=(a[0]+b[0])*cross;my+=(a[1]+b[1])*cross;
 }
 if(twiceArea<1e-8)return {polygon:[],centroid:[0,0],area:0,coverage:0};
 return {polygon,centroid:[mx/(3*twiceArea),my/(3*twiceArea)],area:twiceArea/2,coverage:twiceArea/(2*fullArea)};
}

export function shadowVoltage(position,radius,axis){
 return projectedShadow(position,radius).centroid[axis]*2/500;
}

export function createOpticalTrace(state,rng){
 const gain=.965+.07*rng(),zero=(rng()-.5)*.09,rate=.90+.20*rng();
 const settings={channel:0,range:0,time:0,cursor:0,armed:false,complete:false};
 state.trace=settings;
 let samples=[],next=0,elapsed=0;
 const quantize=x=>Math.round(x*1000)/1000;
 function input(t){
  const ch=settings.channel;
  if(ch===0)return 0;
  if(ch===1)return 1;
  if(ch===2)return -1;
  if(ch===3)return Math.sin(2*Math.PI*t);
  const shadow=projectedShadow(state.position,state.radius);
  return ch===6?shadow.area/1000:shadow.centroid[ch===4?0:1]*2/500;
 }
 function sample(){
  const u=input(state.time);
  const signal=gain*(u+.22*u*u*u)+zero+(rng()+rng()-1)*.003;
  const limit=4*TRACE_RANGES[settings.range];
  samples.push(quantize(Math.max(-limit,Math.min(limit,signal))));
 }
 function press(id){
  if(id!=='trace:arm')return;
  samples=[];elapsed=0;next=0;settings.cursor=0;
  settings.armed=true;settings.complete=false;
  sample();next=10*TRACE_TIMES[settings.time]/400/rate;
 }
 function turn(id,turns){
  const delta=Math.round(turns*10);
  if(id==='trace:cursor'){settings.cursor=Math.max(0,Math.min(400,settings.cursor+delta));return;}
  if(settings.armed)return;
  const key={'trace:channel':'channel','trace:range':'range','trace:time':'time'}[id];
  if(!key)return;
  const count=key==='channel'?TRACE_CHANNELS.length:key==='range'?TRACE_RANGES.length:TRACE_TIMES.length;
  settings[key]=Math.max(0,Math.min(count-1,settings[key]+delta));
  samples=[];settings.complete=false;settings.cursor=0;
 }
 function advance(dt){
  if(!settings.armed)return;
  elapsed+=dt;
  while(elapsed+1e-12>=next&&samples.length<=400){
   sample();next=samples.length*10*TRACE_TIMES[settings.time]/400/rate;
  }
  if(samples.length===401){settings.armed=false;settings.complete=true;}
 }
 function read(){
  if(!settings.complete||settings.cursor>=samples.length)return null;
  return {t:settings.cursor*10*TRACE_TIMES[settings.time]/400,volts:samples[settings.cursor]};
 }
 function paint(c){
  const w=1200,h=650,left=72,top=85,width=1060,height=440;
  c.fillStyle='#101a19';c.fillRect(0,0,w,h);
  c.strokeStyle='#37514b';c.lineWidth=2;
  for(let i=0;i<=10;i++){const x=left+width*i/10;c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);c.stroke();}
  for(let i=0;i<=8;i++){const y=top+height*i/8;c.beginPath();c.moveTo(left,y);c.lineTo(left+width,y);c.stroke();}
  c.fillStyle='#d0e4db';c.font='30px monospace';c.textAlign='left';
  c.fillText(`${TRACE_CHANNELS[settings.channel]}   ${TRACE_RANGES[settings.range]} V/div   ${TRACE_TIMES[settings.time]} s/div`,left,48);
  c.fillStyle='#e4ca74';c.fillText(settings.armed?'ACQUIRING':settings.complete?'HOLD':'IDLE',930,48);
  c.strokeStyle='#8ce9be';c.lineWidth=3;c.beginPath();
  samples.forEach((v,i)=>{const x=left+width*i/400,y=top+height/2-v/TRACE_RANGES[settings.range]*height/8;if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
  const x=left+width*settings.cursor/400;c.strokeStyle='#ecc96f';c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);c.stroke();
  const r=read();c.font='40px monospace';c.fillStyle='#e6eee9';
  c.fillText(r?`t ${r.t.toFixed(3)} s     U ${r.volts.toFixed(3)} V`:'t ---- s     U ---- V',left,603);
 }
 function paintDetector(c){
  const w=c.canvas.width,h=c.canvas.height;
  c.fillStyle='#527d77';c.fillRect(0,0,w,h);
  c.strokeStyle='#8bac9e';c.lineWidth=1;
  for(let x=0;x<=PSD_SIZE[0];x+=50){c.beginPath();c.moveTo(x/PSD_SIZE[0]*w,0);c.lineTo(x/PSD_SIZE[0]*w,h);c.stroke();}
  for(let y=0;y<=PSD_SIZE[1];y+=50){c.beginPath();c.moveTo(0,y/PSD_SIZE[1]*h);c.lineTo(w,y/PSD_SIZE[1]*h);c.stroke();}
  const {polygon}=projectedShadow(state.position,state.radius);
  if(polygon.length){c.fillStyle='#182820';c.beginPath();polygon.forEach((p,i)=>{
   const x=(p[0]/PSD_SIZE[0]+.5)*w,y=(.5-p[1]/PSD_SIZE[1])*h;
   if(i)c.lineTo(x,y);else c.moveTo(x,y);
  });c.closePath();c.fill();}
 }
 return {press,turn,advance,read,paint,paintDetector};
}
