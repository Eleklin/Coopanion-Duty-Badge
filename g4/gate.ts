// Appended only to the compiled 0.2.30 cache. Do not autoapply on update.
import { readFileSync as dutyRead, existsSync as dutyExists } from 'node:fs';
import { createHash as dutyHash } from 'node:crypto';
export function dutyPayloadReady(appRoot: string): boolean {
  try {
    const root = join(appRoot, '..', '..');
    const hash = (p: string) => dutyHash('sha256').update(dutyRead(join(root, p))).digest('hex');
    if (dutyExists(join(root,'.coopanion-update')) || dutyExists(join(root,'.coopanion-update-cleanup'))) return false;
    const phase = dutyRead(join(root,'.duty-0230','state'),'utf8');
    if (phase !== 'ACTIVE ' + hash('resources/app/build/core-modules.json')) return false;
    return Object.entries(__CHECKS__).every(([p, expected]) => hash(p) === expected);
  } catch { return false; }
}
