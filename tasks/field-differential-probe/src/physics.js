import {G,insideElectrode,boundaryFraction} from './geometry.js';
// Shortley-Weller finite differences: real electrode intersections set the
// boundary distances, rather than snapping cylinders to the pixel grid.
export function solveField({electrodes,voltage=1,spacing=2,width=G.width,height=G.height,tolerance=1e-10,maxIterations=20000,initial=null}){
 const nx=Math.round(width/spacing)+1,ny=Math.round(height/spacing)+1,n=nx*ny,hx=width/(nx-1),hy=height/(ny-1),v=initial?Float64Array.from(initial):new Float64Array(n).fill(voltage/2),fixed=new Int8Array(n).fill(-1),weights=new Float64Array(n*4),neighbors=new Int32Array(n*4).fill(-1),boundary=new Float64Array(n*4),denom=new Float64Array(n),free=[];
 const coords=i=>[-width/2+(i%nx)*hx,-height/2+Math.floor(i/nx)*hy];
 for(let i=0;i<n;i++){const [x,y]=coords(i);for(let k=0;k<electrodes.length;k++)if(insideElectrode(electrodes[k],x,y)){fixed[i]=k;v[i]=electrodes[k].value??(k===0?voltage:0);break;}}
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const p=j*nx+i;if(fixed[p]>=0)continue;free.push(p);const [x,y]=coords(p),dirs=[[-1,0],[1,0],[0,-1],[0,1]],dist=[hx,hx,hy,hy],edge=[false,false,false,false];
  for(let d=0;d<4;d++){const [dx,dy]=dirs[d],ii=i+dx,jj=j+dy;if(ii<0||ii>=nx||jj<0||jj>=ny){edge[d]=true;continue;}const q=jj*nx+ii,k=fixed[q];if(k>=0){dist[d]*=Math.max(1e-6,boundaryFraction(electrodes[k],x,y,dx*hx,dy*hy));boundary[4*p+d]=electrodes[k].value??(k===0?voltage:0);}else neighbors[4*p+d]=q;}
  for(let d=0;d<4;d++){if(edge[d])continue;const opposite=d^1,w=edge[opposite]?2/(dist[d]*dist[d]):2/(dist[d]*(dist[d]+dist[opposite]));weights[4*p+d]=w;denom[p]+=w;}
 }
 let residual=Infinity,iterations=0;const omega=Math.min(1.97,2/(1+Math.sin(Math.PI/Math.max(nx,ny))));
 for(;iterations<maxIterations;iterations++){
  for(const p of free){let sum=0;for(let d=0;d<4;d++){const k=4*p+d;sum+=weights[k]*(neighbors[k]>=0?v[neighbors[k]]:boundary[k]);}v[p]+=omega*(sum/denom[p]-v[p]);}
  if(iterations%20===0){residual=0;for(const p of free){let sum=0;for(let d=0;d<4;d++){const k=4*p+d;sum+=weights[k]*(neighbors[k]>=0?v[neighbors[k]]:boundary[k]);}residual=Math.max(residual,Math.abs(sum/denom[p]-v[p]));}if(residual<tolerance)break;}
 }
 if(!Number.isFinite(residual)||residual>tolerance*5)throw Error('Field solver did not converge');
 return {v,nx,ny,hx,hy,width,height,spacing,residual,iterations:iterations+1,electrodes:structuredClone(electrodes),voltage,weights,neighbors,boundary,denom,fixed};
}
export function potentialAt(f,x,y){
 if(x< -f.width/2||x>f.width/2||y< -f.height/2||y>f.height/2)return null;
 for(let k=0;k<f.electrodes.length;k++)if(insideElectrode(f.electrodes[k],x,y))return f.electrodes[k].value??(k===0?f.voltage:0);
 const u=(x+f.width/2)/f.hx,w=(y+f.height/2)/f.hy,i=Math.min(f.nx-2,Math.floor(u)),j=Math.min(f.ny-2,Math.floor(w)),a=u-i,b=w-j,p=j*f.nx+i;
 return (1-b)*((1-a)*f.v[p]+a*f.v[p+1])+b*((1-a)*f.v[p+f.nx]+a*f.v[p+f.nx+1]);
}
export function fieldAt(f,x,y,h=2){return {Ex:-(potentialAt(f,x+h,y)-potentialAt(f,x-h,y))/(2*h)*1000,Ey:-(potentialAt(f,x,y+h)-potentialAt(f,x,y-h))/(2*h)*1000};}
export function relaxMeter(s,target,seconds){for(let t=0;t<seconds-1e-12;){const dt=Math.min(1/240,seconds-t),goal=target??0;if(s.instrument.meter==='analog'){s.needleVelocity+=(100*(goal-s.reading)-16*s.needleVelocity)*dt;s.reading+=s.needleVelocity*dt;}else{s.reading=goal+(s.reading-goal)*Math.exp(-dt/.13);s.needleVelocity=0;}s.reading=Math.max(-12.8,Math.min(12.8,s.reading));s.time+=dt;t+=dt;}}

// Native indication only: range is checked before LCD rounding. The sensor
// response above is unchanged, including its stored reading while off/open.
export function meterIndication(s,connected){
 const digital=s.instrument.meter==='digital';
 const status=!s.meterPower?'off':!connected?'open':digital&&Math.abs(s.reading)>12?'overrange':'ok';
 const valid=status==='ok';let display=null,text=status==='off'?'':status==='open'?'OPEN':'OL';
 if(valid){
  if(digital){text=s.reading.toFixed(s.instrument.design==='differential-probe'?4:3);display=Number(text);}
  else{display=Math.round(s.reading*100)/100;text=display.toFixed(2);}
 }
 return {status,valid,display,text,power:s.meterPower};
}
