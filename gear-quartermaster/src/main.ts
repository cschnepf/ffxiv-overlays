import { parseLogLine } from '@ffxiv/core';
import { GearTracker } from './tracker';
import { gearView } from './view-model';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const STORAGE_KEY = 'gear-quartermaster';
const RETRY_MS = 3000;
const RENDER_MS = 2000;

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const tracker = new GearTracker(load());
const $ = (id: string) => document.getElementById(id)!;

function row(className: string, ...cells: string[]) {
  const element = document.createElement('div');
  element.className = className;
  element.replaceChildren(...cells.map((text) => {
    const cell = document.createElement('span');
    cell.textContent = text;
    return cell;
  }));
  return element;
}

function render() {
  const view = gearView(tracker.snapshot());
  $('value').textContent = view.value;
  $('detail').textContent = view.detail;
  $('note').textContent = view.note;
  $('stats').replaceChildren(...view.stats.map(({ name, yours, best }) => row('', name, String(yours), String(best))));
  $('pieces').replaceChildren(...view.pieces.map(({ slot, name, source, isNew, worn, gain }) =>
    row(worn ? 'worn' : isNew ? 'new' : '', isNew ? `NEW ${slot}` : slot, name, worn ? '' : source, worn ? '✓' : gain)));
}

let playerId: number | null = null;

async function readMe() {
  const result = await callOverlayHandler({ call: 'getCombatants', ...(playerId !== null && { ids: [playerId] }) });
  const me = result?.combatants?.[0];
  if (!me?.Level) {
    setTimeout(readMe, RETRY_MS);
    return;
  }
  if (tracker.snapshot()) tracker.setLevel(me.Job, me.Level);
  else tracker.setJob(me.Job, me.Level);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker.save()));
  render();
}

addOverlayListener('LogLine', (e) => {
  const event = parseLogLine(e.line);
  if (!event) return;
  tracker.handle(event);
  if (event.type === 'playerStats') readMe();
  if (event.type === 'playerStats' || event.type === 'systemMessage' || event.type === 'contentFinder') render();
});
addOverlayListener('ChangePrimaryPlayer', (e) => {
  playerId = e.charID;
  readMe();
});
startOverlayEvents();
setInterval(render, RENDER_MS);
render();
