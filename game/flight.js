// ASHFALL BOMBER flight model: the water bomber, its tank, fuel, hull,
// stall, scooping, dropping and landing. One job: how the plane behaves.
'use strict';
var AB = window.AB || (window.AB = {});

AB.newPlane = function () {
  return {
    x: AB.WORLD.runway.x, y: AB.WORLD.runway.level + 3, z: -920,
    heading: 0, pitch: 0, bank: 0, vy: 0,
    speed: 0, throttle: 0, airborne: false, landed: false,
    tank: 0, fuel: 100, hull: 100, scooping: false, stalled: false,
    propSpin: 0, gearDown: true
  };
};

// input: {bank:-1..1, pitch:-1..1, throttleDelta, drop}
AB.stepPlane = function (p, input, dt, wind, events) {
  var clamp = AB.clamp;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.72, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;

  var targetBank = input.bank * 0.95;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.2);
  var targetPitch = input.pitch * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

  // Turn rate grows with bank, shrinks a little at high speed.
  if (p.airborne) {
    p.heading += Math.sin(p.bank) * dt * (52 / Math.max(26, p.speed)) * 1.55;
  } else if (p.speed > 4) {
    p.heading += input.bank * dt * 0.35; // taxi steering
  }

  // Speed: thrust against drag, gravity along the flight path, tank drag.
  var accel = p.throttle * 17.5 - p.speed * 0.115 - Math.sin(p.pitch) * 13.5;
  if (p.scooping) accel -= 6.5;
  if (!p.airborne) accel -= 2.2; // rolling resistance
  p.speed = clamp(p.speed + accel * dt, 0, 82);

  p.stalled = p.airborne && p.speed < 27;
  var liftVy = Math.sin(p.pitch) * p.speed * 0.92;
  if (p.stalled) liftVy -= (27 - p.speed) * 0.85;
  if (p.airborne) p.vy += (liftVy - p.vy) * Math.min(1, dt * 2.4);
  else p.vy = 0;

  var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  p.x += (fx * p.speed + wind.x) * dt;
  p.z += (fz * p.speed + wind.z) * dt;
  p.y += p.vy * dt;
  p.propSpin += dt * (6 + p.throttle * 46);
  p.fuel = clamp(p.fuel - dt * (0.16 + p.throttle * 0.34), 0, 100);

  var ground = AB.terrainHeight(p.x, p.z);
  var overWater = AB.overLake(p.x, p.z);
  var surface = overWater ? AB.WORLD.lake.level : ground;

  // Scooping: skim the lake low and steady and the tank fills fast.
  p.scooping = false;
  if (p.airborne && overWater && p.y - surface < 24 && p.speed > 30 && p.speed < 66) {
    p.scooping = true;
    if (p.tank < 100) {
      p.tank = clamp(p.tank + dt * 36, 0, 100);
      if (p.tank >= 100) events.push('tankfull');
    }
    if (p.y < surface + 7) { p.y = surface + 7; p.vy = Math.max(p.vy, 0); }
  }

  // Touchdown, scrape or crash.
  if (p.y <= surface + 3) {
    var sink = -p.vy;
    if (!p.airborne) {
      p.y = surface + 3;
      if (p.speed > 33 && p.pitch > 0.03) { p.airborne = true; events.push('takeoff'); }
    } else if (AB.onRunway(p.x, p.z, 6) && sink < 9 && Math.abs(p.bank) < 0.5) {
      p.airborne = false; p.landed = true; p.y = surface + 3; p.vy = 0;
      p.pitch *= 0.4;
      events.push('landed');
    } else if (overWater && sink < 7 && p.speed > 26) {
      p.y = surface + 7; p.vy = Math.max(p.vy, 1.5); // hull skips on the lake
      p.hull = clamp(p.hull - dt * 4, 0, 100);
    } else {
      p.hull = clamp(p.hull - (10 + sink * 5 + Math.abs(p.bank) * 22), 0, 100);
      p.y = surface + 9; p.vy = Math.abs(p.vy) * 0.35 + 3;
      p.speed *= 0.72;
      events.push('scrape');
    }
  } else if (p.y > surface + 14) {
    p.landed = false;
  }
  if (!p.airborne && p.speed < 1 && p.throttle < 0.05) p.speed = 0;
  // On the strip the tanks refill and the crew patches the hull.
  if (!p.airborne && AB.onRunway(p.x, p.z, 10) && p.speed < 12) {
    p.fuel = clamp(p.fuel + dt * 9, 0, 100);
    p.hull = clamp(p.hull + dt * 3.5, 0, 100);
  }
  // Soft world edge: nudge the pilot back into the valley.
  p.x = clamp(p.x, AB.WORLD.minX + 60, AB.WORLD.maxX - 60);
  p.z = clamp(p.z, AB.WORLD.minZ + 60, AB.WORLD.maxZ - 60);
  p.y = clamp(p.y, 4, 720);
};

// Heat and smoke hurt the hull when the bomber works low over a fire.
AB.heatDamage = function (p, fires, dt) {
  var worst = 0;
  for (var i = 0; i < fires.length; i++) {
    var f = fires[i];
    if (f.out) continue;
    var d = Math.hypot(f.x - p.x, f.z - p.z);
    var agl = p.y - AB.terrainHeight(p.x, p.z);
    if (d < f.radius + 70 && agl < 130) {
      worst = Math.max(worst, (1 - d / (f.radius + 70)) * (1 - agl / 160));
    }
  }
  if (worst > 0) p.hull = AB.clamp(p.hull - worst * dt * 7.5, 0, 100);
  return worst;
};

// Where a dropped load lands, for the reticle and the splash check.
AB.dropImpact = function (p, wind) {
  var x = p.x, y = p.y - 4, z = p.z;
  var vx = Math.sin(p.heading) * p.speed, vz = Math.cos(p.heading) * p.speed;
  var vy = p.vy - 2;
  for (var t = 0; t < 6; t += 0.08) {
    vy -= 34 * 0.08;
    x += (vx + wind.x) * 0.08; z += (vz + wind.z) * 0.08; y += vy * 0.08;
    if (y <= AB.terrainHeight(x, z) + 2) break;
  }
  return { x: x, z: z };
};

// A drop: returns litres-equivalent strength 0..1 of the load.
AB.releaseWater = function (p) {
  if (!p.airborne || p.tank < 12) return 0;
  var strength = p.tank / 100;
  p.tank = 0;
  return strength;
};

// Apply a splash at (x,z): returns points and fires newly put out.
AB.applySplash = function (fires, x, z, strength) {
  var points = 0, putOut = 0;
  for (var i = 0; i < fires.length; i++) {
    var f = fires[i];
    if (f.out) continue;
    var d = Math.hypot(f.x - x, f.z - z);
    var reach = f.radius + 78;
    if (d < reach) {
      var hit = (1 - d / reach) * strength;
      var before = f.intensity;
      f.intensity -= hit * 118;
      f.steam = 1;
      points += Math.round(hit * 420);
      if (f.intensity <= 0 && before > 0) {
        f.out = true; f.intensity = 0; putOut++;
        points += 650;
      }
    }
  }
  return { points: points, putOut: putOut };
};
