// ASHFALL BOMBER main: input, sortie state machine, particles, fire
// spread, objectives and the frame loop. One job: run the game.
'use strict';
var AB = window.AB || (window.AB = {});

var canvas = document.getElementById('game');
var ctx = canvas.getContext('2d');
var params = new URLSearchParams(window.location.search);
var shotMode = params.get('shot');

var state = null;
var keys = {};
var mouse = { x: 0.5, y: 0.5, active: false, lastMove: -10 };

function newSortie() {
  return {
    mode: 'title',
    plane: AB.newPlane(),
    fires: AB.makeFires(),
    cabins: AB.makeCabins(),
    particles: [],
    time: 0, timer: 300, score: 0, drops: 0,
    wind: { x: 2.5, z: 0.6 },
    objective: 'TAKE OFF FROM THE STRIP',
    missionStep: 1, message: '', flash: '', flashUntil: 0,
    target: null, dropMarker: null, heat: 0,
    result: '', resultText: '', stars: 0, alarmAt: 0, scoopSoundAt: 0
  };
}
state = newSortie();

function flash(text, seconds) {
  state.flash = text;
  state.flashUntil = state.time + (seconds || 2.4);
}

function spawnParticles(kind, x, y, z, count, spread, up, life, size) {
  for (var i = 0; i < count; i++) {
    state.particles.push({
      kind: kind,
      x: x + (Math.random() - 0.5) * spread,
      y: y + Math.random() * 4,
      z: z + (Math.random() - 0.5) * spread,
      vx: (Math.random() - 0.5) * spread * 0.5,
      vy: up * (0.5 + Math.random()),
      vz: (Math.random() - 0.5) * spread * 0.5,
      life: life * (0.6 + Math.random() * 0.8),
      size: size * (0.7 + Math.random() * 0.7)
    });
  }
  if (state.particles.length > 900) {
    state.particles.splice(0, state.particles.length - 900);
  }
}

function updateParticles(dt) {
  var kept = [];
  for (var i = 0; i < state.particles.length; i++) {
    var pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) continue;
    if (pt.kind === 'water') pt.vy -= 34 * dt;
    if (pt.kind === 'steam' || pt.kind === 'smoke') pt.vy += 3 * dt;
    pt.x += (pt.vx + state.wind.x * 0.6) * dt;
    pt.y += pt.vy * dt;
    pt.z += (pt.vz + state.wind.z * 0.6) * dt;
    kept.push(pt);
  }
  state.particles = kept;
}

// Fires grow, lean on the cabins, and die down under steam.
function updateFires(dt) {
  state.fires.forEach(function (f) {
    if (f.steam > 0) f.steam = Math.max(0, f.steam - dt * 0.16);
    if (f.out) return;
    f.intensity = Math.min(130, f.intensity + dt * 0.55);
    f.radius = 46 * f.size * (0.72 + f.intensity / 150);
    state.cabins.forEach(function (c) {
      if (c.health <= 0) return;
      var d = Math.hypot(f.x - c.x, f.z - c.z);
      if (d < f.radius + 95) {
        c.health = Math.max(0, c.health - dt * 2.6);
        if (c.health === 0) {
          flash(c.name + ' LOST TO THE FIRE', 3.2);
          state.score = Math.max(0, state.score - 500);
          AB.Audio.thud();
        }
      }
    });
    if (Math.random() < dt * 6) {
      spawnParticles('ember', f.x, AB.terrainHeight(f.x, f.z) + 26, f.z,
        2, f.radius, 16, 1.6, 1.6);
    }
  });
}

function currentObjective() {
  var p = state.plane;
  var out = AB.firesOut(state.fires);
  if (!p.airborne && out === 0 && state.drops === 0 && p.tank < 10) {
    return { step: 1, text: 'TAKE OFF - W FOR POWER',
      target: { x: AB.WORLD.runway.x, z: -420, label: 'CLIMB OUT', color: '#aee6ff' } };
  }
  if (out >= state.fires.length) {
    return { step: 3, text: 'LAND AT THE VALLEY STRIP',
      target: { x: AB.WORLD.runway.x, z: -760, label: 'VALLEY STRIP', color: '#aee6ff' } };
  }
  if (p.tank < 55) {
    return { step: 1, text: 'SKIM THE LAKE TO FILL UP',
      target: { x: AB.WORLD.lake.x, z: AB.WORLD.lake.z, label: 'SCOOP THE LAKE', color: '#7ad4ff' } };
  }
  var fire = AB.nearestFire(state.fires, state.cabins, p.x, p.z);
  return { step: 2, text: 'DROP ON THE NEAREST FIRE',
    target: fire ? { x: fire.x, z: fire.z, label: 'FIRE - SPACE TO DROP', color: '#ffd23e' } : null };
}

function endSortie(result, text) {
  state.mode = 'debrief';
  state.result = result;
  state.resultText = text;
  var cabinsSaved = state.cabins.filter(function (c) { return c.health > 0; }).length;
  if (result === 'win') {
    state.score += Math.round(state.timer) * 4 + cabinsSaved * 300 +
      Math.round(state.plane.hull) * 3;
    state.stars = 1 + (cabinsSaved >= 3 ? 1 : 0) +
      (state.timer > 70 && state.plane.hull > 45 ? 1 : 0);
    AB.Audio.fanfare();
  } else {
    state.stars = AB.firesOut(state.fires) >= 4 ? 1 : 0;
    AB.Audio.thud();
  }
}

function dropWater() {
  var strength = AB.releaseWater(state.plane);
  if (strength <= 0) {
    if (state.plane.airborne) flash('TANK EMPTY - SKIM THE LAKE', 1.8);
    return;
  }
  state.drops++;
  var p = state.plane;
  var impact = AB.dropImpact(p, state.wind);
  // A sheet of water leaves the belly doors along the flight path.
  for (var i = 0; i < 130; i++) {
    var back = i / 130;
    state.particles.push({
      kind: 'water',
      x: p.x - Math.sin(p.heading) * back * 46 + (Math.random() - 0.5) * 9,
      y: p.y - 6 - back * 8,
      z: p.z - Math.cos(p.heading) * back * 46 + (Math.random() - 0.5) * 9,
      vx: Math.sin(p.heading) * p.speed * 0.82,
      vy: p.vy - 3 - Math.random() * 4,
      vz: Math.cos(p.heading) * p.speed * 0.82,
      life: 2.6, size: 2.6
    });
  }
  AB.Audio.drop();
  setTimeout(function () {
    if (state.mode !== 'play') return;
    var res = AB.applySplash(state.fires, impact.x, impact.z, strength);
    spawnParticles('steam', impact.x, AB.terrainHeight(impact.x, impact.z) + 14,
      impact.z, 42, 90, 15, 2.4, 5);
    spawnParticles('spray', impact.x, AB.terrainHeight(impact.x, impact.z) + 8,
      impact.z, 30, 110, 10, 1.1, 2.4);
    if (res.points > 0) {
      state.score += res.points;
      AB.Audio.splash();
      if (res.putOut > 0) {
        flash('FIRE OUT! +' + res.points, 2.6);
        AB.Audio.objective();
      } else {
        flash('GOOD HIT +' + res.points, 1.8);
      }
    } else {
      flash('MISSED - LEAD THE FIRE', 1.8);
    }
  }, 620);
}

function readInput() {
  var bank = 0, pitch = 0, throttleDelta = 0;
  if (keys['a'] || keys['arrowleft']) bank -= 1;
  if (keys['d'] || keys['arrowright']) bank += 1;
  if (keys['arrowup']) pitch += 1;
  if (keys['arrowdown']) pitch -= 1;
  if (keys['w'] || keys['shift']) throttleDelta += 1;
  if (keys['s'] || keys['control']) throttleDelta -= 1;
  if (bank === 0 && pitch === 0 && mouse.active && state.time - mouse.lastMove < 6) {
    bank = AB.clamp((mouse.x - 0.5) * 2.6, -1, 1);
    pitch = AB.clamp((0.5 - mouse.y) * 2.2, -1, 1);
    if (Math.abs(bank) < 0.08) bank = 0;
    if (Math.abs(pitch) < 0.08) pitch = 0;
  }
  return { bank: bank, pitch: pitch, throttleDelta: throttleDelta };
}

function stepGame(dt) {
  state.time += dt;
  state.wind.x = 2.6 + Math.sin(state.time * 0.11) * 2.1;
  state.wind.z = 0.7 + Math.cos(state.time * 0.07) * 0.8;
  var events = [];
  AB.stepPlane(state.plane, readInput(), dt, state.wind, events);
  events.forEach(function (ev) {
    if (ev === 'takeoff') { flash('AIRBORNE - HEAD FOR THE LAKE', 2.4); AB.Audio.objective(); }
    if (ev === 'tankfull') { flash('TANK FULL - GO DOUSE A FIRE', 2.4); AB.Audio.objective(); }
    if (ev === 'scrape') { flash('HULL DAMAGE!', 1.6); AB.Audio.thud(); }
    if (ev === 'landed') {
      if (AB.firesOut(state.fires) >= state.fires.length) {
        endSortie('win', 'Every fire is out and Fire 7 is home before dark.');
      } else {
        flash('TOUCHDOWN - REFUEL AND GO AGAIN', 2.4);
      }
    }
  });
  var p = state.plane;
  if (p.scooping) {
    var sideX = Math.cos(p.heading) * 27, sideZ = -Math.sin(p.heading) * 27;
    spawnParticles('spray', p.x + sideX - Math.sin(p.heading) * 20,
      AB.WORLD.lake.level + 4, p.z + sideZ - Math.cos(p.heading) * 20, 4, 16, 14, 0.9, 2.6);
    spawnParticles('spray', p.x - sideX - Math.sin(p.heading) * 20,
      AB.WORLD.lake.level + 4, p.z - sideZ - Math.cos(p.heading) * 20, 4, 16, 14, 0.9, 2.6);
    if (state.time - state.scoopSoundAt > 0.5) {
      state.scoopSoundAt = state.time;
      AB.Audio.scoop();
    }
  }
  state.heat = AB.heatDamage(p, state.fires, dt);
  updateFires(dt);
  updateParticles(dt);

  var obj = currentObjective();
  state.objective = obj.text;
  state.missionStep = obj.step;
  state.target = obj.target;
  state.dropMarker = (p.airborne && p.tank >= 12) ? AB.dropImpact(p, state.wind) : null;

  if (p.stalled && state.time - state.alarmAt > 0.55) {
    state.alarmAt = state.time;
    AB.Audio.alarm();
  }
  state.timer -= dt;
  if (p.hull <= 0) endSortie('lost', 'Fire 7 came apart over the valley. The fires burn on.');
  else if (state.timer <= 0) {
    state.timer = 0;
    endSortie('lost', 'Darkness fell with fires still burning in the pines.');
  } else if (state.cabins.every(function (c) { return c.health <= 0; })) {
    endSortie('lost', 'Every cabin was lost. There is nothing left to save.');
  }
  AB.Audio.update(p, state.heat, true);
}

function render() {
  AB.renderScene(ctx, state);
  if (state.mode === 'title') {
    AB.drawTitle(ctx, state);
  } else if (state.mode === 'debrief') {
    AB.drawDebrief(ctx, state);
  } else {
    AB.drawHud(ctx, state);
    if (state.mode === 'pause') AB.drawPause(ctx);
  }
}

// --- Staged scenes for screenshots: deterministic, no physics. ---
function stageScene(name) {
  state = newSortie();
  var p = state.plane;
  state.mode = 'play';
  state.time = 42;
  if (name === 'cover') {
    p.x = 60; p.y = 172; p.z = -60; p.heading = 0.14; p.bank = -0.14;
    p.pitch = 0.05; p.speed = 57; p.throttle = 0.78; p.airborne = true;
    p.tank = 86; p.fuel = 74; p.hull = 92; p.propSpin = 2.2;
    state.score = 2480; state.timer = 252; state.drops = 2;
    state.fires[5].out = true; state.fires[5].intensity = 0;
    flash('TANK LOADED - LINE UP THE DROP', 99);
  } else if (name === 'title') {
    p.x = 190; p.y = 96; p.z = -430; p.heading = -0.22; p.bank = 0.12;
    p.speed = 52; p.throttle = 0.7; p.airborne = true; p.tank = 40;
    p.fuel = 96; p.hull = 100; p.propSpin = 1.1;
    state.mode = 'title';
  } else if (name === 'play') {
    p.x = -430; p.y = 21; p.z = -120; p.heading = 0.06; p.bank = 0.05;
    p.pitch = 0.02; p.speed = 49; p.throttle = 0.86; p.airborne = true;
    p.tank = 46; p.fuel = 82; p.hull = 97; p.scooping = true; p.propSpin = 3.4;
    state.score = 1150; state.timer = 271; state.drops = 1;
    for (var i = 0; i < 90; i++) {
      var lat = (i % 2 === 0 ? 1 : -1) * (24 + AB.hash2(i, 3) * 22);
      state.particles.push({
        kind: 'spray',
        x: p.x - Math.sin(p.heading) * (14 + i * 0.85) + Math.cos(p.heading) * lat,
        y: AB.WORLD.lake.level + 3 + AB.hash2(i, 5) * 17,
        z: p.z - Math.cos(p.heading) * (14 + i * 0.85) - Math.sin(p.heading) * lat,
        vx: 0, vy: 0, vz: 0, life: 9, size: 2.8
      });
    }
  } else if (name === 'end') {
    p.x = 120; p.y = 210; p.z = 520; p.heading = -0.35; p.bank = 0.2;
    p.speed = 54; p.throttle = 0.66; p.airborne = true; p.tank = 0;
    p.fuel = 38; p.hull = 81; p.propSpin = 0.6;
    state.fires.forEach(function (f) { f.out = true; f.intensity = 0; f.steam = 0.7; });
    state.score = 9640; state.timer = 96; state.drops = 9;
    state.mode = 'debrief';
    state.result = 'win';
    state.resultText = 'Every fire is out and Fire 7 is home before dark.';
    state.stars = 3;
  }
  var obj = currentObjective();
  state.objective = obj.text;
  state.missionStep = obj.step;
  state.target = obj.target;
  state.dropMarker = (p.airborne && p.tank >= 12) ? AB.dropImpact(p, state.wind) : null;
  if (name === 'cover') {
    state.objective = 'DROP ON THE NEAREST FIRE';
    state.missionStep = 2;
    state.target = { x: state.fires[0].x, z: state.fires[0].z,
      label: 'FIRE - SPACE TO DROP', color: '#ffd23e' };
  }
  render();
}

function startSortie() {
  var keepMode = 'play';
  state = newSortie();
  state.mode = keepMode;
  AB.Audio.start();
  flash('W FOR POWER - ROTATE AT 65 KT', 3);
}

// --- Input wiring. ---
window.addEventListener('keydown', function (e) {
  var key = e.key.toLowerCase();
  keys[key] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(key) >= 0) {
    e.preventDefault();
  }
  if (shotMode) return;
  if (key === 'enter' && (state.mode === 'title' || state.mode === 'debrief')) startSortie();
  else if (key === 'r' && state.mode !== 'title') startSortie();
  else if (key === 'p' && (state.mode === 'play' || state.mode === 'pause')) {
    state.mode = state.mode === 'play' ? 'pause' : 'play';
  } else if (key === 'm') {
    AB.Audio.start();
    flash(AB.Audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.4);
  } else if (key === ' ' && state.mode === 'play') {
    AB.Audio.start();
    dropWater();
  }
});
window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', function (e) {
  var rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) / rect.width;
  mouse.y = (e.clientY - rect.top) / rect.height;
  mouse.active = true;
  mouse.lastMove = state.time;
});
canvas.addEventListener('mousedown', function () {
  AB.Audio.start();
  if (shotMode) return;
  if (state.mode === 'title' || state.mode === 'debrief') startSortie();
  else if (state.mode === 'play') dropWater();
});

// Debug handle for automated playtests (read-only snapshot + start).
window.ASHFALL = {
  snapshot: function () {
    var p = state.plane;
    return {
      mode: state.mode, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
      speed: Math.round(p.speed), tank: Math.round(p.tank),
      fuel: Math.round(p.fuel), hull: Math.round(p.hull),
      airborne: p.airborne, score: state.score, drops: state.drops,
      firesOut: AB.firesOut(state.fires), timer: Math.round(state.timer),
      objective: state.objective
    };
  },
  start: startSortie,
  drop: dropWater,
  teleport: function (x, y, z, heading, speed, tank) {
    var p = state.plane;
    p.x = x; p.y = y; p.z = z; p.heading = heading; p.speed = speed;
    p.tank = tank; p.airborne = true; p.throttle = 0.8;
  }
};

if (shotMode) {
  stageScene(shotMode);
} else {
  // Title backdrop: the bomber already on patrol over the valley.
  stageScene('title');
  state.mode = 'title';
  var last = performance.now();
  var frame = function (now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.mode === 'play') {
      stepGame(dt);
    } else if (state.mode === 'title') {
      state.time += dt;
      var p = state.plane;
      p.heading = -0.22 + Math.sin(state.time * 0.16) * 0.3;
      p.x += Math.sin(p.heading) * p.speed * dt * 0.35;
      p.z += Math.cos(p.heading) * p.speed * dt * 0.35;
      p.propSpin += dt * 30;
      if (p.z > 500) { p.z = -430; p.x = 190; }
      var obj = currentObjective();
      state.objective = obj.text; state.target = obj.target;
    } else {
      state.time += dt;
      updateParticles(dt);
      AB.Audio.update(state.plane, 0, false);
    }
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
