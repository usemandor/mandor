import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { toolsByName } from '../../site/docs-tools.mjs';

import { SITE_DIR } from './support/built-site.mjs';

/** The names a text quotes as the product writes them, the same in every language. */
function quotedIn(text) {
    return (text.match(/`[^`]+`|\b[a-z]+(?:_[a-z]+)+\b/gu) ?? []).toSorted();
}

describe('what the documentation says of each tool in Spanish', () => {
    it('quotes the same names the server does, so a text left behind is noticed', async () => {
        const { about } = JSON.parse(readFileSync(join(SITE_DIR, 'docs/tools.json'), 'utf8'));
        const tools = await toolsByName();

        expect(tools.size).toBeGreaterThan(0);

        for (const [name, { description }] of tools) {
            expect(quotedIn(about[name]), name).toEqual(quotedIn(description));
        }
    });
});
