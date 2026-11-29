// Task-local passive RC network. No specimen target or observation dependency.
// Every internal edge is reciprocal. A single regulated heater is a source.
export function thermalNetwork() {
 const n={capacity:[],loss:[],names:[],positions:[],edges:[],cache:new Map()};
 n.node=(name,capacity,position,loss=0)=>{
  if(!(capacity>0)||!Number.isFinite(capacity)||loss<0)throw Error('Invalid thermal node');
  const i=n.capacity.length;n.capacity.push(capacity);n.loss.push(loss);n.names.push(name);n.positions.push(position);return i;
 };
 n.link=(i,j,G,kind='internal')=>{
  if(!Number.isFinite(G)||G<0||i===j)throw Error('Invalid passive link');
  if(G)n.edges.push({i,j,G,kind});
 };
 return n;
}
function ordering(n) {
 const N=n.capacity.length,adj=Array.from({length:N},()=>new Set());
 for(const e of n.edges){adj[e.i].add(e.j);adj[e.j].add(e.i);}
 const active=Array(N).fill(true),order=[];
 for(let k=0;k<N;k++) {
  let p=-1,degree=Infinity;
  for(let i=0;i<N;i++)if(active[i]&&adj[i].size<degree){p=i;degree=adj[i].size;}
  const neighbors=[...adj[p]];order.push(p);active[p]=false;
  for(const i of neighbors)adj[i].delete(p);
  for(let a=0;a<neighbors.length;a++)for(let b=a+1;b<neighbors.length;b++) {
   adj[neighbors[a]].add(neighbors[b]);adj[neighbors[b]].add(neighbors[a]);
  }
  adj[p].clear();
 }
 return order;
}
export function factorNetwork(n,h) {
 const key=h.toPrecision(13);if(n.cache.has(key))return n.cache.get(key);
 const N=n.capacity.length,diag=Float64Array.from(n.capacity,(c,i)=>c/h+n.loss[i]);
 const rows=Array.from({length:N},()=>new Map());
 for(const {i,j,G} of n.edges) {
  diag[i]+=G;diag[j]+=G;rows[i].set(j,(rows[i].get(j)||0)-G);rows[j].set(i,(rows[j].get(i)||0)-G);
 }
 const order=n.order??(n.order=ordering(n)),columns=[],weights=[];
 for(const p of order) {
  if(!(diag[p]>0))throw Error('Non-positive thermal matrix pivot');
  const neighbors=[...rows[p].keys()],values=neighbors.map(i=>rows[p].get(i));
  columns[p]=Int32Array.from(neighbors);weights[p]=Float64Array.from(values,v=>v/diag[p]);
  for(let a=0;a<neighbors.length;a++) {
   const i=neighbors[a],v=values[a];diag[i]-=v*v/diag[p];rows[i].delete(p);
   for(let b=a+1;b<neighbors.length;b++) {
    const j=neighbors[b],entry=(rows[i].get(j)||0)-v*values[b]/diag[p];
    rows[i].set(j,entry);rows[j].set(i,entry);
   }
  }
  rows[p].clear();
 }
 function solve(rhs) {
  const y=Float64Array.from(rhs);
  for(const p of order)for(let k=0;k<columns[p].length;k++)y[columns[p][k]]-=weights[p][k]*y[p];
  for(const p of order)y[p]/=diag[p];
  for(let j=N-1;j>=0;j--) {
   const p=order[j];for(let k=0;k<columns[p].length;k++)y[p]-=weights[p][k]*y[columns[p][k]];
  }
  return y;
 }
 const rhs=new Float64Array(N);rhs[n.heaterIndex]=1;const sourceResponse=solve(rhs);
 const f={solve,sourceResponse,h};n.cache.set(key,f);
 if(n.cache.size>8)n.cache.delete(n.cache.keys().next().value);
 return f;
}
export function networkEnergy(n,T,ambientC) {
 return n.capacity.reduce((s,c,i)=>s+c*(T[i]-ambientC),0);
}
export function stepNetwork(n,T,control,h,ambientC) {
 const f=factorNetwork(n,h),rhs=Float64Array.from(T,(t,i)=>n.capacity[i]/h*t+n.loss[i]*ambientC);
 const next=f.solve(rhs),j=n.heaterIndex,target=ambientC+control.target01*(85-ambientC);
 const unconstrained=25*(target-next[j])/(1+25*f.sourceResponse[j]);
 const power=control.power?Math.max(0,Math.min(180,unconstrained)):0;
 for(let i=0;i<next.length;i++)next[i]+=f.sourceResponse[i]*power;
 const loss=n.loss.reduce((s,G,i)=>s+G*(next[i]-ambientC),0);
 return {T:next,power,loss};
}
