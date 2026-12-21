import { parseLogLine } from '@ffxiv/core';
import gcdRecasts from '../data/gcd-actions.json';
import positionalTable from '../data/positionals.json';
import { type PositionalTable, PositionalTracker, positionalsView } from './positionals';
import { UptimeTracker } from './uptime-tracker';
import { uptimeView } from './view-model';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const RENDER_MS = 250;
const recasts = gcdRecasts as Record<string, number>;
const recastOf = (id: number) => recasts[id];
const graceSec = Number(new URLSearchParams(location.search).get('grace') ?? 0);

let tracker: UptimeTracker | null = null;
let positionals: PositionalTracker | null = null;
let lastLogT = 0;
let lastLogWall = 0;

const $ = (id: string) => document.getElementById(id)!;

function setMe(id: number | string) {
  const hex = typeof id === 'number' ? id.toString(16).toUpperCase() : id.toUpperCase();
  tracker = new UptimeTracker(hex, recastOf, { graceSec });
  positionals = new PositionalTracker(hex, positionalTable as unknown as PositionalTable);
}

async function findMe() {
  const result = await callOverlayHandler({ call: 'getCombatants' });
  const me = result?.combatants?.[0];
  if (me?.ID) setMe(me.ID);
  else setTimeout(findMe, 3000);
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

function render() {
  const view = uptimeView(tracker?.snapshot(logNow()) ?? null);
  $('uptime').textContent = view.value;
  $('card').className = `card ${view.heat}`;
  setMercury(view.level);
  $('detail').textContent = view.detail;
  const lines = positionalsView(positionals?.snapshot() ?? []);
  $('positionals').replaceChildren(...lines.map(({ text, missed }) => {
    const div = document.createElement('div');
    div.textContent = text;
    if (missed) div.className = 'missed';
    return div;
  }));
}

addOverlayListener('LogLine', (e) => {
  const event = parseLogLine(e.line);
  if (!event) return;
  lastLogT = event.t;
  lastLogWall = Date.now() / 1000;
  tracker?.handle(event);
  positionals?.handle(event);
});
addOverlayListener('ChangePrimaryPlayer', (e) => setMe(e.charID));
startOverlayEvents();
findMe();
setInterval(render, RENDER_MS);
render();
