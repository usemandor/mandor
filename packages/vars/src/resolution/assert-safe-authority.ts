import { scanTemplate } from '@mandor/schema';

import { resolveText } from './resolve-text.js';
import { UnsafeAuthorityError } from './unsafe-authority-error.js';
import type { VariableScope } from './variable-scope.js';

const AUTHORITY_END = /[/?#]/u;
const MOVES_AUTHORITY = /[/@?#]/u;

/**
 * Refuses a template whose authority holds a variable that could move it. The check runs on
 * the template and the values, before the resolved URL exists: afterwards `a@evil.test` is just
 * a host. A template with no `://` has no authority to protect — a leading `{{baseUrl}}` is
 * allowed to be a whole origin — and is let through.
 *
 * `scope` is the one the send resolves against: a level measured apart from it would refuse
 * values that are never sent and let through the ones that are. A value can hold placeholders
 * of its own, so what is measured is the value once it resolves.
 */
export function assertSafeAuthority(template: string, scope: VariableScope): void {
    const separator = template.indexOf('://');

    if (separator === -1) {
        return;
    }

    const unsafe = [...authorityNames(template, separator + 3)].find((name) =>
        MOVES_AUTHORITY.test(resolveText(`{{${name}}}`, scope).text),
    );

    if (unsafe !== undefined) {
        throw new UnsafeAuthorityError(unsafe);
    }
}

/** The names of the variables written between the `://` and the first `/`, `?` or `#`. */
function authorityNames(template: string, start: number): Set<string> {
    const marker = template.slice(start).search(AUTHORITY_END);
    const end = marker === -1 ? template.length : start + marker;
    const names = new Set<string>();

    for (const segment of scanTemplate(template)) {
        if (segment.kind === 'variable' && segment.index >= start && segment.index < end) {
            names.add(segment.name);
        }
    }

    return names;
}
