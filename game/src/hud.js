// Flight HUD: compass, tapes, mission card, minimap and overlays.
import { RINGS, RUNWAY } from "./world.js";
import { headingDegrees, knots, altitudeFeet, clamp } from "./flight.js";

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fillStyle = `rgba(13,22,36,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = "rgba(190,225,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color = "#eaf6ff", align = "left", weight = 800) {
  ctx.font = `${weight} ${size}px Trebuchet MS, Segoe UI, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function drawCompass(ctx, w, f) {
  const cx = w / 2;
  panel(ctx, cx - 210, 18, 420, 54, 0.55);
  const heading = headingDegrees(f);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let bearing = 0; bearing < 360; bearing += 15) {
    let d = bearing - heading;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    if (Math.abs(d) > 72) continue;
    const x = cx + d * 2.75;
    if (bearing % 45 === 0) {
      text(ctx, names[bearing], x, 48, 19, bearing === 0 ? "#ffd23f" : "#eaf6ff", "center");
    } else if (bearing % 15 === 0) {
      ctx.fillStyle = "rgba(234,246,255,0.75)";
      ctx.fillRect(x - 1, 34, 2, 14);
    }
  }
  ctx.beginPath();
  ctx.moveTo(cx - 9, 18);
  ctx.lineTo(cx + 9, 18);
  ctx.lineTo(cx, 31);
  ctx.closePath();
  ctx.fillStyle = "#ffd23f";
  ctx.fill();
  text(ctx, `${String(heading).padStart(3, "0")}°`, cx, 68, 17, "#ffd23f", "center");
}

function drawMission(ctx, f) {
  panel(ctx, 22, 22, 318, 118);
  text(ctx, "SKY COURIER · RING RUN", 42, 52, 19, "#ffd23f");
  const target = RINGS[f.ring];
  if (target) {
    const dist = Math.round(Math.hypot(f.pos.x - target.x, f.pos.y - target.y, f.pos.z - target.z) * 3);
    text(ctx, `Ring ${f.ring + 1}/${RINGS.length} — ${target.name}`, 42, 84, 21);
    text(ctx, `${dist} m to the golden gate`, 42, 112, 17, "#a9c6de", "left", 600);
  } else {
    text(ctx, "All rings clear!", 42, 84, 22, "#7dff9a");
    text(ctx, "Land gently on runway 36", 42, 112, 17, "#a9c6de", "left", 600);
  }
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(50 + i * 30, 128, 9, 0, Math.PI * 2);
    ctx.strokeStyle = i < f.ring ? "#63e58b" : i === f.ring ? "#ffd23f" : "rgba(160,200,230,0.55)";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

function drawScore(ctx, w, f) {
  panel(ctx, w - 272, 22, 250, 92);
  const mins = Math.max(0, Math.floor(f.timeLeft / 60));
  const secs = Math.max(0, Math.floor(f.timeLeft % 60));
  text(ctx, `SCORE ${f.score}`, w - 42, 58, 25, "#ffffff", "right");
  text(ctx, `Daylight ${mins}:${String(secs).padStart(2, "0")}`, w - 42, 90, 19,
    f.timeLeft < 45 ? "#ff8f7a" : "#a9c6de", "right", 700);
}

function drawTapes(ctx, h, f) {
  panel(ctx, 22, h - 176, 250, 118);
  text(ctx, "AIRSPEED", 42, h - 140, 15, "#8fb8d8");
  text(ctx, `${knots(f)} kt`, 42, h - 104, 38, knots(f) < 58 && f.airborne ? "#ff8f7a" : "#ffffff");
  text(ctx, "ALTITUDE", 158, h - 140, 15, "#8fb8d8");
  text(ctx, `${altitudeFeet(f)} ft`, 158, h - 104, 30, "#ffffff");
  const vs = Math.round(Math.sin(f.pitch) * f.speed * 18);
  text(ctx, `V/S ${vs >= 0 ? "+" : ""}${vs} fpm`, 42, h - 72, 17, "#a9c6de", "left", 700);
}

function drawThrottleAndMap(ctx, w, h, f) {
  panel(ctx, w - 292, h - 206, 270, 148);
  text(ctx, "THROTTLE", w - 272, h - 172, 15, "#8fb8d8");
  ctx.beginPath();
  ctx.roundRect(w - 272, h - 160, 150, 18, 9);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(w - 272, h - 160, 150 * f.throttle, 18, 9);
  ctx.fillStyle = f.throttle > 0.85 ? "#ff8f5a" : "#ffd23f";
  ctx.fill();
  text(ctx, `${Math.round(f.throttle * 100)}%`, w - 108, h - 145, 18, "#ffffff", "left");
  // minimap: course, rings, runway and the plane arrow
  const mx = w - 262;
  const my = h - 128;
  const mw = 210;
  const mh = 58;
  const mapX = (x) => mx + ((x + 1000) / 2200) * mw;
  const mapY = (z) => my + ((z + 3500) / 4300) * mh;
  ctx.beginPath();
  ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 12);
  ctx.fillStyle = "rgba(40,80,55,0.75)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,210,63,0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  RINGS.forEach((ring, i) => {
    const x = mapX(ring.x);
    const y = mapY(ring.z);
    if (i === 0) ctx.moveTo(mapX(0), mapY(395));
    ctx.lineTo(x, y);
  });
  ctx.lineTo(mapX(0), mapY(0));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === f.ring ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < f.ring ? "#63e58b" : i === f.ring ? "#ffd23f" : "#9fd8e8";
    ctx.fill();
  });
  ctx.fillStyle = "#e8edf2";
  ctx.fillRect(mapX(RUNWAY.x) - 3, mapY(RUNWAY.zFar), 6, mapY(RUNWAY.zNear) - mapY(RUNWAY.zFar));
  ctx.save();
  ctx.translate(mapX(f.pos.x), mapY(f.pos.z));
  ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

function drawGuide(ctx, w, h, f, proj) {
  const target = RINGS[f.ring] || { x: 0, y: 60, z: 0 };
  const s = proj.project(target);
  const cx = w / 2;
  const cy = h / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy); ctx.lineTo(cx + 34, cy);
  ctx.stroke();
  let dx;
  let dy;
  if (s && s.x > 60 && s.x < w - 60 && s.y > 90 && s.y < h - 90) {
    dx = s.x - cx;
    dy = s.y - cy;
    if (Math.hypot(dx, dy) < 70) return;
  } else {
    const bearing = Math.atan2(target.x - f.pos.x, -(target.z - f.pos.z));
    let diff = bearing - f.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    dx = Math.sin(diff) * 220;
    dy = -Math.cos(diff) * 120 + clamp((f.pos.y - target.y) * 0.5, -70, 70);
  }
  const angle = Math.atan2(dy, dx);
  const ax = cx + Math.cos(angle) * 118;
  const ay = cy + Math.sin(angle) * 118;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -12);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fillStyle = "#ffd23f";
  ctx.shadowColor = "#ffb703";
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.restore();
}

function drawBanner(ctx, w, f) {
  if (!f.message || f.elapsed > f.messageUntil) return;
  ctx.font = "800 25px Trebuchet MS, sans-serif";
  const tw = ctx.measureText(f.message).width + 52;
  panel(ctx, w / 2 - tw / 2, 92, tw, 48, 0.58);
  text(ctx, f.message, w / 2, 124, 25, "#fff7d6", "center");
}

function overlay(ctx, w, h, title, lines, accent) {
  ctx.fillStyle = "rgba(10,18,30,0.3)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 390, h / 2 - 196, 780, 392, 0.72);
  text(ctx, title, w / 2, h / 2 - 128, 64, accent, "center", 900);
  lines.forEach((line, i) => {
    text(ctx, line, w / 2, h / 2 - 58 + i * 40, i === 0 ? 25 : 21,
      i === 0 ? "#ffffff" : "#c4dcee", "center", i === 0 ? 800 : 600);
  });
}

export function drawHud(ctx, w, h, f, proj) {
  drawCompass(ctx, w, f);
  drawMission(ctx, f);
  drawScore(ctx, w, f);
  drawTapes(ctx, h, f);
  drawThrottleAndMap(ctx, w, h, f);
  if (f.phase === "flying") drawGuide(ctx, w, h, f, proj);
  drawBanner(ctx, w, f);
  text(ctx, "W/S pitch · A/D bank · SHIFT/CTRL throttle · mouse steers · C camera · P pause · R restart · M mute",
    w / 2, h - 18, 16, "rgba(255,255,255,0.88)", "center", 700);
  if (f.phase === "title") {
    overlay(ctx, w, h, "SKY COURIER", [
      "Thread nine golden rings over the valley, then land the mail.",
      "Take off from runway 36, follow the gold arrow, mind the balloons.",
      "W/S or ↑/↓ pitch · A/D or ←/→ bank · SHIFT throttle up",
      "Mouse steers too · C swaps chase / cockpit view",
      "Press ENTER or click to fly",
    ], "#ffd23f");
  } else if (f.phase === "paused") {
    overlay(ctx, w, h, "PAUSED", ["The valley waits.", "Press P to keep flying · R to restart"], "#9fd8e8");
  } else if (f.phase === "won") {
    overlay(ctx, w, h, "MAIL DELIVERED!", [
      f.message,
      `Score ${f.score} · Best ${Math.max(f.best, f.score)}`,
      `Rings ${f.ring}/${RINGS.length} · Daylight left ${Math.max(0, Math.round(f.timeLeft))}s`,
      "Press R or ENTER to fly the route again",
    ], "#7dff9a");
  } else if (f.phase === "crashed") {
    overlay(ctx, w, h, "DOWN IN THE VALLEY", [
      f.message,
      `Score ${f.score} · Rings ${f.ring}/${RINGS.length}`,
      "Tip: flare under 150 kt, wings level, on the white stripes.",
      "Press R or ENTER to try again",
    ], "#ff9d7a");
  }
}
