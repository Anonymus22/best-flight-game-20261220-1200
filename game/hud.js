// ASHFALL BOMBER HUD: lit dials, compass tape, tank bars, minimap,
// mission banner, title and debrief. One job: instruments and overlays.
'use strict';
var AB = window.AB || (window.AB = {});

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(18,12,20,' + (alpha || 0.72) + ')';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,90,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
AB.panel = panel;

function dial(ctx, cx, cy, r, value, max, label, unit, redFrom) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,10,18,0.88)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  var start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  for (var i = 0; i <= 10; i++) {
    var a = start + sweep * i / 10;
    var inner = r - (i % 5 === 0 ? 13 : 8);
    ctx.strokeStyle = (redFrom !== null && i / 10 >= redFrom) ? '#ff5a3c' : '#ffd9a8';
    ctx.lineWidth = i % 5 === 0 ? 2.5 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  var frac = AB.clamp(value / max, 0, 1);
  var na = start + sweep * frac;
  ctx.strokeStyle = '#ffdf6b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
  ctx.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16));
  ctx.stroke();
  ctx.fillStyle = '#ffb45a';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3da';
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillText(String(Math.round(value)), cx, cy + r * 0.52);
  ctx.fillStyle = '#ffcf96';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText(label + ' ' + unit, cx, cy + r * 0.52 + 15);
  ctx.restore();
}

function bar(ctx, x, y, w, frac, label, color) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(10,8,14,0.85)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 16, 5); ctx.fill();
  ctx.fillStyle = frac < 0.22 ? '#ff5a3c' : color;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * AB.clamp(frac, 0, 1), 12, 4); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,200,130,0.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, 16, 5); ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(Math.round(frac * 100) + '%', x + w, y - 5);
  ctx.textAlign = 'left';
}

function compassTape(ctx, headingDeg) {
  var cx = 640, y = 30, w = 460;
  panel(ctx, cx - w / 2, 12, w, 44, 0.66);
  var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2 + 4, 14, w - 8, 40); ctx.clip();
  ctx.textAlign = 'center';
  for (var d = -70; d <= 70; d += 5) {
    var deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    var x = cx + (d - (headingDeg - Math.round(headingDeg / 5) * 5)) * 3.1;
    if (deg % 45 === 0) {
      ctx.fillStyle = deg === 0 ? '#ffdf6b' : '#ffe9bd';
      ctx.font = 'bold 19px Verdana, sans-serif';
      ctx.fillText(names[deg], x, 42);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = '#ffcf96';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText(String(deg / 10), x, 40);
    } else {
      ctx.fillStyle = 'rgba(255,220,180,0.65)';
      ctx.fillRect(x - 1, 34, 2, 9);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.moveTo(cx - 8, 58); ctx.lineTo(cx + 8, 58); ctx.lineTo(cx, 68);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HDG ' + String(Math.round(headingDeg)).padStart(3, '0'), cx, 86);
}

function minimap(ctx, state) {
  var x = 1072, y = 492, w = 188, h = 208;
  panel(ctx, x, y, w, h, 0.78);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VALLEY MAP', x + 12, y + 20);
  function mx(wx) { return x + 12 + (wx + 1100) / 2200 * (w - 24); }
  function mz(wz) { return y + h - 14 - (wz + 1150) / 2850 * (h - 48); }
  // Lake and strip.
  ctx.fillStyle = '#2e6f8e';
  ctx.beginPath();
  ctx.ellipse(mx(AB.WORLD.lake.x), mz(AB.WORLD.lake.z),
    AB.WORLD.lake.rx / 2200 * (w - 24), AB.WORLD.lake.rz / 2850 * (h - 48), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfc4b2';
  ctx.fillRect(mx(AB.WORLD.runway.x) - 2, mz(AB.WORLD.runway.z1), 4,
    mz(AB.WORLD.runway.z0) - mz(AB.WORLD.runway.z1));
  // Cabins and fires.
  state.cabins.forEach(function (c) {
    ctx.fillStyle = c.health > 0 ? '#ffd97a' : '#5a4a4a';
    ctx.fillRect(mx(c.x) - 3, mz(c.z) - 3, 6, 6);
  });
  state.fires.forEach(function (f) {
    if (f.out) {
      ctx.fillStyle = '#7a8a7a';
      ctx.beginPath(); ctx.arc(mx(f.x), mz(f.z), 3, 0, Math.PI * 2); ctx.fill();
      return;
    }
    var pulse = 4.5 + Math.sin(state.time * 5 + f.id) * 1.4;
    ctx.fillStyle = '#ff6a22';
    ctx.beginPath(); ctx.arc(mx(f.x), mz(f.z), pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(mx(f.x), mz(f.z), 2.2, 0, Math.PI * 2); ctx.fill();
  });
  // The bomber as an arrow.
  var p = state.plane;
  ctx.save();
  ctx.translate(mx(p.x), mz(p.z));
  ctx.rotate(p.heading);
  ctx.fillStyle = '#fff3da';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffcf96';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('N', x + w - 22, y + 20);
}

function formatTimer(seconds) {
  var s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
AB.formatTimer = formatTimer;

// The full instrument layer over the 3D scene.
AB.drawHud = function (ctx, state) {
  var p = state.plane;
  var headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  compassTape(ctx, headingDeg);

  // Mission banner, timer, score (top left).
  panel(ctx, 18, 14, 372, 104, 0.74);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffdf6b';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText('MISSION ' + state.missionStep + ' / 3', 36, 40);
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillText(state.objective, 36, 68);
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillStyle = state.timer < 45 ? '#ff7a5a' : '#ffcf96';
  ctx.fillText('TIME ' + formatTimer(state.timer), 36, 96);
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('SCORE ' + state.score, 168, 96);
  ctx.fillText('FIRES OUT ' + AB.firesOut(state.fires) + '/' + state.fires.length, 272, 96);

  // Wind readout (top right).
  panel(ctx, 1006, 14, 256, 62, 0.7);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold 14px Verdana, sans-serif';
  var windKt = Math.round(Math.hypot(state.wind.x, state.wind.z) * 1.94);
  var windDir = Math.round(((Math.atan2(state.wind.x, state.wind.z) * 180 / Math.PI) + 360) % 360);
  ctx.fillText('WIND ' + String(windDir).padStart(3, '0') + ' / ' + windKt + ' KT', 1024, 40);
  ctx.fillStyle = '#ffcf96';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(state.message || 'SPACE drop   P pause   M mute', 1024, 62);

  // Lit dials (bottom left): airspeed knots, altitude feet.
  dial(ctx, 92, 612, 72, p.speed * 1.94, 170, 'SPEED', 'KT', null);
  dial(ctx, 252, 612, 72, Math.max(0, (p.y - AB.terrainHeight(p.x, p.z)) * 3.28),
    1600, 'ALT AGL', 'FT', null);
  // Throttle lever beside the dials.
  panel(ctx, 338, 548, 54, 140, 0.7);
  ctx.fillStyle = '#2a1c22';
  ctx.fillRect(358, 566, 14, 96);
  ctx.fillStyle = '#ff8a24';
  ctx.fillRect(358, 566 + 96 * (1 - p.throttle), 14, 96 * p.throttle);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', 365, 562);
  ctx.fillText(Math.round(p.throttle * 100) + '%', 365, 682);

  // Tank, fuel, hull bars (right).
  panel(ctx, 1018, 330, 244, 142, 0.72);
  bar(ctx, 1036, 372, 208, p.tank / 100, 'WATER TANK', '#3fa8d8');
  bar(ctx, 1036, 414, 208, p.fuel / 100, 'FUEL', '#f2b21b');
  bar(ctx, 1036, 456, 208, p.hull / 100, 'HULL', '#e86a4a');

  minimap(ctx, state);

  // Centre warnings.
  ctx.textAlign = 'center';
  if (p.stalled && state.mode === 'play') {
    ctx.fillStyle = Math.floor(state.time * 4) % 2 ? '#ff5a3c' : '#ffd23e';
    ctx.font = 'bold 34px Verdana, sans-serif';
    ctx.fillText('STALL - NOSE DOWN, ADD POWER', 640, 196);
  } else if (p.scooping) {
    ctx.fillStyle = '#aee6ff';
    ctx.font = 'bold 27px Verdana, sans-serif';
    ctx.fillText('SCOOPING... TANK ' + Math.round(p.tank) + '%', 640, 196);
  } else if (state.flash && state.flashUntil > state.time) {
    ctx.fillStyle = '#ffdf6b';
    ctx.font = 'bold 29px Verdana, sans-serif';
    ctx.fillText(state.flash, 640, 196);
  }
  // Artificial horizon tick at screen centre.
  ctx.strokeStyle = 'rgba(255,230,190,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(596, 360); ctx.lineTo(626, 360);
  ctx.moveTo(654, 360); ctx.lineTo(684, 360);
  ctx.stroke();
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath(); ctx.arc(640, 360, 3.5, 0, Math.PI * 2); ctx.fill();
};

AB.drawTitle = function (ctx, state) {
  ctx.fillStyle = 'rgba(16,8,16,0.42)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 92, 700, 500, 0.88);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a24';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('VALLEY FIRE PATROL - DUSK SORTIE', 640, 146);
  ctx.fillStyle = '#fff3da';
  ctx.font = 'bold 68px Verdana, sans-serif';
  ctx.fillText('ASHFALL', 640, 216);
  ctx.fillStyle = '#ffdf6b';
  ctx.fillText('BOMBER', 640, 284);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText('Six fires are racing through the pine valley toward the cabins.', 640, 326);
  ctx.fillText('Skim the lake to fill your tank, drop on the flames, then land', 640, 352);
  ctx.fillText('back at the valley strip before dark. Watch fuel, hull and wind.', 640, 378);
  ctx.textAlign = 'left';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillStyle = '#ffcf96';
  var lines = [
    'A / D or mouse      bank and turn',
    'Arrow Up / Down     climb and dive',
    'W / S               throttle up / down',
    'SPACE or click      drop the water load',
    'P pause    R restart    M mute'
  ];
  lines.forEach(function (line, i) { ctx.fillText(line, 420, 424 + i * 27); });
  var pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,223,107,' + pulse.toFixed(2) + ')';
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', 640, 566);
};

AB.drawDebrief = function (ctx, state) {
  ctx.fillStyle = 'rgba(16,8,16,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 96, 600, 500, 0.9);
  ctx.textAlign = 'center';
  var win = state.result === 'win';
  ctx.fillStyle = win ? '#ffdf6b' : '#ff7a5a';
  ctx.font = 'bold 44px Verdana, sans-serif';
  ctx.fillText(win ? 'VALLEY SAVED' : 'SORTIE OVER', 640, 168);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText(state.resultText, 640, 202);
  // Stars.
  for (var i = 0; i < 3; i++) {
    var cx = 560 + i * 80, cy = 262, r = 34;
    ctx.fillStyle = i < state.stars ? '#ffd23e' : 'rgba(255,220,180,0.22)';
    ctx.beginPath();
    for (var k = 0; k < 10; k++) {
      var ang = -Math.PI / 2 + k * Math.PI / 5;
      var rad = k % 2 === 0 ? r : r * 0.45;
      var px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillStyle = '#fff3da';
  var rows = [
    ['Fires put out', AB.firesOut(state.fires) + ' / ' + state.fires.length],
    ['Cabins standing', state.cabins.filter(function (c) { return c.health > 0; }).length + ' / ' + state.cabins.length],
    ['Water drops', String(state.drops)],
    ['Time remaining', formatTimer(state.timer)],
    ['Hull', Math.round(state.plane.hull) + '%'],
    ['FINAL SCORE', String(state.score)]
  ];
  rows.forEach(function (row, i) {
    ctx.fillStyle = i === rows.length - 1 ? '#ffdf6b' : '#ffe9bd';
    ctx.fillText(row[0], 440, 348 + i * 34);
    ctx.textAlign = 'right';
    ctx.fillText(row[1], 840, 348 + i * 34);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf96';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', 640, 572);
};

AB.drawPause = function (ctx) {
  ctx.fillStyle = 'rgba(16,8,16,0.5)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 490, 290, 300, 130, 0.9);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3da';
  ctx.font = 'bold 36px Verdana, sans-serif';
  ctx.fillText('PAUSED', 640, 348);
  ctx.fillStyle = '#ffcf96';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText('P to resume - R to restart', 640, 386);
};
