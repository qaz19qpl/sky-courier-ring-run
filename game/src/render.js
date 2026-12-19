// Chase-camera renderer: a hand-rolled perspective projector paints the
// valley, the ring course and the courier plane on one 2D canvas.
import { RINGS, RUNWAY } from "./world.js";
import { forwardVector, clamp } from "./flight.js";

function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function norm(a) {
  const m = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / m, y: a.y / m, z: a.z / m };
}

export function makeProjector(w, h, f) {
  const fwd = forwardVector(f);
  let right = norm(cross(fwd, { x: 0, y: 1, z: 0 }));
  let up = norm(cross(right, fwd));
  const cr = Math.cos(f.roll);
  const sr = Math.sin(f.roll);
  const rolledRight = {
    x: right.x * cr - up.x * sr,
    y: right.y * cr - up.y * sr,
    z: right.z * cr - up.z * sr,
  };
  const rolledUp = {
    x: right.x * sr + up.x * cr,
    y: right.y * sr + up.y * cr,
    z: right.z * sr + up.z * cr,
  };
  right = rolledRight;
  up = rolledUp;
  const back = f.camera === "cockpit" ? 2 : 30;
  const lift = f.camera === "cockpit" ? 3.4 : 10;
  const cam = {
    x: f.pos.x - fwd.x * back,
    y: f.pos.y - fwd.y * back + lift,
    z: f.pos.z - fwd.z * back,
  };
  const focal = h * 0.92;
  const shakeX = f.shake ? (Math.random() - 0.5) * f.shake * 14 : 0;
  const shakeY = f.shake ? (Math.random() - 0.5) * f.shake * 10 : 0;
  return {
    cam, fwd, focal,
    project(p) {
      const d = sub(p, cam);
      const z = dot(d, fwd);
      if (z < 2) return null;
      return {
        x: w / 2 + shakeX + (dot(d, right) / z) * focal,
        y: h / 2 + shakeY - (dot(d, up) / z) * focal,
        z,
        s: focal / z,
      };
    },
    depth(p) { return dot(sub(p, cam), fwd); },
  };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

function drawSky(ctx, w, h, f, proj) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#2e5f9e");
  grad.addColorStop(0.38, "#7db3dd");
  grad.addColorStop(0.62, "#f6cf8f");
  grad.addColorStop(0.72, "#f2a56b");
  grad.addColorStop(1, "#7d9b57");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const sun = proj.project({ x: -2600, y: 900, z: -5200 });
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 260);
    glow.addColorStop(0, "rgba(255,244,190,0.95)");
    glow.addColorStop(0.25, "rgba(255,205,110,0.55)");
    glow.addColorStop(1, "rgba(255,180,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 270, sun.y - 270, 540, 540);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 42, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3c4";
    ctx.fill();
  }
}

function drawClouds(ctx, world, proj) {
  const sorted = [...world.clouds].sort((a, b) => proj.depth(b) - proj.depth(a));
  for (const cloud of sorted) {
    const c = proj.project(cloud);
    if (!c || c.z > 6500) continue;
    const r = cloud.s * c.s * 0.55;
    if (r < 4 || c.x < -r * 3 || c.x > 1280 + r * 3) continue;
    ctx.fillStyle = "rgba(255,250,240,0.88)";
    for (let i = 0; i < cloud.puff; i++) {
      const px = c.x + (i - cloud.puff / 2) * r * 0.72;
      const py = c.y + Math.sin(i * 2.1 + cloud.x) * r * 0.16;
      ctx.beginPath();
      ctx.ellipse(px, py, r * (0.72 - Math.abs(i - cloud.puff / 2) * 0.09), r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(240,190,160,0.35)";
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + r * 0.3, r * 1.5, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMountains(ctx, world, proj) {
  const sorted = [...world.mountains].sort((a, b) => proj.depth(b) - proj.depth(a));
  for (const m of sorted) {
    const left = proj.project({ x: m.x - m.w / 2, y: 0, z: m.z });
    const right = proj.project({ x: m.x + m.w / 2, y: 0, z: m.z });
    const peak = proj.project({ x: m.x, y: m.h, z: m.z });
    if (!left || !right || !peak) continue;
    const shade = 0.72 + m.tone * 0.28;
    poly(ctx, [left, peak, right], `rgb(${Math.round(88 * shade)},${Math.round(108 * shade)},${Math.round(128 * shade)})`);
    const snowL = { x: peak.x + (left.x - peak.x) * m.snow, y: peak.y + (left.y - peak.y) * m.snow };
    const snowR = { x: peak.x + (right.x - peak.x) * m.snow, y: peak.y + (right.y - peak.y) * m.snow };
    const snowM = { x: peak.x, y: peak.y + (left.y - peak.y) * m.snow * 0.72 };
    poly(ctx, [snowL, peak, snowR, snowM], "rgba(250,252,255,0.96)");
  }
}

function groundQuad(ctx, proj, cx, cz, hw, hd, fill) {
  return poly(ctx, [
    proj.project({ x: cx - hw, y: 0, z: cz - hd }),
    proj.project({ x: cx + hw, y: 0, z: cz - hd }),
    proj.project({ x: cx + hw, y: 0, z: cz + hd }),
    proj.project({ x: cx - hw, y: 0, z: cz + hd }),
  ], fill);
}

function drawGround(ctx, w, h, world, f, proj) {
  const horizonY = h / 2 + Math.tan(f.pitch) * proj.focal;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-f.roll);
  ctx.translate(-w / 2, -h / 2);
  const grad = ctx.createLinearGradient(0, horizonY, 0, h + 420);
  grad.addColorStop(0, "#8fae5f");
  grad.addColorStop(1, "#4e7a3d");
  ctx.fillStyle = grad;
  ctx.fillRect(-500, horizonY, w + 1000, h + 900);
  ctx.restore();

  const fields = [...world.fields].sort((a, b) => proj.depth(b) - proj.depth(a));
  for (const field of fields) {
    if (proj.depth(field) < -300 || proj.depth(field) > 5200) continue;
    groundQuad(ctx, proj, field.x, field.z, field.w / 2, field.d / 2, field.color);
  }
  const lakeC = proj.project({ x: world.lake.x, y: 0, z: world.lake.z });
  if (lakeC) {
    ctx.beginPath();
    ctx.ellipse(lakeC.x, lakeC.y, world.lake.rx * lakeC.s, world.lake.rz * lakeC.s * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#4d93b8";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(lakeC.x - world.lake.rx * lakeC.s * 0.25, lakeC.y - 4, world.lake.rx * lakeC.s * 0.45, world.lake.rz * lakeC.s * 0.13, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(190,230,245,0.55)";
    ctx.fill();
  }
  ctx.beginPath();
  let started = false;
  for (const p of world.river) {
    const s = proj.project({ x: p.x, y: 0, z: p.z });
    if (!s) { started = false; continue; }
    if (!started) { ctx.moveTo(s.x, s.y); started = true; } else ctx.lineTo(s.x, s.y);
  }
  ctx.strokeStyle = "rgba(90,160,200,0.85)";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.stroke();
}

function drawRunway(ctx, proj, f) {
  groundQuad(ctx, proj, 0, 0, RUNWAY.halfWidth + 14, 520, "#6d7a52");
  groundQuad(ctx, proj, 0, 0, RUNWAY.halfWidth, 500, "#3c4148");
  groundQuad(ctx, proj, 0, 0, RUNWAY.halfWidth - 3, 500, "#454b54");
  for (let z = -450; z <= 450; z += 75) {
    groundQuad(ctx, proj, 0, z, 1.7, 20, "rgba(255,255,255,0.92)");
  }
  for (const side of [-1, 1]) {
    for (let z = -470; z <= 470; z += 58) {
      const p = proj.project({ x: side * (RUNWAY.halfWidth + 5), y: 2, z });
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(2.6 * p.s, 1.4, 6), 0, Math.PI * 2);
      ctx.fillStyle = "#ffd76a";
      ctx.fill();
    }
  }
  const label = proj.project({ x: 0, y: 1, z: 360 });
  if (label && label.z < 1400) {
    ctx.save();
    ctx.translate(label.x, label.y);
    ctx.scale(1, 0.42);
    ctx.font = `900 ${clamp(44 * label.s, 10, 64)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillText("36", 0, 0);
    ctx.restore();
  }
  if (f.ring >= RINGS.length) {
    const beacon = proj.project({ x: 0, y: 90, z: -120 });
    if (beacon) {
      ctx.beginPath();
      ctx.arc(beacon.x, beacon.y, 16 + Math.sin(f.elapsed * 5) * 4, 0, Math.PI * 2);
      ctx.strokeStyle = "#7dff9a";
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }
}

function drawTreesAndHouses(ctx, world, proj) {
  const items = [
    ...world.trees.map((t) => ({ ...t, kind: "tree" })),
    ...world.houses.map((t) => ({ ...t, kind: "house" })),
  ].sort((a, b) => proj.depth(b) - proj.depth(a));
  for (const item of items) {
    const base = proj.project({ x: item.x, y: 0, z: item.z });
    if (!base || base.z > 3400 || base.x < -80 || base.x > 1360) continue;
    if (item.kind === "tree") {
      const s = item.s * base.s;
      if (s < 2) continue;
      ctx.fillStyle = "#5a4030";
      ctx.fillRect(base.x - s * 0.06, base.y - s * 0.45, s * 0.12, s * 0.45);
      ctx.fillStyle = item.tone > 0.5 ? "#2f6b3a" : "#3c7d44";
      for (let i = 0; i < 3; i++) {
        const y = base.y - s * (0.35 + i * 0.34);
        const half = s * (0.52 - i * 0.13);
        poly(ctx, [
          { x: base.x - half, y },
          { x: base.x, y: y - s * 0.62 },
          { x: base.x + half, y },
        ], ctx.fillStyle);
      }
    } else {
      const wpx = item.w * base.s;
      const hpx = item.h * base.s;
      if (wpx < 3) continue;
      ctx.fillStyle = "#f0e2c8";
      ctx.fillRect(base.x - wpx / 2, base.y - hpx, wpx, hpx);
      poly(ctx, [
        { x: base.x - wpx * 0.62, y: base.y - hpx },
        { x: base.x, y: base.y - hpx * 1.65 },
        { x: base.x + wpx * 0.62, y: base.y - hpx },
      ], item.roof);
      ctx.fillStyle = "#ffe9a3";
      ctx.fillRect(base.x - wpx * 0.12, base.y - hpx * 0.62, wpx * 0.24, hpx * 0.34);
    }
  }
}

function drawBalloons(ctx, world, proj, f) {
  for (const b of world.balloons) {
    const bob = Math.sin(f.elapsed * 0.7 + b.x) * 6;
    const c = proj.project({ x: b.x, y: b.y + bob, z: b.z });
    if (!c || c.z > 4200) continue;
    const r = b.r * c.s;
    if (r < 5) continue;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(c.x + i * r * 0.34, c.y, r * 0.36, r, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? b.c1 : b.c2;
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(60,40,30,0.8)";
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(c.x - r * 0.4, c.y + r * 0.85);
    ctx.lineTo(c.x - r * 0.22, c.y + r * 1.45);
    ctx.moveTo(c.x + r * 0.4, c.y + r * 0.85);
    ctx.lineTo(c.x + r * 0.22, c.y + r * 1.45);
    ctx.stroke();
    ctx.fillStyle = "#8a5a33";
    ctx.fillRect(c.x - r * 0.26, c.y + r * 1.42, r * 0.52, r * 0.42);
  }
}

function ringAxes(index) {
  const ring = RINGS[index];
  const prev = index === 0 ? { x: 0, y: 60, z: 200 } : RINGS[index - 1];
  const dir = norm(sub(ring, prev));
  const side = norm(cross({ x: 0, y: 1, z: 0 }, dir));
  const up = norm(cross(dir, side));
  return { side, up };
}

function drawRings(ctx, proj, f) {
  const order = RINGS.map((ring, i) => ({ ring, i })).sort((a, b) => proj.depth(b.ring) - proj.depth(a.ring));
  for (const { ring, i } of order) {
    const { side, up } = ringAxes(i);
    const points = [];
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      points.push(proj.project({
        x: ring.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * ring.r,
        y: ring.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * ring.r,
        z: ring.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * ring.r,
      }));
    }
    if (points.some((p) => !p)) continue;
    const isNext = i === f.ring;
    const done = i < f.ring;
    const pulse = isNext ? 1 + Math.sin(f.elapsed * 5) * 0.16 : 1;
    const center = proj.project(ring);
    ctx.beginPath();
    points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = isNext ? "rgba(255,205,80,0.13)" : done ? "rgba(110,255,150,0.08)" : "rgba(90,220,230,0.07)";
    ctx.fill();
    ctx.lineWidth = clamp((isNext ? 7 : 4.5) * center.s * pulse, 2, 15);
    ctx.strokeStyle = isNext ? "#ffd23f" : done ? "#63e58b" : "rgba(110,225,235,0.85)";
    ctx.shadowColor = isNext ? "#ffb703" : "transparent";
    ctx.shadowBlur = isNext ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (center.z < 2600) {
      const flagY = Math.min(...points.map((p) => p.y));
      ctx.font = `800 ${clamp(30 * center.s, 11, 30)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(16,24,39,0.72)";
      const label = `${i + 1}`;
      const tw = ctx.measureText(label).width + 16;
      ctx.beginPath();
      ctx.roundRect(center.x - tw / 2, flagY - 30, tw, 24, 12);
      ctx.fill();
      ctx.fillStyle = isNext ? "#ffd23f" : "#eaf6ff";
      ctx.fillText(label, center.x, flagY - 12);
    }
  }
}

function drawTrail(ctx, proj, f) {
  if (f.trail.length < 3 || !f.airborne) return;
  ctx.beginPath();
  let started = false;
  for (const p of f.trail) {
    const s = proj.project(p);
    if (!s) continue;
    if (!started) { ctx.moveTo(s.x, s.y); started = true; } else ctx.lineTo(s.x, s.y);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function drawPlane(ctx, w, h, f, proj) {
  const shadow = proj.project({ x: f.pos.x, y: 0, z: f.pos.z });
  if (shadow && f.camera === "chase") {
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, clamp(46 * shadow.s, 8, 90), clamp(12 * shadow.s, 3, 22), 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(20,40,25,0.28)";
    ctx.fill();
  }
  if (f.camera === "cockpit") return drawCockpit(ctx, w, h, f);
  const cx = w / 2;
  const cy = h * 0.66 - f.pitch * 90;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  const bob = Math.sin(f.elapsed * 7) * (f.airborne ? 2.2 : 0.6);
  ctx.translate(0, bob);
  // wings
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, "#c93b2e");
  wing.addColorStop(0.5, "#f4f1e6");
  wing.addColorStop(1, "#c93b2e");
  ctx.fillStyle = wing;
  poly(ctx, [
    { x: -268, y: 34 }, { x: -70, y: -6 }, { x: 70, y: -6 }, { x: 268, y: 34 },
    { x: 252, y: 56 }, { x: 66, y: 24 }, { x: -66, y: 24 }, { x: -252, y: 56 },
  ], wing);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(-268, 30, 34, 24);
  ctx.fillRect(234, 30, 34, 24);
  // tail
  poly(ctx, [{ x: -16, y: -34 }, { x: 0, y: -118 }, { x: 22, y: -118 }, { x: 18, y: -30 }], "#c93b2e");
  poly(ctx, [{ x: -86, y: -58 }, { x: 86, y: -58 }, { x: 70, y: -38 }, { x: -70, y: -38 }], "#e8e2d2");
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath();
  ctx.arc(4, -92, 11, 0, Math.PI * 2);
  ctx.fill();
  // fuselage
  const body = ctx.createLinearGradient(0, -70, 0, 80);
  body.addColorStop(0, "#ffffff");
  body.addColorStop(0.55, "#e9e4d4");
  body.addColorStop(1, "#b9b2a0");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 8, 52, 82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c93b2e";
  ctx.beginPath();
  ctx.ellipse(0, 58, 40, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  // canopy with lit instruments hinted through glass
  const glass = ctx.createLinearGradient(-30, -62, 34, 8);
  glass.addColorStop(0, "#bfe9ff");
  glass.addColorStop(0.55, "#39749e");
  glass.addColorStop(1, "#173d5c");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -28, 34, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(-13, -48, 9, 20, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7dffce";
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 15, -6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // mail sacks and gear
  ctx.fillStyle = "#8a5a33";
  ctx.beginPath();
  ctx.ellipse(-58, 42, 20, 15, 0.3, 0, Math.PI * 2);
  ctx.ellipse(58, 42, 20, 15, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#333";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-34, 70); ctx.lineTo(-48, 104);
  ctx.moveTo(34, 70); ctx.lineTo(48, 104);
  ctx.stroke();
  ctx.fillStyle = "#22262c";
  ctx.beginPath();
  ctx.ellipse(-52, 110, 15, 19, 0, 0, Math.PI * 2);
  ctx.ellipse(52, 110, 15, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d9dee6";
  ctx.beginPath();
  ctx.arc(-52, 110, 6, 0, Math.PI * 2);
  ctx.arc(52, 110, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCockpit(ctx, w, h, f) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-f.roll * 0.12);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = "#20262f";
  poly(ctx, [
    { x: 0, y: h }, { x: 0, y: h * 0.74 }, { x: w * 0.18, y: h * 0.66 },
    { x: w * 0.82, y: h * 0.66 }, { x: w, y: h * 0.74 }, { x: w, y: h },
  ], "#20262f");
  ctx.fillStyle = "#2d3644";
  ctx.beginPath();
  ctx.roundRect(w * 0.24, h * 0.7, w * 0.52, h * 0.27, 26);
  ctx.fill();
  const gauges = [
    { x: 0.36, label: "KT", value: f.speed / 132 },
    { x: 0.5, label: "ALT", value: clamp(f.pos.y / 700, 0, 1) },
    { x: 0.64, label: "THR", value: f.throttle },
  ];
  for (const g of gauges) {
    const gx = w * g.x;
    const gy = h * 0.82;
    ctx.beginPath();
    ctx.arc(gx, gy, 54, 0, Math.PI * 2);
    ctx.fillStyle = "#10151d";
    ctx.fill();
    ctx.strokeStyle = "#8fa3b8";
    ctx.lineWidth = 4;
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * 42, gy + Math.sin(a) * 42);
      ctx.lineTo(gx + Math.cos(a) * 50, gy + Math.sin(a) * 50);
      ctx.strokeStyle = "#dfeaf5";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const needle = Math.PI * 0.75 + clamp(g.value, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(needle) * 40, gy + Math.sin(needle) * 40);
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = "800 17px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#a9c6de";
    ctx.fillText(g.label, gx, gy + 34);
  }
  ctx.strokeStyle = "#141a22";
  ctx.lineWidth = 19;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h);
  ctx.lineTo(w * 0.19, h * 0.5);
  ctx.moveTo(w * 0.95, h);
  ctx.lineTo(w * 0.81, h * 0.5);
  ctx.stroke();
  ctx.fillStyle = "#c93b2e";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.7, 92, 30, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, w, h, world, f) {
  const proj = makeProjector(w, h, f);
  drawSky(ctx, w, h, f, proj);
  drawClouds(ctx, world, proj);
  drawMountains(ctx, world, proj);
  drawGround(ctx, w, h, world, f, proj);
  drawRunway(ctx, proj, f);
  drawTreesAndHouses(ctx, world, proj);
  drawBalloons(ctx, world, proj, f);
  drawRings(ctx, proj, f);
  drawTrail(ctx, proj, f);
  drawPlane(ctx, w, h, f, proj);
  return proj;
}
