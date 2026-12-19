// Sky Courier entry point: input, the frame loop and screenshot poses.
import { buildWorld } from "./world.js";
import { newFlight, startRun, stepFlight, clamp } from "./flight.js";
import { drawScene } from "./render.js";
import { drawHud } from "./hud.js";
import { SkyAudio } from "./audio.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;
const world = buildWorld();
const flight = newFlight();
const audio = new SkyAudio();
flight.onRing = (count) => audio.chime(count);

const keys = new Set();
const mouse = { x: 0, y: 0, active: false };
let last = performance.now();

function poseForShot(name) {
  // Fixed, deterministic poses so the maker's screenshots are real renders
  // of exactly the scene a player can reach.
  flight.phase = "flying";
  flight.airborne = true;
  flight.elapsed = 42;
  flight.timeLeft = 198;
  flight.score = 3000;
  flight.throttle = 0.78;
  flight.speed = 74;
  if (name === "cover") {
    flight.pos = { x: -24, y: 88, z: -430 };
    flight.heading = 0.04;
    flight.pitch = 0.05;
    flight.roll = -0.12;
    flight.ring = 0;
    flight.score = 0;
    flight.message = "Harbor Gate ahead — line up the gold ring";
    flight.messageUntil = 99;
  } else if (name === "valley") {
    flight.pos = { x: 420, y: 178, z: -1760 };
    flight.heading = 0.72;
    flight.pitch = -0.03;
    flight.roll = 0.48;
    flight.ring = 3;
    flight.message = "Balloon Lane — bank right, mind the baskets";
    flight.messageUntil = 99;
  } else if (name === "cockpit") {
    flight.pos = { x: 34, y: 84, z: 780 };
    flight.heading = -0.045;
    flight.pitch = -0.055;
    flight.roll = 0.06;
    flight.ring = 9;
    flight.score = 9000;
    flight.camera = "cockpit";
    flight.message = "All rings clear — final approach, runway 36";
    flight.messageUntil = 99;
  } else if (name === "title") {
    flight.phase = "title";
    flight.pos = { x: -30, y: 105, z: -520 };
    flight.heading = 0.1;
    flight.pitch = 0.02;
    flight.roll = -0.18;
    flight.ring = 0;
    flight.score = 0;
  }
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) poseForShot(shot);

function readInput() {
  let pitch = 0;
  let roll = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) pitch += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) pitch -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) roll += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) roll -= 1;
  if (mouse.active && pitch === 0 && roll === 0) {
    roll = clamp(mouse.x * 1.5, -1, 1);
    pitch = clamp(-mouse.y * 1.4, -1, 1);
    if (Math.abs(roll) < 0.08) roll = 0;
    if (Math.abs(pitch) < 0.08) pitch = 0;
  }
  return {
    pitch,
    roll,
    throttleUp: keys.has("ShiftLeft") || keys.has("ShiftRight") || keys.has("Equal"),
    throttleDown: keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("Minus"),
  };
}

function begin() {
  audio.ensure();
  if (flight.phase === "title" || flight.phase === "won" || flight.phase === "crashed") {
    startRun(flight);
  }
}

addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  if (event.code === "Enter" || event.code === "Space") begin();
  if (event.code === "KeyR") {
    audio.ensure();
    startRun(flight);
  }
  if (event.code === "KeyP") {
    if (flight.phase === "flying") flight.phase = "paused";
    else if (flight.phase === "paused") flight.phase = "flying";
  }
  if (event.code === "KeyC") {
    flight.camera = flight.camera === "chase" ? "cockpit" : "chase";
  }
  if (event.code === "KeyM") {
    audio.ensure();
    flight.message = audio.toggleMute() ? "Sound off" : "Sound on";
    flight.messageUntil = flight.elapsed + 2;
  }
});
addEventListener("keyup", (event) => keys.delete(event.code));
canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener("pointerdown", begin);
canvas.addEventListener("pointerleave", () => { mouse.active = false; });

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) stepFlight(flight, readInput(), dt);
  const proj = drawScene(ctx, W, H, world, flight);
  drawHud(ctx, W, H, flight, proj);
  audio.update(flight);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
