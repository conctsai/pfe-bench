// Conventional straight inside blades. The two leaves bypass in thickness;
// their ground knife edges lie on opposite sides of a 0.2 mm running gap.
export function knife(sign=1){
 const tri=[[0,.1],[1.5,.1],[1.5,3.1]];
 const points=[-26,-19].flatMap(y=>tri.map(([x,z])=>[sign*x,y,sign*z]));
 const faces=[[0,2,1],[3,4,5],[0,1,4],[0,4,3],[1,2,5],[1,5,4],[2,0,3],[2,3,5]];
 return {points,faces:faces.map(f=>[...f].reverse())};
}
export function insideJaw(sign=1){return {
 profile:[[.6,-1],[1.8,-1],[4,-7],[3,-17],[1.5,-26],[1.4,-26]].map(([x,y])=>[sign*x,y]),
 profileZ:sign*1.6,profileDepth:3,
 rootSize:[1.5,2,3],rootPosition:[sign*.75,-2,sign*1.6],braces:[],
};}
