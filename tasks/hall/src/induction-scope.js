import {DT} from './induction-physics.js';
const quantize=(x,q)=>Math.round(x/q)*q;
const wrap=x=>((x+540)%360)-180;
function solve3(A,b) {
 const rows=A.map((r,i)=>[...r,b[i]]);
 for(let k=0;k<3;k++) {
  let j=k;for(let i=k+1;i<3;i++)if(Math.abs(rows[i][k])>Math.abs(rows[j][k]))j=i;
  [rows[k],rows[j]]=[rows[j],rows[k]];const d=rows[k][k];if(Math.abs(d)<1e-12)return null;
  for(let c=k;c<4;c++)rows[k][c]/=d;
  for(let i=0;i<3;i++)if(i!==k){const m=rows[i][k];for(let c=k;c<4;c++)rows[i][c]-=m*rows[k][c];}
 }
 return rows.map(r=>r[3]);
}
export function makeAcquisition() {
 const size=6000,t=new Float64Array(size),a=new Float64Array(size),b=new Float64Array(size),clips=new Uint8Array(size);
 let count=0,cursor=0;
 const index=i=>(cursor-count+i+size)%size;
 function append(time,v1,v2,div1,div2) {
  const digitize=(v,div)=>quantize(Math.max(-4*div,Math.min(4*div,v)),8*div/4096);
  t[cursor]=time;a[cursor]=digitize(v1,div1);b[cursor]=digitize(v2,div2);
  clips[cursor]=(Math.abs(v1)>4*div1?1:0)|(Math.abs(v2)>4*div2?2:0);
  cursor=(cursor+1)%size;count=Math.min(count+1,size);
 }
 function read(timeDiv) {
  let f=null,vpp1=null,vpp2=null,phase=null,dc1=null,dc2=null,clip1=false,clip2=false;
  const crossings=[];
  if(count>20) {
   let lo=Infinity,hi=-Infinity;
   for(let i=Math.max(0,count-4000);i<count;i++){const j=index(i);lo=Math.min(lo,a[j]);hi=Math.max(hi,a[j]);}
   if(hi-lo>.002) {
    const mid=(hi+lo)/2;
    for(let i=Math.max(1,count-4000);i<count;i++) {
     const p=index(i-1),j=index(i);
     if(a[p]<=mid&&a[j]>mid)crossings.push(t[p]+(t[j]-t[p])*(mid-a[p])/(a[j]-a[p]));
    }
    if(crossings.length>=3) {
     const last=crossings.length-1,first=Math.max(0,last-6);
     f=(last-first)/(crossings[last]-crossings[first]);
    }
   }
  }
  if(f!==null&&f>=5&&f<=200) {
   const last=index(count-1),end=t[last],start=end-4/f;
   const A=[[0,0,0],[0,0,0],[0,0,0]],y1=[0,0,0],y2=[0,0,0];let used=0;
   for(let i=0;i<count;i++) {
    const j=index(i);if(t[j]<start)continue;
    const arg=2*Math.PI*f*(t[j]-end),x=[Math.sin(arg),Math.cos(arg),1];used++;
    clip1 ||= Boolean(clips[j]&1);clip2 ||= Boolean(clips[j]&2);
    for(let r=0;r<3;r++){y1[r]+=x[r]*a[j];y2[r]+=x[r]*b[j];for(let c=0;c<3;c++)A[r][c]+=x[r]*x[c];}
   }
   if(used>1.8/(f*DT)) {
    const u=solve3(A,y1),v=solve3(A,y2);
    if(u&&v) {
     if(!clip1)vpp1=quantize(2*Math.hypot(u[0],u[1]),.0001);
     if(!clip2)vpp2=quantize(2*Math.hypot(v[0],v[1]),.000001);
     dc1=quantize(u[2],.0001);dc2=quantize(v[2],.000001);
     if(vpp1>0&&vpp2>=.000003)phase=quantize(wrap((Math.atan2(v[1],v[0])-Math.atan2(u[1],u[0]))*180/Math.PI),.1);
    }
   }
   f=quantize(f,.01);
  }else f=null;
  const span=timeDiv*10,end=count?t[index(count-1)]:0;
  let start=Math.max(0,end-span);
  // A conventional CH1 rising-edge trigger. Every plotted point is acquired data.
  for(let i=crossings.length-1;i>=0;i--)if(crossings[i]+span<=end){start=crossings[i];break;}
  const points=[],stride=Math.max(1,Math.floor(span/DT/900));let n=0;
  for(let i=0;i<count;i++) {
   const j=index(i);if(t[j]<start||t[j]>start+span)continue;
   if(n++%stride===0)points.push({t:t[j]-start,v1:a[j],v2:b[j]});
  }
  return {frequency:f,vpp1,vpp2,phase,dc1,dc2,clip1,clip2,points,span,triggerTime:start};
 }
 return {append,read,clear(){count=0;cursor=0;}};
}
