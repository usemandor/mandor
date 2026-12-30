import { leadingLookaheads } from './leading-lookaheads.js';
import { flagsOf, uncheckedName } from './pattern-risk.js';

/**
 * The regex a pattern is checked with, read without `u` unless it needs it, so one that
 * backtracks too much goes to the linear engine. A pattern that opens with lookaheads is no text
 * that engine takes: it answers by its parts, each a regex of its own.
 */
export function patternMatcher(pattern: string): RegExp {
    const flags = flagsOf(pattern);
    const whole = new RegExp(pattern, flags);
    const { asked, rest } = leadingLookaheads(pattern);

    if (asked.length === 0) {
        return whole;
    }

    const questions = asked.map(({ negated, part }) => ({
        negated,
        regex: new RegExp(part, flags),
    }));
    const body = new RegExp(rest, flags);

    return Object.assign(whole, {
        test: (text: string): boolean =>
            questions.every(({ negated, regex }) => regex.test(text) !== negated) &&
            body.test(text),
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
