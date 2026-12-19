// Arcade flight model: throttle, pitch, banked turns, stall and landing.
import { RINGS, onRunway, distance3 } from "./world.js";

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function newFlight() {
  return {
    phase: "title", // title | flying | paused | won | crashed
    pos: { x: 0, y: 3, z: 395 },
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    airborne: false,
    ring: 0,
    score: 0,
    timeLeft: 240,
    elapsed: 0,
    message: "Press ENTER or click to start the mail run",
    messageUntil: 0,
    camera: "chase",
    shake: 0,
    best: 0,
    trail: [],
  };
}

export function forwardVector(f) {
  const cp = Math.cos(f.pitch);
  return {
    x: Math.sin(f.heading) * cp,
    y: Math.sin(f.pitch),
    z: -Math.cos(f.heading) * cp,
  };
}

export function startRun(f) {
  const best = f.best;
  Object.assign(f, newFlight());
  f.best = best;
  f.phase = "flying";
  f.throttle = 0.55;
  f.message = "Throttle up with SHIFT — rotate past 85 kt";
  f.messageUntil = 6;
}

function say(f, text, seconds = 3.2) {
  f.message = text;
  f.messageUntil = f.elapsed + seconds;
}

export function stepFlight(f, input, dt) {
  if (f.phase !== "flying") return;
  f.elapsed += dt;
  f.timeLeft -= dt;
  if (f.timeLeft <= 0) {
    f.phase = "crashed";
    f.message = "Out of daylight — the mail goes tomorrow.";
    return;
  }
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);

  const pitchTarget = input.pitch * 0.52;
  const rollTarget = input.roll * 1.05;
  f.pitch = lerp(f.pitch, pitchTarget, 1 - Math.exp(-dt * 2.6));
  f.roll = lerp(f.roll, rollTarget, 1 - Math.exp(-dt * 3.1));

  const cruise = 18 + f.throttle * 88;
  const gravityPull = -Math.sin(f.pitch) * 34;
  f.speed = clamp(f.speed + (cruise - f.speed) * dt * 0.55 + gravityPull * dt, 0, 132);

  if (f.airborne) {
    f.heading += Math.sin(f.roll) * dt * (0.55 + f.speed / 150);
  } else {
    f.heading = lerp(f.heading, input.roll * 0.08, dt * 2);
    f.pitch = Math.max(0, f.pitch);
  }

  const fwd = forwardVector(f);
  f.pos.x += fwd.x * f.speed * dt;
  f.pos.z += fwd.z * f.speed * dt;
  if (f.airborne) {
    const lift = f.speed < 30 ? -(30 - f.speed) * 0.55 : 0;
    f.pos.y += (fwd.y * f.speed + lift) * dt;
    if (f.speed < 30) say(f, "STALL — nose down, add throttle!", 1.2);
  } else {
    f.pos.y = 3;
    if (f.speed > 44 && f.pitch > 0.07) {
      f.airborne = true;
      f.pos.y = 5;
      say(f, "Airborne! Chase the golden ring.");
    }
  }
  f.pos.y = Math.min(f.pos.y, 760);
  f.shake = Math.max(0, f.shake - dt * 2.2);

  f.trail.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z });
  if (f.trail.length > 90) f.trail.shift();

  const target = RINGS[f.ring];
  if (target && f.airborne && distance3(f.pos, target) < target.r * 0.92) {
    f.ring += 1;
    f.score += 1000;
    f.shake = Math.max(f.shake, 0.25);
    if (f.ring >= RINGS.length) say(f, "All rings threaded — land on the home strip!", 5);
    else say(f, `${target.name} clear! Next: ${RINGS[f.ring].name}`);
    f.onRing?.(f.ring);
  }

  if (f.airborne && f.pos.y <= 3.2) {
    const gentle = Math.abs(f.pitch) < 0.2 && Math.abs(f.roll) < 0.42 && f.speed < 78;
    if (onRunway(f.pos) && gentle && f.ring >= RINGS.length) {
      f.phase = "won";
      f.score += Math.round(f.timeLeft) * 12;
      f.best = Math.max(f.best, f.score);
      f.message = "Mail delivered — a greased landing!";
    } else if (onRunway(f.pos) && gentle) {
      f.airborne = false;
      f.pos.y = 3;
      f.pitch = 0;
      f.roll = 0;
      say(f, "Touch-and-go! The rings still wait.", 3);
    } else {
      f.phase = "crashed";
      f.shake = 1;
      f.message = onRunway(f.pos)
        ? "Hard arrival — flare gently below 150 kt."
        : "Down in the fields. The courier walks home.";
    }
  }
}

export function headingDegrees(f) {
  const deg = Math.round(((f.heading * 180) / Math.PI) % 360);
  return (deg + 360) % 360;
}

export function knots(f) {
  return Math.round(f.speed * 1.94);
}

export function altitudeFeet(f) {
  return Math.max(0, Math.round((f.pos.y - 3) * 9.5));
}
