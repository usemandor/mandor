import { leadingLookaheads } from './leading-lookaheads.js';
import { flagsOf, linearRegex, uncheckedName } from './pattern-risk.js';

/**
 * Past this many characters a text goes straight to the linear engine: V8 hands it over only
 * when one start backtracks too much, never when each of many starts walks the text again.
 */
const LONG_TEXT = 4_000;

/** Answers for one regex, in time that grows with the text however long it is. */
function answering(pattern: string, flags: string): (text: string) => boolean {
    const regex = new RegExp(pattern, flags);
    const forLong = linearRegex(pattern, flags) ?? regex;

    return (text) => (text.length > LONG_TEXT ? forLong : regex).test(text);
}

/**
 * The regex a pattern is checked with, read without `u` unless it needs it, so the linear engine
 * can take it. A pattern that opens with lookaheads is no text that engine takes: it answers by
 * its parts, each a regex of its own.
 */
export function patternMatcher(pattern: string): RegExp {
    const flags = flagsOf(pattern);
    const whole = new RegExp(pattern, flags);
    const { asked, rest } = leadingLookaheads(pattern);

    const questions = asked.map(({ negated, part }) => ({
        negated,
        answer: answering(part, flags),
    }));
    const body = answering(rest, flags);

    return Object.assign(whole, {
        test: (text: string): boolean =>
            questions.every(({ negated, answer }) => answer(text) !== negated) && body(text),
    });
}

/**
 * The regex property names are read with, as the checker reads them; `null` for a text that is no
 * regex, and for a pattern the checker leaves out.
 */
export function nameRegex(pattern: string): RegExp | null {
    try {
        return uncheckedName(pattern) ? null : patternMatcher(pattern);
    } catch {
        return null;
    }
}
