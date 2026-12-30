import { parseLogLine } from '@ffxiv/core';
import gcdRecasts from '../data/gcd-actions.json';
import positionalTable from '../data/positionals.json';
import { type PositionalTable, PositionalTracker, positionalsView } from './positionals';
import { BestRunTracker } from './best-run';
import { RotationTracker, rotationView } from './rotation';
import { rotationTable } from './rotation-table';
import { RunStore } from './run-store';
import { UptimeTracker } from './uptime-tracker';
import { bestRunView, isCombatJob, uptimeView } from './view-model';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const RENDER_MS = 250;
const recasts = gcdRecasts as Record<string, number>;
const recastOf = (id: number) => recasts[id];
const graceSec = Number(new URLSearchParams(location.search).get('grace') ?? 0);

// Skipping the start of a pull raises the number, so those runs are kept apart.
const runs = new RunStore(() => localStorage, graceSec > 0 ? `dps-coach.best-runs.grace-${graceSec}` : 'dps-coach.best-runs');

let tracker: UptimeTracker | null = null;
let positionals: PositionalTracker | null = null;
let race: BestRunTracker | null = null;
let rotation: RotationTracker | null = null;
let jobId: number | null = null;
let zoneId: number | null = null;
let lastLogT = 0;
let lastLogWall = 0;

const $ = (id: string) => document.getElementById(id)!;

function setMe(id: number | string) {
  const hex = typeof id === 'number' ? id.toString(16).toUpperCase() : id.toUpperCase();
  const uptime = new UptimeTracker(hex, recastOf, { graceSec });
  tracker = uptime;
  positionals = new PositionalTracker(hex, positionalTable as unknown as PositionalTable);
  rotation = new RotationTracker(hex, rotationTable, (t) => uptime.activeUntil(t));
  race = new BestRunTracker(hex, {
    runs,
    pctAt: (t) => uptime.snapshot(t)?.pct ?? null,
    where: () => (jobId && zoneId ? `${zoneId}|${jobId}` : null),
  });
}

async function findMe() {
  const result = await callOverlayHandler({ call: 'getCombatants' });
  const me = result?.combatants?.[0];
  if (!me?.ID) {
    setTimeout(findMe, 3000);
    return;
  }
  jobId ??= me.Job || null;
  setMe(me.ID);
  if (me.Job && me.Level) rotation?.setJob(me.Job, me.Level);
}

function logNow(): number {
  return lastLogT + (Date.now() / 1000 - lastLogWall);
}

const TUBE_BOTTOM = 60;
const TUBE_HEIGHT = 50;
const BULB_OVERLAP = 6;

function setMercury(level: number) {
  const height = level * TUBE_HEIGHT;
  $('mercury').setAttribute('y', String(TUBE_BOTTOM - height));
  $('mercury').setAttribute('height', String(height + BULB_OVERLAP));
}

function setGhost(level: number | null) {
  $('ghost').style.display = level === null ? 'none' : '';
  $('ghost').style.transform = `translateY(${TUBE_BOTTOM - (level ?? 0) * TUBE_HEIGHT}px)`;
}

function render() {
  const fights = isCombatJob(jobId);
  const view = uptimeView(tracker?.snapshot(logNow()) ?? null, jobId);
  $('uptime').textContent = view.value;
  $('card').className = `card ${view.heat}`;
  setMercury(view.level);
  $('detail').textContent = view.detail;
  const best = bestRunView((fights && race?.snapshot(logNow())) || null);
  $('best').textContent = best.text;
  $('best').className = best.tone;
  setGhost(best.ghostLevel);
  const lines = positionalsView((fights && positionals?.snapshot()) || []);
  $('positionals').replaceChildren(...lines.map(({ text, missed }) => {
    const div = document.createElement('div');
    div.textContent = text;
    if (missed) div.className = 'missed';
    return div;
  }));
  renderRotation(fights);
}

function renderRotation(fights: boolean) {
  const now = logNow();
  const snapshot = fights && rotation?.snapshot(now);
  const lines = snapshot ? rotationView({ ...snapshot, pause: tracker?.longestPause(now) ?? null }) : [];
  $('rotation').replaceChildren(...lines.map((text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div;
  }));
}

addOverlayListener('LogLine', (e) => {
  const event = parseLogLine(e.line);
  if (!event) return;
  lastLogT = event.t;
  lastLogWall = Date.now() / 1000;
  if (event.type === 'playerStats') jobId = event.jobId;
  tracker?.handle(event);
  positionals?.handle(event);
  rotation?.handle(event);
  // Reads the finished pull's uptime, so it goes after the uptime tracker.
  race?.handle(event);
});
addOverlayListener('ChangeZone', (e) => { zoneId = e.zoneID; });
addOverlayListener('ChangePrimaryPlayer', (e) => setMe(e.charID));
startOverlayEvents();
findMe();
setInterval(render, RENDER_MS);
render();
