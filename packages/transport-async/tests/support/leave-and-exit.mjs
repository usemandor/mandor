/**
 * Runs `leave-all.ts` in a process of its own, which ends the moment it let go of its
 * connections: only a process that is gone proves that nothing was left to a later turn.
 */
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const [port, tcpPort] = process.argv.slice(2);
const { module } = await runnerImport(fileURLToPath(new URL('./leave-all.ts', import.meta.url)));

await module.leaveAll(Number(port), Number(tcpPort));
process.exit(0);
