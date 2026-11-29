export const TASK_ID = 'hydrostatic-density';

export const FRONT = {
  horizontal: 12, vertical: 15, zoom: 1.55,
  target: [-28, 40, 165]
};

export const G = Object.freeze({
  tankX: Object.freeze([-130, 130]),
  tankY: 60,
  floorZ: 22,
  rimZ: 132,
  insideWidth: 100,
  insideDepth: 76,
  xMin: -130,
  xMax: 130,
  zMin: 38,
  zMax: 175,
  traversePitch: 20,
  hoistPitch: 12,
  traverseClearance: 25,
  referenceDensity: 998,
  cableTop: 251,
  wireRadius: 2.8,
  wireDensity: 7850,
  referenceTemperature: 20,
  airDensity: 1.204,
  temperatureZero: 0.18,
  temperatureGain: 0.0025,
  bathMinimum: 28,
  bathMaximum: 52,
  temperaturePitch: 2,
  standardLoads: Object.freeze([0, 100, 200, 300]),
  penetrationTolerance: 0.01
});

export const TRANSFER_FRAME = [
  {size:[450,4,8],pos:[85,86,270]},
  {size:[450,4,8],pos:[85,98,270]},
  {size:[8,42,246],pos:[310,138,147]},
  {size:[34,54,8],pos:[310,138,20]},
  {size:[16,58,8],pos:[310,119,270]}
];

export function bathInstrumentParts(index) {
  const x=G.tankX[index],probeX=x+G.insideWidth/2-9;
  return [
    {kind:'cylinder',size:[4,4,93],pos:[probeX,G.tankY+22,91]},
    {kind:'box',size:[4,28,4],pos:[probeX,G.tankY+36,137.5]},
    {kind:'box',size:[43,18,20],pos:[probeX,G.tankY+50,145]},
    ...[0,7,14].map(dz=>({kind:'ring',innerRadius:4,
      size:[12,12,3],pos:[x-42,G.tankY+25,40+dz]})),
    {kind:'cylinder',size:[4,4,83],pos:[x-42,G.tankY+25,83]}
  ];
}

export function transferHeadParts(specimen,bottom=G.zMax) {
  const hw=specimen.kind==='cylinder'?specimen.radius:specimen.width/2;
  const railTop=TRANSFER_FRAME[0].pos[2]+TRANSFER_FRAME[0].size[2]/2;
  const headZ=bottom+specimen.height+8;
  const stemLength=railTop-headZ-9.5;
  return [
    {kind:'cylinder',size:[4,4,stemLength],pos:[0,92,9.5+stemLength/2]},
    {kind:'box',size:[14,16,4],pos:[0,92,railTop+2-headZ]},
    {kind:'box',size:[2,27,3],pos:[0,79.5,8]},
    {kind:'box',size:[2*hw+4,5,3],pos:[0,67,8]},
    ...[-1,1].flatMap(side=>[
      {kind:'box',size:[2,14,8],pos:[side*(hw+1),63.5,-12]},
      {kind:'box',size:[2,5,18],pos:[side*(hw+1),67,1]}
    ])
  ];
}
