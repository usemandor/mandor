import type { ChainLog } from '@mandor/schema';

import { consoleText } from './console-text.js';

/** How much of a console is told: a script may write a megabyte of it. */
type Room = { lines: number; chars: number };

/** The console of a request told among others. */
const AMONG_OTHERS: Room = { lines: 50, chars: 16 * 1024 };

/** The console of the one request that was asked for. */
export const ALONE: Room = { lines: 200, chars: 32 * 1024 };

/** A line a script wrote cut to what fits, saying how much it lost; a notice is always short. */
function cutLine(log: ChainLog, room: number): ChainLog {
    if ('notice' in log || log.text.length <= room) {
        return log;
    }

    const left = log.text.length - room;

    return { ...log, text: `${log.text.slice(0, room)}… (${String(left)} more characters)` };
}

/**
 * The first lines of a console and how many more there were. The line that passes what fits is
 * the last one, cut: a script that prints a whole body writes it in one.
 */
export function shownLogs(
    logs: readonly ChainLog[],
    room: Room = AMONG_OTHERS,
): { logs: ChainLog[]; omitted: number } {
    const shown: ChainLog[] = [];
    let left = room.chars;

    for (const log of logs.slice(0, room.lines)) {
        if (left <= 0) {
            break;
        }

        shown.push(cutLine(log, left));
        left -= consoleText(log).length;
    }

    return { logs: shown, omitted: logs.length - shown.length };
}
