import { whenOf, type When } from './when-of.js';

export type Moment = Omit<When, 'key'> & { key: When['key'] | 'justNow' };

const MINUTE = 60_000;

/** When a change was made, as its header says it. */
export function momentOf(at: string, now: Date, language: string): Moment {
    const when = whenOf(at, now, language);

    if (now.getTime() - new Date(at).getTime() < MINUTE) {
        return { ...when, key: 'justNow' };
    }

    return when;
}
