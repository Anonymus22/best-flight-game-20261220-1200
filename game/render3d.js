// ASHFALL BOMBER renderer: a hand-rolled painter 3D view of the valley
// at dusk. One job: project the world and draw terrain, water, fire,
// cabins, the strip and the bomber itself in chase view.
'use strict';
var AB = window.AB || (window.AB = {});

var VIEW = { w: 1280, h: 720, cx: 640, cy: 372, focal: 640 };

function makeCamera(plane) {
  var fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  var cam = {
    x: plane.x - fx * 52, y: plane.y + 17, z: plane.z - fz * 52,
    fx: fx, fy: -0.10 + plane.pitch * 0.35, fz: fz
  };
  var fl = Math.hypot(cam.fx, cam.fy, cam.fz);
  cam.fx /= fl; cam.fy /= fl; cam.fz /= fl;
  // Screen right when facing north is east; up completes the basis.
  cam.rx = cam.fz; cam.ry = 0; cam.rz = -cam.fx;
  var rl = Math.hypot(cam.rx, cam.rz) || 1;
  cam.rx /= rl; cam.rz /= rl;
  cam.ux = cam.fy * cam.rz - cam.fz * cam.ry;
  cam.uy = cam.fz * cam.rx - cam.fx * cam.rz;
  cam.uz = cam.fx * cam.ry - cam.fy * cam.rx;
  return cam;
}

function projector(cam) {
  return function (x, y, z) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    var depth = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (depth < 6) return null;
    var side = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    var up = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    return {
      x: VIEW.cx + side / depth * VIEW.focal,
      y: VIEW.cy - up / depth * VIEW.focal,
      depth: depth, scale: VIEW.focal / depth
    };
  };
}
AB.makeCamera = makeCamera;
AB.projector = projector;

function mixColor(a, b, t) {
  return 'rgb(' + Math.round(AB.lerp(a[0], b[0], t)) + ',' +
    Math.round(AB.lerp(a[1], b[1], t)) + ',' +
    Math.round(AB.lerp(a[2], b[2], t)) + ')';
}
var HAZE = [146, 86, 84];

function terrainColor(x, z, h, depth) {
  var lf = AB.lakeFactor(x, z);
  var col;
  if (lf < 0.98) {
    var sparkle = AB.hash2(Math.floor(x / 60), Math.floor(z / 60));
    col = sparkle > 0.82 ? [126, 190, 205] : [44, 104, 138];
    if (lf > 0.86) col = [86, 140, 160];
  } else if (h < 40) col = [62, 94, 52];
  else if (h < 130) col = [48, 82, 48];
  else if (h < 260) col = [40, 70, 46];
  else if (h < 400) col = [74, 72, 58];
  else col = [116, 96, 88];
  var v = 0.88 + AB.hash2(Math.floor(x / 100), Math.floor(z / 100)) * 0.24;
  col = [col[0] * v, col[1] * v, col[2] * v];
  var fog = AB.clamp((depth - 500) / 1900, 0, 0.78);
  return mixColor(col, HAZE, fog);
}

function drawSky(ctx, plane, time) {
  var g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#241a3d');
  g.addColorStop(0.34, '#5c2a4c');
  g.addColorStop(0.55, '#b34a3e');
  g.addColorStop(0.68, '#e87f3d');
  g.addColorStop(0.74, '#f2a54a');
  g.addColorStop(0.82, '#5a3a34');
  g.addColorStop(1, '#2c3a2c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Sun low in the west-northwest; slides across as the pilot turns.
  var sunBearing = Math.atan2(-0.85, 0.53);
  var diff = sunBearing - plane.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  var sunX = VIEW.cx + Math.tan(AB.clamp(diff, -1.2, 1.2)) * VIEW.focal;
  var sunY = 468 - plane.pitch * 160;
  var glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 340);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(0.18, 'rgba(255,150,70,0.55)');
  glow.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffe3a6';
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // Early stars and two ember-lit cloud bands.
  ctx.fillStyle = 'rgba(255,240,220,0.7)';
  for (var i = 0; i < 70; i++) {
    var sx = AB.hash2(i, 7) * VIEW.w, sy = AB.hash2(i, 13) * 210;
    ctx.globalAlpha = 0.25 + AB.hash2(i, 21) * 0.6;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  for (var band = 0; band < 3; band++) {
    ctx.fillStyle = band === 2 ? 'rgba(70,32,52,0.85)' : 'rgba(96,42,62,0.75)';
    ctx.beginPath();
    var baseY = 120 + band * 92;
    ctx.moveTo(0, baseY + 26);
    for (var px = 0; px <= VIEW.w; px += 64) {
      var wob = Math.sin(px * 0.006 + band * 2.4 + plane.heading * 3) * 16;
      ctx.lineTo(px, baseY + wob);
    }
    ctx.lineTo(VIEW.w, baseY + 34); ctx.lineTo(0, baseY + 34);
    ctx.closePath(); ctx.fill();
  }
  void time;
}

function drawTerrain(ctx, cam, project) {
  var step = 100, range = 1750;
  var x0 = Math.floor((cam.x - range) / step) * step;
  var z0 = Math.floor((cam.z - range) / step) * step;
  var quads = [];
  for (var x = x0; x < cam.x + range; x += step) {
    for (var z = z0; z < cam.z + range; z += step) {
      var cx = x + step / 2, cz = z + step / 2;
      var depth = (cx - cam.x) * cam.fx + (cz - cam.z) * cam.fz;
      if (depth < -80) continue;
      quads.push({ x: x, z: z, depth: depth });
    }
  }
  quads.sort(function (a, b) { return b.depth - a.depth; });
  for (var i = 0; i < quads.length; i++) {
    var q = quads[i];
    var corners = [
      [q.x, q.z], [q.x + step, q.z], [q.x + step, q.z + step], [q.x, q.z + step]
    ];
    var pts = [], hSum = 0;
    for (var c = 0; c < 4; c++) {
      var h = AB.terrainHeight(corners[c][0], corners[c][1]);
      hSum += h;
      // Clamp depth so quads crossing the camera plane still fill the
      // bottom of the frame instead of leaving a gap under the plane.
      var dx = corners[c][0] - cam.x, dy = h - cam.y, dz = corners[c][1] - cam.z;
      var depth = Math.max(10, dx * cam.fx + dy * cam.fy + dz * cam.fz);
      var side = dx * cam.rx + dy * cam.ry + dz * cam.rz;
      var up = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      pts.push({
        x: VIEW.cx + side / depth * VIEW.focal,
        y: VIEW.cy - up / depth * VIEW.focal
      });
    }
    ctx.fillStyle = terrainColor(q.x + step / 2, q.z + step / 2, hSum / 4, q.depth);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath(); ctx.fill();
  }
}

function poly(ctx, pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, project, time) {
  var R = AB.WORLD.runway;
  var seg = 55;
  for (var z = R.z0; z < R.z1; z += seg) {
    var pts = [
      project(R.x - R.halfWidth, R.level + 1, z),
      project(R.x + R.halfWidth, R.level + 1, z),
      project(R.x + R.halfWidth, R.level + 1, z + seg),
      project(R.x - R.halfWidth, R.level + 1, z + seg)
    ];
    if (pts.indexOf(null) >= 0) continue;
    poly(ctx, pts, '#4a4048');
    // Centreline dashes.
    var a = project(R.x, R.level + 1.4, z + 8);
    var b = project(R.x, R.level + 1.4, z + seg - 14);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,240,210,0.9)';
      ctx.lineWidth = Math.max(1, a.scale * 1.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Amber edge lights, blinking in sequence toward the threshold.
    var blink = (Math.floor(time * 2 + z / seg) % 4 === 0) ? 1 : 0.55;
    [-1, 1].forEach(function (side) {
      var lp = project(R.x + side * (R.halfWidth + 3), R.level + 2, z);
      if (!lp) return;
      ctx.fillStyle = 'rgba(255,180,70,' + blink + ')';
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, Math.max(1.6, lp.scale * 1.1), 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Threshold bars.
  for (var i = -2; i <= 2; i++) {
    var t1 = project(R.x + i * 9 - 3, R.level + 1.4, R.z0 + 14);
    var t2 = project(R.x + i * 9 + 3, R.level + 1.4, R.z0 + 14);
    var t3 = project(R.x + i * 9 + 3, R.level + 1.4, R.z0 + 44);
    var t4 = project(R.x + i * 9 - 3, R.level + 1.4, R.z0 + 44);
    if (t1 && t2 && t3 && t4) poly(ctx, [t1, t2, t3, t4], '#f5ead2');
  }
}

function drawPine(ctx, p, heightPx, shade) {
  var w = heightPx * 0.34;
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(p.x - heightPx * 0.03, p.y - heightPx * 0.16, heightPx * 0.06, heightPx * 0.16);
  var greens = ['#1d3d28', '#24502f', '#2c5f36'];
  for (var tier = 0; tier < 3; tier++) {
    var ty = p.y - heightPx * (0.12 + tier * 0.27);
    var tw = w * (1 - tier * 0.26);
    ctx.fillStyle = greens[Math.min(2, tier + shade)];
    ctx.beginPath();
    ctx.moveTo(p.x - tw, ty);
    ctx.lineTo(p.x, ty - heightPx * 0.42);
    ctx.lineTo(p.x + tw, ty);
    ctx.closePath(); ctx.fill();
    // Ember rim light on the sunset side.
    ctx.fillStyle = 'rgba(255,140,70,0.35)';
    ctx.beginPath();
    ctx.moveTo(p.x, ty - heightPx * 0.42);
    ctx.lineTo(p.x + tw, ty);
    ctx.lineTo(p.x + tw * 0.55, ty);
    ctx.closePath(); ctx.fill();
  }
}

function drawCabin(ctx, project, cabin) {
  var h = AB.terrainHeight(cabin.x, cabin.z);
  var w = 17, d = 13, wall = 11;
  var base = [[-w, -d], [w, -d], [w, d], [-w, d]].map(function (o) {
    return project(cabin.x + o[0], h, cabin.z + o[1]);
  });
  var top = [[-w, -d], [w, -d], [w, d], [-w, d]].map(function (o) {
    return project(cabin.x + o[0], h + wall, cabin.z + o[1]);
  });
  if (base.indexOf(null) >= 0 || top.indexOf(null) >= 0) return;
  var burnt = cabin.health <= 0;
  for (var i = 0; i < 4; i++) {
    var j = (i + 1) % 4;
    poly(ctx, [base[i], base[j], top[j], top[i]],
      burnt ? '#2a2226' : (i % 2 ? '#7a5238' : '#8a5f40'));
  }
  var ridgeA = project(cabin.x - w - 3, h + wall + 8, cabin.z);
  var ridgeB = project(cabin.x + w + 3, h + wall + 8, cabin.z);
  if (ridgeA && ridgeB) {
    poly(ctx, [top[0], top[1], ridgeB, ridgeA], burnt ? '#1c171b' : '#5d3a34');
    poly(ctx, [top[3], top[2], ridgeB, ridgeA], burnt ? '#241c20' : '#6e443c');
  }
  if (!burnt) {
    // Lit windows: someone home, worth saving.
    ctx.fillStyle = '#ffd97a';
    [[-8, -d - 0.4], [6, -d - 0.4]].forEach(function (o) {
      var wp = project(cabin.x + o[0], h + 6, cabin.z + o[1]);
      if (wp) ctx.fillRect(wp.x - 2, wp.y - 3, Math.max(3, wp.scale * 3), Math.max(4, wp.scale * 4));
    });
  }
}

function drawFire(ctx, project, fire, time) {
  var h = AB.terrainHeight(fire.x, fire.z);
  var base = project(fire.x, h, fire.z);
  if (!base) return;
  var r = fire.radius * base.scale;
  // Scorched ground and a halo of light on the smoke.
  ctx.fillStyle = 'rgba(26,18,18,0.75)';
  ctx.beginPath(); ctx.ellipse(base.x, base.y, r * 1.25, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  if (fire.out) {
    if (fire.steam > 0.03) drawSmokeColumn(ctx, base, r, time, 'rgba(210,220,228,', fire.steam * 0.5);
    return;
  }
  var glow = ctx.createRadialGradient(base.x, base.y - r * 0.5, 4, base.x, base.y - r * 0.5, r * 2.6);
  glow.addColorStop(0, 'rgba(255,150,50,0.55)');
  glow.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(base.x, base.y - r * 0.5, r * 2.6, 0, Math.PI * 2); ctx.fill();

  drawSmokeColumn(ctx, base, r, time, 'rgba(52,40,50,', 0.36);

  // Layered flame tongues, each flickering on its own phase.
  var tongues = 9;
  for (var i = 0; i < tongues; i++) {
    var off = (i / (tongues - 1) - 0.5) * 1.7;
    var phase = time * (5.2 + AB.hash2(i, fire.id) * 3) + fire.flicker + i * 1.9;
    var fh = r * (1.15 + fire.intensity / 55) * (0.72 + 0.34 * Math.sin(phase)) *
      (1 - Math.abs(off) * 0.42);
    var fx = base.x + off * r + Math.sin(phase * 0.7) * r * 0.10;
    var fw = r * 0.34;
    var layers = [['#e84e14', 1], ['#ff8a24', 0.72], ['#ffc93e', 0.45]];
    for (var L = 0; L < layers.length; L++) {
      var lh = fh * layers[L][1], lw = fw * (1 - L * 0.24);
      ctx.fillStyle = layers[L][0];
      ctx.beginPath();
      ctx.moveTo(fx - lw, base.y);
      ctx.quadraticCurveTo(fx - lw * 0.7, base.y - lh * 0.55, fx, base.y - lh);
      ctx.quadraticCurveTo(fx + lw * 0.7, base.y - lh * 0.55, fx + lw, base.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rising embers.
  ctx.fillStyle = '#ffb347';
  for (var e = 0; e < 14; e++) {
    var rise = (time * 0.35 + AB.hash2(e, fire.id * 3)) % 1;
    var ex = base.x + (AB.hash2(e, 9) - 0.5) * r * 1.6 + rise * r * 0.8;
    var ey = base.y - rise * r * 2.6;
    ctx.globalAlpha = 1 - rise;
    ctx.fillRect(ex, ey, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
}

function drawSmokeColumn(ctx, base, r, time, colorPrefix, alpha) {
  for (var i = 0; i < 9; i++) {
    var rise = (time * 0.055 + i / 9) % 1;
    var px = base.x + rise * r * 2.4 + Math.sin(rise * 9 + i) * r * 0.22;
    var py = base.y - r * (0.9 + rise * 3.4);
    var pr = Math.min(86, r * (0.42 + rise * 1.15));
    ctx.fillStyle = colorPrefix + (alpha * (1 - rise * 0.75)).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
  }
}

// The bomber from behind-above: yellow fuselage, red tips and tail,
// twin prop discs, pontoons, belly doors. Drawn big: it is the star.
function drawBomber(ctx, sx, sy, s, plane) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-plane.bank * 0.85);
  ctx.scale(s, s * (1 - Math.abs(plane.pitch) * 0.18));

  // Main wing with red tips and a white stripe.
  poly(ctx, [{ x: -196, y: 6 }, { x: -52, y: -16 }, { x: 52, y: -16 }, { x: 196, y: 6 },
    { x: 188, y: 26 }, { x: -188, y: 26 }], '#e8a812');
  poly(ctx, [{ x: -196, y: 6 }, { x: -152, y: 0 }, { x: -150, y: 24 }, { x: -188, y: 26 }], '#c9331f');
  poly(ctx, [{ x: 196, y: 6 }, { x: 152, y: 0 }, { x: 150, y: 24 }, { x: 188, y: 26 }], '#c9331f');
  ctx.fillStyle = 'rgba(255,246,224,0.9)';
  ctx.fillRect(-150, 12, 300, 5);

  // Engine nacelles and spinning prop discs.
  [-108, 108].forEach(function (ex) {
    ctx.fillStyle = '#8a5a10';
    ctx.beginPath(); ctx.ellipse(ex, 8, 17, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,24,30,0.30)';
    ctx.beginPath(); ctx.ellipse(ex, 2, 13, 46, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,36,0.75)';
    ctx.lineWidth = 4;
    for (var b = 0; b < 3; b++) {
      var ang = plane.propSpin + b * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(ex, 2);
      ctx.lineTo(ex + Math.sin(ang) * 11, 2 + Math.cos(ang) * 44);
      ctx.stroke();
    }
    ctx.fillStyle = '#f4c542';
    ctx.beginPath(); ctx.arc(ex, 2, 6, 0, Math.PI * 2); ctx.fill();
  });

  // Fuselage: tapered body, canopy glass, red cheatline.
  var body = ctx.createLinearGradient(-40, 0, 40, 0);
  body.addColorStop(0, '#c98a0e');
  body.addColorStop(0.5, '#f7c948');
  body.addColorStop(1, '#d99a16');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -86);
  ctx.quadraticCurveTo(38, -70, 40, -6);
  ctx.quadraticCurveTo(40, 52, 22, 88);
  ctx.quadraticCurveTo(0, 100, -22, 88);
  ctx.quadraticCurveTo(-40, 52, -40, -6);
  ctx.quadraticCurveTo(-38, -70, 0, -86);
  ctx.fill();
  ctx.fillStyle = '#26343e';
  ctx.beginPath(); ctx.ellipse(0, -62, 24, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,120,0.85)';
  ctx.beginPath(); ctx.ellipse(-8, -66, 9, 6, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9331f';
  ctx.fillRect(-40, 26, 80, 11);
  ctx.fillStyle = '#8a2a12';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FIRE 7', -72, 9);

  // Belly water doors, glowing when the tank is loaded.
  ctx.fillStyle = plane.tank > 10 ? '#2e7fa8' : '#7a5a20';
  ctx.fillRect(-17, 74, 34, 13);
  ctx.strokeStyle = 'rgba(60,40,16,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-17, 74, 34, 13);

  // Tail: red fin with white 7, stabilisers behind the fuselage base.
  poly(ctx, [{ x: -86, y: 92 }, { x: -14, y: 80 }, { x: 14, y: 80 }, { x: 86, y: 92 },
    { x: 80, y: 106 }, { x: -80, y: 106 }], '#e8a812');
  poly(ctx, [{ x: -7, y: 96 }, { x: 0, y: 34 }, { x: 9, y: 96 }], '#c9331f');
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('7', 1, 84);

  // Pontoons on struts.
  [-58, 58].forEach(function (px) {
    ctx.strokeStyle = '#6e4c14'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px * 0.55, 52); ctx.lineTo(px, 88); ctx.stroke();
    ctx.fillStyle = '#b97e10';
    ctx.beginPath(); ctx.ellipse(px, 98, 13, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9331f';
    ctx.beginPath(); ctx.ellipse(px, 76, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}
AB.drawBomber = drawBomber;

function drawParticles(ctx, project, particles) {
  var sorted = particles.slice().sort(function (a, b) { return 0; });
  void sorted;
  for (var i = 0; i < particles.length; i++) {
    var pt = particles[i];
    var p = project(pt.x, pt.y, pt.z);
    if (!p) continue;
    var r = Math.min(13, Math.max(1.2, pt.size * p.scale));
    if (pt.kind === 'water') ctx.fillStyle = 'rgba(140,210,240,0.85)';
    else if (pt.kind === 'spray') ctx.fillStyle = 'rgba(240,250,255,0.8)';
    else if (pt.kind === 'steam') ctx.fillStyle = 'rgba(215,225,232,0.45)';
    else if (pt.kind === 'smoke') ctx.fillStyle = 'rgba(52,42,50,0.5)';
    else ctx.fillStyle = 'rgba(255,170,70,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTargetMarker(ctx, project, target, time) {
  if (!target) return;
  var h = AB.terrainHeight(target.x, target.z);
  var p = project(target.x, h + 64 + Math.sin(time * 3) * 7, target.z);
  if (!p) return;
  var s = AB.clamp(p.scale * 16, 13, 34);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = target.color || '#ffd23e';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.fillStyle = 'rgba(20,12,16,0.72)';
  var label = target.label;
  ctx.font = 'bold 15px Verdana, sans-serif';
  var w = ctx.measureText(label).width + 18;
  ctx.fillRect(p.x - w / 2, p.y - s - 34, w, 24);
  ctx.fillStyle = '#ffe9bd';
  ctx.textAlign = 'center';
  ctx.fillText(label, p.x, p.y - s - 17);
}

function drawDropReticle(ctx, project, marker, time) {
  if (!marker) return;
  var h = AB.terrainHeight(marker.x, marker.z);
  var p = project(marker.x, h + 3, marker.z);
  if (!p) return;
  var r = AB.clamp(p.scale * 52, 16, 90) * (1 + Math.sin(time * 5) * 0.05);
  ctx.strokeStyle = 'rgba(120,220,255,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.45, r * 0.17, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(120,220,255,0.95)';
  ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
}

// Full scene: sky, terrain, then everything standing on it far-to-near.
AB.renderScene = function (ctx, state) {
  var plane = state.plane;
  var cam = makeCamera(plane);
  var project = projector(cam);
  drawSky(ctx, plane, state.time);
  drawTerrain(ctx, cam, project);
  drawRunway(ctx, project, state.time);

  var drawables = [];
  // Pines on a jittered grid.
  var step = 68;
  var gx0 = Math.floor((cam.x - 1350) / step), gx1 = Math.floor((cam.x + 1350) / step);
  var gz0 = Math.floor((cam.z - 1350) / step), gz1 = Math.floor((cam.z + 1350) / step);
  for (var gx = gx0; gx <= gx1; gx++) {
    for (var gz = gz0; gz <= gz1; gz++) {
      var jx = (AB.hash2(gx, gz) - 0.5) * 44;
      var jz = (AB.hash2(gz, gx * 3) - 0.5) * 44;
      var tx = gx * step + jx, tz = gz * step + jz;
      var depth = (tx - cam.x) * cam.fx + (tz - cam.z) * cam.fz;
      if (depth < 30 || depth > 1450) continue;
      if (AB.hash2(gx * 7, gz * 5) < 0.34) continue;
      var th = AB.terrainHeight(tx, tz);
      if (th > 400 || AB.lakeFactor(tx, tz) < 1.12) continue;
      if (AB.onRunway(tx, tz, 55)) continue;
      drawables.push({ depth: depth, kind: 'pine', x: tx, z: tz, h: th, gx: gx, gz: gz });
    }
  }
  state.cabins.forEach(function (c) {
    var d = (c.x - cam.x) * cam.fx + (c.z - cam.z) * cam.fz;
    if (d > 20) drawables.push({ depth: d, kind: 'cabin', cabin: c });
  });
  state.fires.forEach(function (f) {
    var d = (f.x - cam.x) * cam.fx + (f.z - cam.z) * cam.fz;
    if (d > 20) drawables.push({ depth: d, kind: 'fire', fire: f });
  });
  drawables.sort(function (a, b) { return b.depth - a.depth; });
  drawables.forEach(function (d) {
    if (d.kind === 'pine') {
      var p = project(d.x, d.h, d.z);
      if (!p) return;
      var heightPx = (24 + AB.hash2(d.gx, d.gz) * 15) * p.scale;
      if (heightPx < 3) return;
      drawPine(ctx, p, heightPx, AB.hash2(d.gz, d.gx) > 0.6 ? 1 : 0);
    } else if (d.kind === 'cabin') {
      drawCabin(ctx, project, d.cabin);
    } else {
      drawFire(ctx, project, d.fire, state.time);
    }
  });

  drawDropReticle(ctx, project, state.dropMarker, state.time);
  drawParticles(ctx, project, state.particles);
  drawTargetMarker(ctx, project, state.target, state.time);

  // The bomber itself, projected so it sits in the chase frame.
  var pp = project(plane.x, plane.y, plane.z);
  if (pp) {
    var shadow = project(plane.x, AB.terrainHeight(plane.x, plane.z) + 1, plane.z);
    if (shadow && plane.y - AB.terrainHeight(plane.x, plane.z) < 260) {
      ctx.fillStyle = 'rgba(20,10,14,0.35)';
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, 90 * shadow.scale * 2.2, 16 * shadow.scale * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBomber(ctx, pp.x, pp.y + 26, 1.06, plane);
  }
  return { cam: cam, project: project };
};
