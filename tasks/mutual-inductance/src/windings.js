// Millimetres for the shared rendered winding coordinates; H for inductances.
const MU0=4e-7*Math.PI;
const PHI_COUNT=128;
const cosine=Array.from({length:PHI_COUNT/2},(_,i)=>Math.cos((i+.5)*Math.PI/PHI_COUNT));

export function windingPack({radius,layers,turns,pitch=.76}){
 const axial=Array.from({length:turns},(_,i)=>(i-(turns-1)/2)*pitch);
 const radial=Array.from({length:layers},(_,i)=>radius+(i+.5)*pitch);
 return {axial,radial,pitch,turns:turns*layers,inner:radius,outer:radius+layers*pitch};
}

// Neumann's integral for two coaxial circles, reduced by rotational symmetry.
// Pair opposite cosine terms before summing to retain precision at long range.
export function loopMutual(radius1,radius2,distance){
 const a=radius1/1000,b=radius2/1000,d=distance/1000;
 const base=(a-b)**2+d*d,ab=a*b;
 let integral=0;
 for(const c of cosine){
  const near=Math.sqrt(base+2*ab*(1-c)),far=Math.sqrt(base+2*ab*(1+c));
  integral+=c*(4*ab*c)/(near*far*(near+far));
 }
 return MU0*ab*Math.PI/PHI_COUNT*integral;
}

// Equal pitch in the two packs gives repeated axial spacings. Sum every pair
// exactly, grouping the equal integrals by turn offset within a layer.
export function mutualBetween(first,second,separation){
 if(first.pitch!==second.pitch){
  let mutual=0;
  for(const a of first.radial)for(const b of second.radial)for(const u of first.axial)for(const v of second.axial){
   mutual+=loopMutual(a,b,separation+v-u);
  }
  return mutual;
 }
 const offsets=new Map();
 for(let i=0;i<first.axial.length;i++)for(let j=0;j<second.axial.length;j++){
  const key=j-i;
  offsets.set(key,(offsets.get(key)??0)+1);
 }
 let mutual=0;
 for(const a of first.radial)for(const b of second.radial)for(const [k,count] of offsets){
  const z=separation+second.axial[0]-first.axial[0]+k*first.pitch;
  mutual+=count*loopMutual(a,b,z);
 }
 return mutual;
}

export function primarySeries(pack,shunt){
 const r=(pack.inner+pack.outer)/2/25.4;
 const length=pack.axial.length*pack.pitch/25.4;
 const depth=(pack.outer-pack.inner)/25.4;
 // Wheeler's multilayer air-core approximation for the primary time constant.
 const inductance=.8*r*r*pack.turns**2/(6*r+9*length+10*depth)*1e-6;
 const wireLength=pack.radial.reduce((sum,radius)=>sum+2*Math.PI*radius/1000*pack.axial.length,0);
 const copperArea=Math.PI*(.43*pack.pitch/1000)**2;
 const windingResistance=1.724e-8*wireLength/copperArea;
 return {inductance,resistance:50+shunt+windingResistance};
}
