// ASHFALL BOMBER world: the pine valley, lake, strip, cabins and fires.
// One job: describe the place and answer geography questions about it.
'use strict';
var AB = window.AB || (window.AB = {});

AB.WORLD = {
  minX: -1700, maxX: 1700, minZ: -1300, maxZ: 1900,
  lake: { x: -400, z: 170, rx: 310, rz: 500, level: 3 },
  runway: { x: 190, z0: -980, z1: -540, halfWidth: 26, level: 7 },
  cabins: [
    { x: 275, z: 655, name: 'PINE CABIN', health: 100 },
    { x: 355, z: 735, name: 'RANGER HUT', health: 100 },
    { x: 215, z: 775, name: 'LOOKOUT', health: 100 },
    { x: -120, z: 1180, name: 'NORTH CAMP', health: 100 }
  ],
  fireSeeds: [
    { x: 130, z: 430, size: 1.0 },
    { x: -40, z: 800, size: 1.15 },
    { x: 330, z: 990, size: 1.25 },
    { x: -260, z: 1080, size: 1.0 },
    { x: 90, z: 1330, size: 1.35 },
    { x: 470, z: 330, size: 0.9 }
  ]
};

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, v) {
  var t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
// Deterministic hash noise so the valley is the same on every load.
function hash2(ix, iz) {
  var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
AB.clamp = clamp; AB.lerp = lerp; AB.smoothstep = smoothstep; AB.hash2 = hash2;

AB.lakeFactor = function (x, z) {
  var L = AB.WORLD.lake;
  var dx = (x - L.x) / L.rx, dz = (z - L.z) / L.rz;
  return dx * dx + dz * dz; // < 1 means over the water
};
AB.overLake = function (x, z) { return AB.lakeFactor(x, z) < 0.92; };

AB.onRunway = function (x, z, pad) {
  var R = AB.WORLD.runway;
  return Math.abs(x - R.x) < R.halfWidth + (pad || 0) &&
    z > R.z0 - (pad || 0) && z < R.z1 + (pad || 0);
};

// Terrain height: a flat valley floor, pine ridges east and west, a
// flattened lake basin and a levelled strip. All analytic, no assets.
AB.terrainHeight = function (x, z) {
  var side = Math.max(0, Math.abs(x) - 430) / 950;
  var h = 14 + side * side * 560;
  h += 26 * Math.sin(x * 0.004 + z * 0.0021) + 18 * Math.cos(z * 0.005 - x * 0.0016);
  h += Math.max(0, z - 1450) * 0.16;          // head of the valley rises
  h += Math.max(0, -z - 1050) * 0.10;         // and so does the south mouth
  var lf = AB.lakeFactor(x, z);
  if (lf < 1.45) {
    var t = smoothstep(1.45, 0.82, lf);
    h = lerp(h, AB.WORLD.lake.level - 2, t);
  }
  var R = AB.WORLD.runway;
  var rd = Math.max(Math.abs(x - R.x) - R.halfWidth,
    Math.max(R.z0 - z, z - R.z1), 0);
  if (rd < 130) h = lerp(R.level, h, smoothstep(0, 130, rd));
  return h;
};

// Fresh copies of the moving parts for a new sortie.
AB.makeFires = function () {
  return AB.WORLD.fireSeeds.map(function (s, i) {
    return {
      id: i, x: s.x, z: s.z, size: s.size,
      intensity: 62 + s.size * 30,   // 0..100+, water knocks it down
      radius: 46 * s.size, out: false, steam: 0, flicker: i * 1.7
    };
  });
};
AB.makeCabins = function () {
  return AB.WORLD.cabins.map(function (c) {
    return { x: c.x, z: c.z, name: c.name, health: 100 };
  });
};

// The fire the pilot should care about: nearest burning one, weighted
// toward any fire already threatening a cabin.
AB.nearestFire = function (fires, cabins, x, z) {
  var best = null, bestScore = 1e12;
  for (var i = 0; i < fires.length; i++) {
    var f = fires[i];
    if (f.out) continue;
    var d = Math.hypot(f.x - x, f.z - z);
    for (var j = 0; j < cabins.length; j++) {
      var cd = Math.hypot(f.x - cabins[j].x, f.z - cabins[j].z);
      if (cd < 260 && cabins[j].health > 0) d -= (260 - cd) * 1.4;
    }
    if (d < bestScore) { bestScore = d; best = f; }
  }
  return best;
};
AB.firesOut = function (fires) {
  return fires.filter(function (f) { return f.out; }).length;
};
