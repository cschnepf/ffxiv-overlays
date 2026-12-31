import { parseLogLine } from '@ffxiv/core';
import { Pager } from './paging';
import { IgnoreList } from './ignored';
import { hasGear, type Item, setGear } from './items';
import { jobIdOf, nameOf } from './jobs';
import { Loader } from './loader';
import { fetchSource, type Source, sourceText } from './sources';
import { browserStore } from './store';
import { GearTracker } from './tracker';
import { gearView, loadingView, type MeldRow, type OtherRow, type PieceRow, type StatRow } from './view-model';
import { WaitingLine } from './waiting-line';
import { fetchGear } from './xivapi';

declare function addOverlayListener(event: string, cb: (e: any) => void): void;
declare function startOverlayEvents(): void;
declare function callOverlayHandler(msg: object): Promise<any>;

const STORAGE_KEY = 'gear-quartermaster';
const RETRY_MS = 3000;
const RENDER_MS = 1000;
const DAY_MS = 86_400_000;
const IGNORED_KEY = 'gear-quartermaster-ignored';
const TEXT_SIZE_KEY = 'gear-quartermaster-text-size';
const TEXT_SIZE = { default: 15, min: 11, max: 24 };

function load(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}');
  } catch {
    return {};
  }
}

const tracker = new GearTracker(load(STORAGE_KEY));
const ignoreList = new IgnoreList(load(IGNORED_KEY));
let showIgnored = false;
let openKey: string | undefined;
const store = browserStore(STORAGE_KEY);
const gear = new Loader<Item[]>({
  prefix: 'gear/2/', store, maxAgeMs: DAY_MS, parallel: 1, onChange: gearChanged,
  fetch: (jobId, signal) => fetchGear(Number(jobId), signal),
});
const sources = new Loader<Source>({ prefix: 'source/1/', store, maxAgeMs: 7 * DAY_MS, parallel: 4, onChange: render, fetch: fetchSource });
const line = new WaitingLine(isReady);

function isReady(jobId: number) {
  if (!nameOf(jobId) || hasGear(jobId)) return true;
  const status = gear.get(String(jobId));
  if (status.state !== 'ready') return false;
  setGear(jobId, status.value);
  return true;
}

function gearChanged() {
  line.run();
  render();
}

function currentView() {
  const { waitingFor } = line;
  if (waitingFor !== null) {
    const status = gear.get(String(waitingFor));
    if (status.state !== 'ready') return loadingView(waitingFor, status, Date.now());
  }
  const snapshot = tracker.snapshot();
  const status = snapshot && nameOf(snapshot.jobId) ? gear.get(String(snapshot.jobId)) : null;
  const outdatedFrom = status?.state === 'ready' ? status.outdatedFrom : undefined;
  const ids = snapshot ? ignoreList.at(snapshot.jobId, snapshot.level) : new Set<number>();
  return gearView(snapshot, (item) => sourceText(item, sources.get(String(item.id))), { ids, show: showIgnored }, outdatedFrom, openKey);
}

const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => $(id) as HTMLButtonElement;

function element(tag: string, className: string, ...children: (Node | string)[]) {
  const created = document.createElement(tag);
  created.className = className;
  created.append(...children);
  return created;
}

function ignoreButton({ id, ignored }: PieceRow) {
  const created = element('button', 'ignore', ignored ? '↩' : '✕') as HTMLButtonElement;
  created.title = ignored ? 'Stop ignoring' : 'Ignore this piece until the next level';
  created.addEventListener('click', () => {
    const snapshot = tracker.snapshot();
    if (!snapshot) return;
    ignoreList.toggle(snapshot.jobId, snapshot.level, id);
    localStorage.setItem(IGNORED_KEY, JSON.stringify(ignoreList.save()));
    render();
  });
  return created;
}

function othersButton({ key }: PieceRow) {
  const created = element('button', 'more', '▾') as HTMLButtonElement;
  created.title = 'Next best pieces';
  created.addEventListener('click', () => {
    openKey = key;
    pagers.others = new Pager();
    render();
  });
  return created;
}

const otherElement = ({ name, gain, source }: OtherRow) =>
  element('div', 'piece', element('div', 'about', element('div', 'name', name), element('div', 'source', element('span', 'gain', gain), ` · ${source}`)));

function pieceElement(row: PieceRow) {
  const { count, name, source, isNew, worn, gain, ignored, hasOthers } = row;
  const title = element('div', 'name', count > 1 ? `${name} ×${count}` : name);
  const facts = [isNew && 'NEW', gain && element('span', 'gain', gain), source].filter(Boolean) as (Node | string)[];
  const where = element('div', 'source', ...(worn ? ['✓ wearing it'] : facts.flatMap((fact, i) => (i > 0 ? [' · ', fact] : [fact]))));
  const kind = [worn ? 'worn' : isNew && 'new', ignored && 'ignored'].filter(Boolean).join(' ');
  return element('div', `piece ${kind}`, element('div', 'about', title, where), ...(hasOthers ? [othersButton(row)] : []), ...(worn ? [] : [ignoreButton(row)]));
}

const meldElement = ({ name, worn, materia }: MeldRow) =>
  element('div', `piece ${worn ? 'worn' : ''}`, element('div', 'about', element('div', 'name', worn ? `✓ ${name}` : name), element('div', 'source materia', materia)));

const statElement = ({ name, yours, best }: StatRow) =>
  element('div', 'stat', element('span', '', name), element('span', 'yours', String(yours)), element('span', 'best', `BiS ${best}`));

const pagers = { pieces: new Pager(), stats: new Pager(), others: new Pager(), melds: new Pager() };
let showing: 'pieces' | 'stats' | 'melds' = 'pieces';
const page = () => (openKey === undefined ? showing : 'others');
let shown = 0;
let drawn = '';

function shorten(row: HTMLElement) {
  row.classList.add('short');
  row.title = row.querySelector('.source')?.textContent ?? '';
}

function showPage(rows: HTMLElement[]) {
  const pager = pagers[page()];
  pager.keepWithin(rows.length);
  $('rows').replaceChildren();
  $('note').hidden = false;
  shown = 0;
  for (const added of rows.slice(pager.start)) {
    $('rows').append(added);
    // One long item name can fill a small window: the buttons matter more than the note.
    if (shown === 0) {
      $('note').hidden = $('card').offsetHeight > innerHeight;
      if ($('card').offsetHeight > innerHeight) shorten(added);
    } else if ($('card').offsetHeight > innerHeight) {
      added.remove();
      break;
    }
    shown++;
  }
  const end = pager.start + shown;
  $('page').textContent = shown < rows.length ? `${shown > 1 ? `${pager.start + 1}–${end}` : end} of ${rows.length}` : '';
  button('back').disabled = !pager.canGoBack;
  button('next').disabled = end >= rows.length;
  const onePage = !pager.canGoBack && end >= rows.length;
  $('back').hidden = onePage;
  $('next').hidden = onePage;
  $('switch').textContent = { pieces: 'Stats', stats: 'Gear', others: 'Back', melds: 'Back' }[page()];
}

function render() {
  const view = currentView();
  const { others } = view;
  if (!others) openKey = undefined;
  if (showing === 'melds' && view.melds.length === 0) showing = 'pieces';
  // Redrawing replaces the buttons, which would swallow a click in progress.
  const looks = JSON.stringify([view, page(), pagers[page()].start, textSize, innerWidth, innerHeight]);
  if (looks === drawn) return;
  drawn = looks;
  $('value').textContent = view.value;
  $('score').style.width = view.value.endsWith('%') ? view.value : '0';
  $('detail').textContent = view.detail;
  const instead = others && (others.rows.length > 0 ? `instead of ${others.insteadOf}:` : `nothing else to get instead of ${others.insteadOf}`);
  $('melds').hidden = view.melds.length === 0 || page() === 'melds';
  $('note').textContent = instead ?? (page() === 'melds' ? 'materia for the best pieces, guaranteed slots only' : view.note);
  $('ignored').textContent = page() === 'pieces' ? view.ignored : '';
  $('buttons').hidden = view.stats.length === 0;
  if (others) showPage(others.rows.map(otherElement));
  else showPage({ pieces: () => view.pieces.map(pieceElement), stats: () => view.stats.map(statElement), melds: () => view.melds.map(meldElement) }[showing]());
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
  line.add(jobIdOf(me.Job), () => {
    if (tracker.snapshot()) tracker.setLevel(me.Job, me.Level);
    else tracker.setJob(me.Job, me.Level);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker.save()));
  });
  render();
}

addOverlayListener('LogLine', (e) => {
  const event = parseLogLine(e.line);
  if (!event) return;
  const aboutGear = event.type === 'playerStats' || event.type === 'systemMessage' || event.type === 'contentFinder';
  if (event.type === 'playerStats') line.play(jobIdOf(event.jobId));
  // Other lines only tell the time, so there is no need to keep them while waiting.
  if (aboutGear || line.waitingFor === null) {
    const jobId = event.type === 'playerStats' ? jobIdOf(event.jobId) : null;
    line.add(jobId, () => tracker.handle(event), event.type === 'contentFinder');
  }
  if (event.type === 'playerStats') readMe();
  if (aboutGear) render();
});
addOverlayListener('GearSetsChanged', ({ current, sets }) => {
  tracker.setGearSets({ current, sets });
  render();
});
addOverlayListener('ChangePrimaryPlayer', (e) => {
  // The game only saves a character's sets once they change gear, so the last character's would linger.
  if (playerId !== null && playerId !== e.charID) tracker.setGearSets({ current: 0, sets: [] });
  playerId = e.charID;
  readMe();
});
onClick('back', () => pagers[page()].back());
onClick('next', () => pagers[page()].next(shown));
onClick('switch', () => {
  if (openKey !== undefined) openKey = undefined;
  else showing = showing === 'pieces' ? 'stats' : 'pieces';
});
onClick('melds', () => {
  openKey = undefined;
  showing = 'melds';
  pagers.melds = new Pager();
});
onClick('ignored', () => {
  showIgnored = !showIgnored;
});
onClick('smaller', () => resizeText(-1));
onClick('bigger', () => resizeText(1));
resizeText(0);
startOverlayEvents();
addEventListener('resize', render);
setInterval(render, RENDER_MS);
render();
