// EMBER RUN — tuning and palette. One job: every number the game balances on lives here,
// so a tweak never means hunting through logic files.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const PALETTE = {
  bg: '#0A0A12',
  wall: '#1B1B2F',
  grid: '#14142A',
  player: '#00F0FF',
  playerCore: '#E8FFFF',
  ember: '#3D7BFF',
  emberCore: '#BFE0FF',
  risky: '#FFE600',
  wraith: '#FF2E63',
  wraithDark: '#C81E4E',
  lethal: '#FF0055',
  gold: '#FFE600',
  score: '#FFE600',
  text: '#EDEDF2',
  dim: '#8A8AA3',
  flameLow: '#FF5533',
};

export const PLAYER = {
  radius: 36,
  speed: 340,
  accel: 2600,
  friction: 2200,
  dashSpeed: 950,
  dashTime: 0.16,
  dashCooldown: 1.2,
  dashInvuln: 0.3,
  hitInvuln: 1.5,
};

export const FLAME = {
  max: 100,
  drainPerSec: 2.2,
  emberFuel: 14,
  hitFuelCost: 20,
  emptyRefill: 55,
  lives: 3,
};

export const EMBER = {
  radius: 12,
  value: 10,
  targetCount: 22,
  riskDist: 150,
  riskMult: 2,
};

export const GRAZE = {
  dist: 100,
  hitDist: 42,
  chainWindowSec: 4,
  award: 25,
};

// Multipliers earned by the graze chain: 0 grazes = x1, then x2, x4, x8.
export const MULT_STEPS = [1, 2, 4, 8];

export const WAVE = {
  seconds: 22,
  baseWraiths: 4,
  maxWraiths: 14,
  clearBonus: 100,
  bossEvery: 3, // every 3rd wave is a boss wave
  bossWraithCap: 5, // regular wraiths stay few while the boss is up
};

// Named waves: every wave has a ring name, so the HUD reads like a gauntlet,
// not a counter. Boss waves (every 3rd) are all the EMBER COIL — the named
// ring the fight builds toward.
const WAVE_NAMES = ['FIRST SPARK', 'ASH DRIFT', 'CINDER ROAD', 'WRAITH TIDE', 'EMBERFALL', 'DUSK SWARM'];
export function waveName(wave) {
  if (wave % WAVE.bossEvery === 0) return 'EMBER COIL';
  return WAVE_NAMES[(wave - 1) % WAVE_NAMES.length];
}

// The boss: one big wraith with a health bar and three phases. It arrives on
// every 3rd wave and is the fight the whole run builds toward.
export const BOSS = {
  radius: 64,
  hp: 60,
  ringBullets: 14,
  ringIntervalSec: 2.4,
  ringSpeed: 150,
  spiralIntervalSec: 0.14,
  spiralArms: 2,
  spiralStep: 0.32,
  aimedIntervalSec: 1.6,
  aimedShots: 3,
  aimedSpread: 0.18,
  speed: [55, 85, 110], // per phase 1/2/3
  dashHitDamage: 10, // dashing into the boss hurts it
  cashInDamage: 20, // a full charge cashed in hurts it more
  killBonus: 500,
};

// Boss bullets: slow pink orbs, telegraphed by the ring/spiral they arrive in.
// A bullet that only just misses you is a graze, same as a wraith.
export const BULLET = {
  radius: 9,
  speed: 150,
  lifeSec: 6,
  grazeDist: 78,
  hitDist: 34,
};

// Charge: grazes and embers fill the meter; C cashes it in for a score bomb
// that clears every bullet and wounds the boss.
export const CHARGE = {
  max: 100,
  perGraze: 12,
  perBulletGraze: 6,
  perEmber: 2,
  perRiskyEmber: 4,
  cashInBase: 250,
};

export const WRAITH = {
  chaser: { radius: 30, speed: 95, speedPerWave: 10 },
  dasher: { radius: 28, speed: 70, stalkSec: 1.6, telegraphSec: 0.5, lungeSpeed: 520, lungeSec: 0.35, recoverSec: 0.8 },
  weaver: { radius: 28, speed: 120, speedPerWave: 8, wobbleHz: 2.2, wobbleAmp: 140 },
};

export const DEATH_FREEZE_MS = 200;

// Render clock: in staged (?shot=) frames the blink prompts are forced on so a
// screenshot never catches them off. Live play uses performance.now().
export const renderClock = { staged: false };
export function clockNow() {
  return renderClock.staged ? 100 : performance.now();
}
