export const FRONT = {
 horizontal: 12, vertical: 20, zoom: 2.05, target: [0, 25, 140]
};

export const G = Object.freeze({
 tank: Object.freeze([0, 65, 138]),
 tankRadius: 88,
 tankHeight: 208,
 vent: Object.freeze([45, 20, 257]),
 pump: Object.freeze([-170, -22, 58]),
 gauge: Object.freeze([172, -48, 161]),
 thermometer: Object.freeze([172, -48, 83])
});

// Shared construction dimensions, mm; the active tank cavity is cylindrical.
export const GLASS_MM = 4;
export const PUMP_BORE_MM = 28;
export const PUMP_STROKE_MM = 48;
