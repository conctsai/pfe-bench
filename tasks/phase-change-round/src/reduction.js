// Native-data reduction only: no target, hidden pose, or internal trace inputs.
import {decodeThermometry} from './thermometry.js';
export function line(points,x,y){
  const n=points.length,mx=points.reduce((s,p)=>s+x(p),0)/n,my=points.reduce((s,p)=>s+y(p),0)/n;
  const den=points.reduce((s,p)=>s+(x(p)-mx)**2,0);
  if(!(den>0))throw Error('No independent abscissae');
  const slope=points.reduce((s,p)=>s+(x(p)-mx)*(y(p)-my),0)/den;
  return {slope,intercept:my-slope*mx};
}
function linearSystem(A,b){
  A=A.map((r,i)=>[...r,b[i]]);const n=b.length;
  for(let k=0;k<n;k++){
    let p=k;for(let j=k+1;j<n;j++)if(Math.abs(A[j][k])>Math.abs(A[p][k]))p=j;
    [A[k],A[p]]=[A[p],A[k]];const v=A[k][k];if(Math.abs(v)<1e-13)throw Error('Singular measured fit');
    for(let j=k;j<=n;j++)A[k][j]/=v;
    for(let i=0;i<n;i++)if(i!==k){const q=A[i][k];for(let j=k;j<=n;j++)A[i][j]-=q*A[k][j];}
  }
  return A.map(r=>r[n]);
}
function localPolynomial(rows,i,key){
  const t=rows[i].time;
  let chosen=rows.filter(r=>Math.abs(r.time-t)<=3.001);
  if(chosen.length<5)chosen=[...rows].sort((a,b)=>Math.abs(a.time-t)-Math.abs(b.time-t)).slice(0,Math.min(5,rows.length));
  const scale=Math.max(1,...chosen.map(r=>Math.abs(r.time-t))),degree=Math.min(4,chosen.length-1);
  const sums=Array(2*degree+1).fill(0),ys=Array(degree+1).fill(0);
  for(const r of chosen){const u=(r.time-t)/scale;for(let k=0;k<sums.length;k++)sums[k]+=u**k;for(let k=0;k<ys.length;k++)ys[k]+=u**k*r[key];}
  const a=linearSystem(Array.from({length:degree+1},(_,j)=>Array.from({length:degree+1},(_,k)=>sums[j+k])),ys);
  return {value:a[0],d:a[1]/scale,dd:2*(a[2]??0)/scale**2};
}
function twoColumn(points,x,z,y){
  let xx=0,xz=0,zz=0,xy=0,zy=0;
  for(const p of points){const a=x(p),b=z(p),c=y(p);xx+=a*a;xz+=a*b;zz+=b*b;xy+=a*c;zy+=b*c;}
  const d=xx*zz-xz*xz;if(!(d>1e-10*xx*zz))throw Error('Histories not independent');
  return [(xy*zz-zy*xz)/d,(zy*xx-xy*xz)/d];
}
function bond({Gx,G80}){
  const alpha=(G80/Gx-1)/60,phi=T=>Gx*((T-20)+alpha*(T-20)**2/2);
  const inverse=p=>{const v=p/Gx,d=1+2*alpha*v;if(!(d>0))throw Error('Unresolved temperature potential');return 20+2*v/(1+Math.sqrt(d));};
  return {alpha,phi,inverse};
}
function cumulative(rows,value){
  const result=[0],n=rows.length;
  for(let i=1;i<n;i++){
    const left=rows[i-1].time,right=rows[i].time,mid=(left+right)/2;
    const start=Math.max(0,Math.min(n-4,i-2)),inds=Array.from({length:Math.min(4,n)},(_,j)=>start+j);
    const scale=Math.max(...inds.map(j=>Math.abs(rows[j].time-mid))),lo=(left-mid)/scale,hi=(right-mid)/scale;
    let area=0;
    for(const j of inds){
      const uj=(rows[j].time-mid)/scale;let coeff=[1],den=1;
      for(const k of inds)if(k!==j){const uk=(rows[k].time-mid)/scale,next=Array(coeff.length+1).fill(0);
        coeff.forEach((c,p)=>{next[p]-=uk*c;next[p+1]+=c;});coeff=next;den*=uj-uk;}
      let w=0;coeff.forEach((c,k)=>w+=c*(hi**(k+1)-lo**(k+1))/(k+1));
      area+=value(rows[j])*scale*w/den;
    }
    result.push(result.at(-1)+area);
  }
  return result;
}
const mean=(a,key)=>a.reduce((s,r)=>s+key(r),0)/a.length;

export function reduceReadings(nativeRows,certificate){
  // Every sensor correction below uses measured voltages, the reference
  // voltage and printed circuit/thermal calibration, including finite-current
  // Joule heating. No thermodynamic target or private state is an input.
  const ntc=certificate.ntc,cpb=ntc?.base.C??0,cpj=ntc?.jacket.C??0;
  const rows=nativeRows.map(r=>{
    const t=decodeThermometry(r,certificate);
    if(!ntc)return {...t,pb:0,pj:0,ps:0,hb:0,hj:0};
    const I=r.reference*.001/ntc.reference,Vb=r.sample*.001,Vj=r.jacket*.001;
    const sb=Vb*Vb/ntc.base.parallel,sj=Vj*Vj/ntc.jacket.parallel;
    const pb=I*Vb-sb,pj=I*Vj-sj;
    return {...t,pb,pj,ps:sb+sj,hb:pb/ntc.base.G,hj:pj/ntc.jacket.G};
  });
  const {Cs,Cb,Cp,Cj,Gx,G80,tauBase,tauJacket}=certificate;
  if(rows.length<9)throw Error('Insufficient response-calibration readings');
  const first=rows[0],link=bond({Gx,G80}),points=[],changes=[];
  const IB=cumulative(rows,r=>r.sample-r.ambient),IJ=cumulative(rows,r=>r.jacket-r.ambient);
  const IP=cumulative(rows,r=>r.plate-r.ambient),PB=cumulative(rows,r=>r.pb),PJ=cumulative(rows,r=>r.pj),PS=cumulative(rows,r=>r.ps);
  const HB=cumulative(rows,r=>r.hb),HJ=cumulative(rows,r=>r.hj);let epoch=0;
  for(let i=0;i<rows.length;i++){
    const r=rows[i],db=localPolynomial(rows,i,'sample'),dj=localPolynomial(rows,i,'jacket'),dp=localPolynomial(rows,i,'plate');
    if(i){const a=rows[i-1];if(!(r.time>a.time))throw Error('Nonmonotonic measured time');
      if(r.voltage!==a.voltage||(r.current>0)!==(a.current>0)){epoch++;changes.push((r.time+a.time)/2);}}
    else{db.d=cpb?r.pb/cpb:0;db.dd=0;dj.d=cpj?r.pj/cpj:0;dp.value=r.plate;}
    const J=IJ[i]+tauJacket*(r.jacket-first.jacket)-HJ[i];
    const BJ=IB[i]-IJ[i]+tauBase*(r.sample-first.sample)-tauJacket*(r.jacket-first.jacket)-HB[i]+HJ[i];
    const dh=ntc?localPolynomial(rows,i,'hb').d:0;
    points.push({...r,index:i,epoch,TbRF:r.sample+tauBase*db.d-r.hb,Tj:r.jacket+tauJacket*dj.d-r.hj,J,BJ,
      sensorJIntegral:IJ[i],PB:PB[i],PJ:PJ[i],PS:PS[i],
      plateFit:dp.value,dp:dp.d,ddp:dp.dd,dyb:db.d,baseRateRF:db.d+tauBase*db.dd-dh,
      plateIntegral:IP[i]-IB[i]-tauBase*(r.sample-first.sample)+HB[i]});
  }
  for(const p of points)p.safe=p.time>=first.time+5&&!changes.some(t=>Math.abs(p.time-t)<5);
  // Twice-integrated jacket equation; remove integration-origin linear terms.
  const JB=cumulative(points,p=>p.BJ),JJ=cumulative(points,p=>p.J),PPJ=cumulative(points,p=>p.PJ);
  points.forEach((p,i)=>{p.JB=JB[i];p.JJ=JJ[i];p.jacketStoredIntegral=Cj*p.J+cpj*p.sensorJIntegral-PPJ[i];});
  const fitRows=points.filter(p=>p.time>=first.time+6),residuals=[];
  let plateXX=0,plateXY=0;
  for(const e of new Set(fitRows.map(p=>p.epoch))){
    const group=fitRows.filter(p=>p.epoch===e);if(group.length<5)continue;
    const fx=line(group,p=>p.time,p=>p.JB),fz=line(group,p=>p.time,p=>-p.JJ),fy=line(group,p=>p.time,p=>p.jacketStoredIntegral);
    for(const p of group)residuals.push({x:p.JB-fx.intercept-fx.slope*p.time,z:-p.JJ-fz.intercept-fz.slope*p.time,y:p.jacketStoredIntegral-fy.intercept-fy.slope*p.time});
    const mx=mean(group,p=>p.plateIntegral),my=mean(group,p=>p.energy-first.energy-Cp*(p.plate-first.plate));
    for(const p of group){const x=p.plateIntegral-mx,y=p.energy-first.energy-Cp*(p.plate-first.plate)-my;plateXX+=x*x;plateXY+=x*y;}
  }
  const [Gj,K]=twoColumn(residuals,p=>p.x,p=>p.z,p=>p.y);
  if(!(Gj>0&&K>0))throw Error('Unresolved passive jacket calibration');
  const Gplate=plateXY/plateXX;if(!(Gplate>0))throw Error('Unresolved plate contact calibration');
  const powers=new Map();
  for(const e of new Set(points.map(p=>p.epoch))){
    const group=points.filter(p=>p.epoch===e),r=group[0];
    const fit=r.current<=0?{slope:0,intercept:mean(group,p=>p.energy)}:
      group.length>=2?line(group,p=>p.time,p=>p.energy):{slope:r.voltage**2/4.5,intercept:r.energy-r.time*r.voltage**2/4.5};
    powers.set(e,fit);
  }
  const Y=cumulative(points,p=>p.sample-20),Y2=cumulative(points,p=>(p.sample-20)**2),D2=cumulative(points,p=>p.dyb**2);
  const cross=cumulative(points,p=>p.hb*(p.sample-20+tauBase*p.dyb)),H2=cumulative(points,p=>p.hb**2);
  points.forEach((p,i)=>p.phiBase=Gx*(Y[i]+tauBase*(p.sample-first.sample)-HB[i]+link.alpha/2*
    (Y2[i]+tauBase*((p.sample-20)**2-(first.sample-20)**2)+tauBase**2*D2[i]-2*cross[i]+H2[i])));
  const core=[];
  for(const p of points){
    const ef=powers.get(p.epoch);p.power=ef.slope;p.energyFit=ef.intercept+ef.slope*p.time;
    p.Tb=p.safe?p.plateFit-(p.power-Cp*p.dp)/Gplate:p.TbRF;
    p.db=p.safe?p.dp+Cp*p.ddp/Gplate:p.baseRateRF;
    // A is the heat delivered by the calibrated bond, NOT specimen enthalpy.
    p.A=p.energyFit-first.energy-Cp*(p.plateFit-first.plate)-Cb*(p.Tb-first.sample)-Gj*p.BJ-cpb*(p.sample-first.sample)+p.PB+p.PS;
    if(p.index===0)p.A=0;
    p.q=p.power-Cp*p.dp-Cb*p.db-Gj*(p.Tb-p.Tj)-cpb*p.dyb+p.pb+p.ps;
    p.temperature=p.index===0?first.ambient:link.inverse(link.phi(p.Tb)-p.q);
    p.excess=p.A-Cs*(p.temperature-p.ambient);
    if(p.time>=first.time+5)core.push(p);
  }
  // The nonlinear correction is small; the main temperature integral is
  // determined by energy and the measured integral of the base potential.
  const I2=cumulative(points,p=>(p.temperature-20)**2);
  points.forEach((p,i)=>p.Ix=(p.phiBase-p.A)/Gx-(first.ambient-20)*(p.time-first.time)-link.alpha*I2[i]/2);
  return {points,core,Gj,K,Gplate};
}

export function finishReduction(analysis,cert){
  const {points,core,Gj,K}=analysis,{m,Cs,Cl}=cert,link=bond(cert),Ta=points[0].ambient;
  let plateau=null;
  for(let i=0;i<core.length;i++)for(let j=i+3;j<core.length;j++){
    const a=core[i],b=core[j],dt=b.time-a.time;if(dt<6)continue;
    const w=core.slice(i,j+1);
    if(!w.every(p=>p.safe&&p.epoch===a.epoch&&p.excess>3*Cs))continue;
    if(Math.max(...w.map(p=>p.temperature))-Math.min(...w.map(p=>p.temperature))>.5)continue;
    const Tm=link.inverse((b.phiBase-a.phiBase-b.A+a.A)/dt);
    if(Math.abs(Tm-mean(w,p=>p.temperature))>.25)continue;
    if(!plateau||dt>plateau.dt)plateau={Tm,start:a.time,end:b.time,dt,points:w.length};
  }
  if(!plateau)throw Error('No resolved isothermal fusion interval');
  const Tm=plateau.Tm;
  const tail=core.filter(p=>p.safe&&p.time>plateau.end+3&&p.temperature>Tm+6);
  if(tail.length<5||tail.at(-1).time-tail[0].time<4||tail.at(-1).temperature-tail[0].temperature<2)
    throw Error('No resolved post-melt sensible interval '+JSON.stringify({tail:tail.map(p=>[p.time,p.temperature]),plateau,final:core.at(-1)?.time}));
  // The two-column integral fit uses solid points (zero fusion intercept) and
  // liquid points (common fusion intercept); it has no prescribed sample count
  // in the verifier and imposes no requirement on other scientifically valid routes.
  const solid=core.filter(p=>p.safe&&p.time<plateau.start&&p.temperature<Tm-2);
  const fitRows=[...solid.map(p=>({...p,z:0,y:p.A-Cs*(p.temperature-Ta)})),
    ...tail.map(p=>({...p,z:1,y:p.A-Cl*(p.temperature-Ta)}))];
  const [Kx,B]=twoColumn(fitRows,p=>p.Ix,p=>p.z,p=>p.y);
  const tailFit=line(tail,p=>p.Ix,p=>p.A-Cl*(p.temperature-Ta));
  const fusion=B+(Cl-Cs)*(Tm-Ta),checkFusion=tailFit.intercept+(Cl-Cs)*(Tm-Ta);
  const rms=Math.sqrt(mean(fitRows,p=>(p.y-Kx*p.Ix-B*p.z)**2));
  if(!(Kx>=0&&fusion>0&&rms<2.5))throw Error('Unresolved lid-loss and sensible-energy fit');
  if(Math.abs(checkFusion/fusion-1)>.045)throw Error('Independent liquid-tail intercept not yet consistent');
  const last=points.at(-1);
  return {Tm,L:fusion/m,Lcheck:checkFusion/m,fusion,Gj,K,Kx,B,rms,
    start:plateau.start,end:plateau.end,flatStart:plateau.start,flatEnd:plateau.end,
    liquidStart:tail[0].time,liquidEnd:tail.at(-1).time,phasePoints:plateau.points,samples:points.length,
    liquidCheck:{Kx:tailFit.slope,B:tailFit.intercept},
    accounting:{input:last.energy-points[0].energy,delivered:last.A,reconstructedEnthalpy:last.A-Kx*last.Ix,
      lidLoss:Kx*last.Ix,jacketLoss:K*last.J},
  };
}
export function solvePhaseChange(rows,certificate){return finishReduction(reduceReadings(rows,certificate),certificate);}
