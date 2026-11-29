// Spherical-cap model drafted with gpt-6-astra and verified locally.
// optics/surfaces.js — local coordinates, millimetres, radians.
// traceLens expects a ray starting outside the glass.
const EPS = 1e-7;
const add = (a,b) => a.map((v,i) => v+b[i]);
const sub = (a,b) => a.map((v,i) => v-b[i]);
const mul = (a,k) => a.map(v => v*k);
const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
const unit = a => {
  const n = Math.hypot(...a);
  if (!(n > 0)) throw Error("Zero direction");
  return mul(a,1/n);
};

export function makeLens(g) {
  const {radius:R, thickness:t, aperture:A, index:n} = g;
  const shape = g.shape ?? "biconvex";
  if (!["biconvex","biconcave"].includes(shape)) throw Error("Unknown shape");
  const sign = shape === "biconvex" ? 1 : -1;
  const radii = g.radii ? [...g.radii] : [sign*R,-sign*R];
  if (![t,A,n].every(Number.isFinite) || t <= 0 || A <= 0 || n <= 1 ||
      radii.length !== 2 ||
      radii.some(r => !Number.isFinite(r) || Math.abs(r) < A))
    throw Error("Invalid spherical lens");
  const L = {thickness:t, aperture:A, index:n, radii, vertices:[-t/2,t/2]};
  // Thickness is monotonic with radius for these signed spherical profiles.
  if (profile(L,1,A) < profile(L,0,A)) throw Error("Crossing surfaces");
  return L;
}

// The SAME bounded profile supplies mesh vertices and cap selection.
// Rationalized sag avoids subtracting two nearly equal radii.
export function profile(L, face, rho) {
  const R = L.radii[face], a = Math.abs(R);
  if (rho < 0 || rho > L.aperture) throw Error("Outside aperture");
  const q = Math.sqrt(Math.max(0,a*a-rho*rho));
  return L.vertices[face] + Math.sign(R)*rho*rho/(a+q);
}

export function outwardNormal(L, face, p) {
  const R = L.radii[face], side = face === 0 ? -1 : 1;
  const c = [L.vertices[face]+R,0,0];
  return unit(mul(sub(p,c),-side*Math.sign(R)));
}

function roots(a,b,c) { // a*t² + 2*b*t + c = 0
  if (Math.abs(a) < 1e-20) return [];
  const disc = b*b-a*c;
  if (disc < 0) return [];
  const q = -b-(b >= 0 ? 1 : -1)*Math.sqrt(disc);
  return q === 0 ? [-b/a] : [q/a,c/q].sort((x,y) => x-y);
}

export function intersectCap(L, face, origin, direction, minT=EPS) {
  const d = unit(direction), R = L.radii[face];
  const c = [L.vertices[face]+R,0,0], oc = sub(origin,c);
  for (const t of roots(1,dot(oc,d),dot(oc,oc)-R*R)) {
    if (t <= minT) continue;
    const p = add(origin,mul(d,t)), rho = Math.hypot(p[1],p[2]);
    if (rho > L.aperture+EPS) continue;
    // Reject the opposite hemisphere even when both sphere roots are ahead.
    if (Math.abs(p[0]-profile(L,face,Math.min(rho,L.aperture))) > EPS)
      continue;
    return {t,point:p,normal:outwardNormal(L,face,p),face};
  }
  return null;
}

// Includes the physical edge so a ray cannot enter/escape via a hidden barrel.
export function intersectBoundary(L, origin, direction, minT=EPS) {
  const d = unit(direction);
  const hits = [0,1].map(f => intersectCap(L,f,origin,d,minT)).filter(Boolean);
  const A = L.aperture;
  const lo = profile(L,0,A), hi = profile(L,1,A);
  const a = d[1]**2+d[2]**2;
  const b = origin[1]*d[1]+origin[2]*d[2];
  const c = origin[1]**2+origin[2]**2-A*A;
  for (const t of roots(a,b,c)) {
    if (t <= minT) continue;
    const p = add(origin,mul(d,t));
    if (p[0] >= lo-EPS && p[0] <= hi+EPS)
      hits.push({t,point:p,normal:unit([0,p[1],p[2]]),face:"edge"});
  }
  return hits.sort((a,b) => a.t-b.t)[0] ?? null;
}

export function refract(direction, normal, n1, n2) {
  const d = unit(direction);
  let N = unit(normal);
  if (dot(d,N) > 0) N = mul(N,-1);
  const eta = n1/n2, c = -dot(d,N);
  const k = 1-eta*eta*(1-c*c);
  if (k < -1e-14) return null; // total internal reflection
  return unit(add(mul(d,eta),mul(N,eta*c-Math.sqrt(Math.max(0,k)))));
}

export function traceLens(L, origin, direction, ambientIndex=1) {
  const d = unit(direction), entry = intersectBoundary(L,origin,d);
  if (!entry || entry.face === "edge" || dot(d,entry.normal) >= 0) return null;
  const inside = refract(d,entry.normal,ambientIndex,L.index);
  if (!inside) return null;
  const exit = intersectBoundary(L,entry.point,inside);
  if (!exit || exit.face === "edge" || dot(inside,exit.normal) <= 0) return null;
  const out = refract(inside,exit.normal,L.index,ambientIndex);
  return out ? {origin:exit.point,direction:out} : null;
}

// Paraxial thick-lens effective focal length, not vertex-to-focus distance.
export function effectiveFocalLength(L, ambientIndex=1) {
  const m = L.index/ambientIndex, [R1,R2] = L.radii;
  const power = (m-1)*(1/R1-1/R2+(m-1)*L.thickness/(m*R1*R2));
  return 1/power;
}

// Plain arrays: directly consumable by THREE.BufferGeometry.
// Analytic cap normals; duplicated edge vertices preserve the sharp rim.
export function tessellate(L, segments=96, rings=24) {
  if (!Number.isInteger(segments) || segments < 3 ||
      !Number.isInteger(rings) || rings < 1) throw Error("Invalid mesh resolution");
  const positions=[], normals=[], indices=[];
  const vertex = (p,n) => {
    const i = positions.length/3;
    positions.push(...p); normals.push(...n); return i;
  };
  for (const face of [0,1]) {
    const tri = (a,b,c) => indices.push(...(face ? [a,b,c] : [a,c,b]));
    const center = vertex([profile(L,face,0),0,0],[face ? 1 : -1,0,0]);
    let previous = null;
    for (let j=1;j<=rings;j++) {
      const rho = L.aperture*j/rings, row=[];
      for (let i=0;i<segments;i++) {
        const a = 2*Math.PI*i/segments;
        const p = [profile(L,face,rho),rho*Math.cos(a),rho*Math.sin(a)];
        row.push(vertex(p,outwardNormal(L,face,p)));
      }
      for (let i=0;i<segments;i++) {
        const k = (i+1)%segments;
        if (!previous) tri(center,row[i],row[k]);
        else {
          tri(previous[i],row[i],row[k]);
          tri(previous[i],row[k],previous[k]);
        }
      }
      previous = row;
    }
  }
  const edge=[];
  for (let i=0;i<segments;i++) {
    const a = 2*Math.PI*i/segments, y = Math.cos(a), z = Math.sin(a);
    edge.push([0,1].map(f => vertex(
      [profile(L,f,L.aperture),L.aperture*y,L.aperture*z],[0,y,z])));
  }
  for (let i=0;i<segments;i++) {
    const k = (i+1)%segments, [a,b] = edge[i], [c,d] = edge[k];
    indices.push(a,c,b,c,d,b);
  }
  return {positions,normals,indices};
}

