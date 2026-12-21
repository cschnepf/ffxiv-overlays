import { parseLogLine } from '@ffxiv/core';
import { nextPageStart } from './paging';
import { GearTracker } from './tracker';
import { gearView, type PieceRow } from './view-model';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const STORAGE_KEY = 'gear-quartermaster';
const RETRY_MS = 3000;
const RENDER_MS = 2000;
const PAGE_MS = 8000;

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const tracker = new GearTracker(load());
const $ = (id: string) => document.getElementById(id)!;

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

let pageStart = 0;
let pageSize = 0;
let pieceCount = 0;

function showPage(pieces: PieceRow[]) {
  if (pageStart >= pieces.length) pageStart = 0;
  pieceCount = pieces.length;
  pageSize = 0;
  $('page').textContent = pieces.length ? '\u00a0' : '';
  $('pieces').replaceChildren();
  for (const piece of pieces.slice(pageStart)) {
    const added = pieceElement(piece);
    $('pieces').append(added);
    if (pageSize > 0 && $('card').offsetHeight > innerHeight) {
      added.remove();
      break;
    }
    pageSize++;
  }
  $('page').textContent = pageSize < pieceCount ? `${pageStart + 1}–${pageStart + pageSize} of ${pieceCount}` : '';
}

function render() {
  const view = gearView(tracker.snapshot());
  $('value').textContent = view.value;
  $('detail').textContent = view.detail;
  $('note').textContent = view.note;
  showPage(view.pieces);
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
addEventListener('resize', render);
setInterval(render, RENDER_MS);
setInterval(() => {
  pageStart = nextPageStart(pageStart, pageSize, pieceCount);
  render();
}, PAGE_MS);
render();
