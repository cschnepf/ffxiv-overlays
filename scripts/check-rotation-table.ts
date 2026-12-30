// Compares dps-coach/src/rotation-table.ts with xivapi: level, recast and charges of every cooldown.
import { rotationTable } from '../dps-coach/src/rotation-table.ts';

interface Row { row_id: number; fields: { Name: string; ClassJobLevel: number; Recast100ms: number; MaxCharges: number } }

const ids = Object.values(rotationTable).flatMap((job) => job.cooldowns.flatMap((c) => c.actionIds));
const params = new URLSearchParams({ rows: ids.join(','), fields: 'Name,ClassJobLevel,Recast100ms,MaxCharges', limit: '500' });
const { rows } = (await (await fetch(`https://v2.xivapi.com/api/sheet/Action?${params}`)).json()) as { rows: Row[] };
const actions = new Map(rows.map((r) => [r.row_id, r.fields]));

let problems = 0;
for (const [jobId, { cooldowns }] of Object.entries(rotationTable)) {
  for (const { actionIds, stages } of cooldowns) {
    const found = actionIds.map((id) => actions.get(id)!);
    const first = stages[0]!;
    const lowest = found.reduce((a, b) => (b.ClassJobLevel < a.ClassJobLevel ? b : a));
    const matches = lowest.ClassJobLevel === first.level && lowest.Recast100ms / 10 === first.recastSec
      && Math.max(1, lowest.MaxCharges) === (first.charges ?? 1);
    const named = stages.every((s) => found.some((a) => a.Name.includes(s.name)));
    if (matches && named) continue;
    problems++;
    console.log(jobId, stages, found);
  }
}
console.log(`${ids.length} actions checked, ${problems} to look at`);
