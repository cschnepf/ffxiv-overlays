import { parseLogLine } from '@ffxiv/core';
import { Pager } from './paging';
import { GearTracker } from './tracker';
import { gearView, type PieceRow, type StatRow } from './view-model';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const STORAGE_KEY = 'gear-quartermaster';
const RETRY_MS = 3000;
const RENDER_MS = 2000;
const TEXT_SIZE_KEY = 'gear-quartermaster-text-size';
const TEXT_SIZE = { default: 15, min: 11, max: 24 };

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const tracker = new GearTracker(load());
const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => $(id) as HTMLButtonElement;

function element(tag: string, className: string, ...children: (Node | string)[]) {
  const created = document.createElement(tag);
  created.className = className;
  created.append(...children);
  return created;
}

function pieceElement({ count, name, source, isNew, worn, gain }: PieceRow) {
  const title = element('div', 'name', count > 1 ? `${name} ×${count}` : name);
  const where = element('div', 'source', worn ? '✓ wearing it' : [isNew && 'NEW', gain, source].filter(Boolean).join(' · '));
  return element('div', worn ? 'piece worn' : isNew ? 'piece new' : 'piece', title, where);
}

const statElement = ({ name, yours, best }: StatRow) =>
  element('div', 'stat', element('span', '', name), element('span', 'yours', String(yours)), element('span', 'best', `BiS ${best}`));

const pagers = { pieces: new Pager(), stats: new Pager() };
let showing: keyof typeof pagers = 'pieces';
let shown = 0;

function showPage(rows: HTMLElement[]) {
  const pager = pagers[showing];
  pager.keepWithin(rows.length);
  $('rows').replaceChildren();
  shown = 0;
  for (const added of rows.slice(pager.start)) {
    $('rows').append(added);
    if (shown > 0 && $('card').offsetHeight > innerHeight) {
      added.remove();
      break;
    }
    shown++;
  }
  const end = pager.start + shown;
  $('page').textContent = shown < rows.length ? `${shown > 1 ? `${pager.start + 1}–${end}` : end} of ${rows.length}` : '';
  button('back').disabled = !pager.canGoBack;
  button('next').disabled = end >= rows.length;
  $('switch').textContent = showing === 'pieces' ? 'Stats' : 'Gear';
}

function render() {
  const view = gearView(tracker.snapshot());
  $('value').textContent = view.value;
  $('detail').textContent = view.detail;
  $('note').textContent = view.note;
  $('hidden').textContent = showing === 'pieces' ? view.hidden : '';
  $('buttons').hidden = view.stats.length === 0;
  showPage(showing === 'pieces' ? view.pieces.map(pieceElement) : view.stats.map(statElement));
}

let textSize = Number(localStorage.getItem(TEXT_SIZE_KEY)) || TEXT_SIZE.default;

function resizeText(change: number) {
  textSize = Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, textSize + change));
  document.documentElement.style.fontSize = `${textSize}px`;
  localStorage.setItem(TEXT_SIZE_KEY, String(textSize));
  button('smaller').disabled = textSize === TEXT_SIZE.min;
  button('bigger').disabled = textSize === TEXT_SIZE.max;
}

function onClick(id: string, act: () => void) {
  $(id).addEventListener('click', () => {
    act();
    render();
  });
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
onClick('back', () => pagers[showing].back());
onClick('next', () => pagers[showing].next(shown));
onClick('switch', () => {
  showing = showing === 'pieces' ? 'stats' : 'pieces';
});
onClick('smaller', () => resizeText(-1));
onClick('bigger', () => resizeText(1));
resizeText(0);
startOverlayEvents();
addEventListener('resize', render);
setInterval(render, RENDER_MS);
render();
