// Deterministic valley: one seeded generator builds the whole course,
// so every pilot flies the same ring run over the same fields.
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const RUNWAY = {
  x: 0,
  zNear: 470,
  zFar: -470,
  halfWidth: 25,
  heading: 0,
};

export const RINGS = [
  { x: 0, y: 96, z: -760, r: 58, name: "Harbor Gate" },
  { x: 300, y: 150, z: -1280, r: 56, name: "Orchard Bend" },
  { x: 660, y: 205, z: -1720, r: 54, name: "Copper Ridge" },
  { x: 800, y: 165, z: -2320, r: 54, name: "Balloon Lane" },
  { x: 430, y: 235, z: -2880, r: 52, name: "Cloud Shelf" },
  { x: -60, y: 275, z: -3260, r: 52, name: "North Star" },
  { x: -560, y: 215, z: -2820, r: 54, name: "Pine Descent" },
  { x: -680, y: 155, z: -2120, r: 56, name: "Lake Turn" },
  { x: -420, y: 118, z: -1420, r: 58, name: "Home Stretch" },
];

const FIELD_COLORS = ["#79a94e", "#8fbc57", "#c9a94e", "#5f9450", "#a8bf5a", "#7d9b45", "#d3b95e"];

export function buildWorld() {
  const rand = makeRandom(20261219);
  const fields = [];
  for (let gx = -7; gx <= 7; gx++) {
    for (let gz = -10; gz <= 3; gz++) {
      if (Math.abs(gx) < 1 && gz > -2) continue;
      fields.push({
        x: gx * 430 + (rand() - 0.5) * 60,
        z: gz * 430 + (rand() - 0.5) * 60,
        w: 400 + rand() * 70,
        d: 400 + rand() * 70,
        color: FIELD_COLORS[Math.floor(rand() * FIELD_COLORS.length)],
      });
    }
  }
  const mountains = [];
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2 + rand() * 0.1;
    const radius = 3900 + rand() * 1500;
    mountains.push({
      x: Math.sin(angle) * radius,
      z: -1500 + Math.cos(angle) * radius,
      h: 520 + rand() * 760,
      w: 620 + rand() * 720,
      snow: 0.42 + rand() * 0.2,
      tone: rand(),
    });
  }
  const trees = [];
  for (let i = 0; i < 420; i++) {
    const x = (rand() - 0.5) * 5600;
    const z = 900 - rand() * 5200;
    if (Math.abs(x) < 90 && z > -700) continue;
    trees.push({ x, z, s: 9 + rand() * 15, tone: rand() });
  }
  const houses = [];
  for (let i = 0; i < 64; i++) {
    const side = rand() > 0.5 ? 1 : -1;
    houses.push({
      x: side * (180 + rand() * 1500),
      z: 500 - rand() * 3900,
      w: 26 + rand() * 30,
      h: 16 + rand() * 18,
      roof: ["#a84a3a", "#7a4a63", "#405a7a", "#b06a35"][Math.floor(rand() * 4)],
    });
  }
  const balloons = [
    { x: 520, y: 190, z: -2050, r: 34, c1: "#e4572e", c2: "#f6c453" },
    { x: 950, y: 250, z: -2620, r: 38, c1: "#2e86ab", c2: "#f2f5ea" },
    { x: -300, y: 300, z: -3050, r: 36, c1: "#7b5ea7", c2: "#f6c453" },
    { x: -880, y: 190, z: -1800, r: 32, c1: "#3a9d6e", c2: "#f2f5ea" },
    { x: 180, y: 150, z: -1050, r: 28, c1: "#d1495b", c2: "#f6c453" },
  ];
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rand() - 0.5) * 7000,
      y: 430 + rand() * 420,
      z: 1200 - rand() * 6500,
      s: 90 + rand() * 220,
      puff: 3 + Math.floor(rand() * 4),
    });
  }
  const lake = { x: -1280, z: -2450, rx: 440, rz: 310 };
  const river = [];
  for (let i = 0; i <= 24; i++) {
    river.push({ x: 1150 - i * 34 + Math.sin(i * 0.7) * 170, z: 700 - i * 185 });
  }
  return { fields, mountains, trees, houses, balloons, clouds, lake, river };
}

export function distance3(a, b) {
  const dx = a.x - b.x;
  const dy = (a.y || 0) - (b.y || 0);
  const dz = a.z - b.z;
  return Math.hypot(dx, dy, dz);
}

export function onRunway(p) {
  return Math.abs(p.x - RUNWAY.x) <= RUNWAY.halfWidth && p.z <= RUNWAY.zNear && p.z >= RUNWAY.zFar;
}
