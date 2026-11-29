// Overdamped Langevin dynamics. Positions are metres, time seconds, charge C.
// The relaxation time m/beta is microseconds for these radii; the visible
// dynamics are sampled at millisecond-to-second scales.
export const KB=1.380649e-23,G=9.80665,SLIP_B=8.2e-3;
export function random(seed){let x=seed>>>0;return ()=>{x+=0x6d2b79f5;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
export function gaussian(rng){let spare=null;return ()=>{if(spare!==null){const z=spare;spare=null;return z;}const r=Math.sqrt(-2*Math.log(Math.max(1e-15,rng()))),a=2*Math.PI*rng();spare=r*Math.sin(a);return r*Math.cos(a);};}
export function viscosity(T){return 1.716e-5*(T/273.15)**1.5*(273.15+111)/(T+111);}
export function airDensity(T,p){return p/(287.05*T);}
export function slip(r,p){return 1+SLIP_B/(p*r);}
export function drag(r,T,p){return 6*Math.PI*viscosity(T)*r/slip(r,p);}
export function properties(drop,s){const volume=4*Math.PI*drop.radius**3/3,beta=drag(drop.radius,s.temperature,s.pressure),weight=volume*(s.oilDensity-airDensity(s.temperature,s.pressure))*G;return {volume,beta,weight,D:KB*s.temperature/beta,tau:volume*s.oilDensity/beta};}
export function drift(drop,s){const p=properties(drop,s),electric=s.field?s.polarity*s.voltage/s.gap:0;return (drop.charge*electric-p.weight)/p.beta;}
export function step(drop,s,dt,normal){const p=properties(drop,s),sigma=Math.sqrt(2*p.D*dt);drop.x+=sigma*normal();drop.y+=sigma*normal();drop.z+=drift(drop,s)*dt+sigma*normal();if(drop.z<=drop.radius||drop.z>=s.gap-drop.radius){drop.z=Math.max(drop.radius,Math.min(s.gap-drop.radius,drop.z));drop.active=false;}}
export function radiusFromFall(vf,{temperature,pressure,oilDensity}){const b=SLIP_B/pressure,k=9*viscosity(temperature)*vf/(2*(oilDensity-airDensity(temperature,pressure))*G);return (-b+Math.sqrt(b*b+4*k))/2;}
export function chargeFromMotion(vf,vr,V,s){const r=radiusFromFall(vf,s);return drag(r,s.temperature,s.pressure)*(vf+vr)*s.gap/V;}
export function lineSlope(points){const mt=points.reduce((a,p)=>a+p.t,0)/points.length,mz=points.reduce((a,p)=>a+p.z,0)/points.length;let xx=0,xy=0;for(const p of points){xx+=(p.t-mt)**2;xy+=(p.t-mt)*(p.z-mz);}return xy/xx;}
export function commonCharge(charges,tolerance=.025){
 const candidates=[];for(let k=1;k<=40;k++){let e=Math.min(...charges)/k,ns=[];for(let j=0;j<8;j++){ns=charges.map(q=>Math.max(1,Math.round(q/e)));e=charges.reduce((a,q,i)=>a+ns[i]/q,0)/charges.reduce((a,q,i)=>a+ns[i]**2/q**2,0);}const residual=Math.sqrt(charges.reduce((a,q,i)=>a+((q-ns[i]*e)/q)**2,0)/charges.length);if(residual<tolerance)candidates.push({e,ns,residual});}
 candidates.sort((a,b)=>b.e-a.e);if(!candidates.length)throw Error('No stable common charge');return candidates[0];
}
