import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

/** The declarations of the last rule written for exactly this selector. */
function ruleFor(css: string, selector: string): string {
    const at = css.lastIndexOf(`${selector} {`);

    return at === -1 ? '' : (/{([^}]*)}/.exec(css.slice(at))?.[1] ?? '');
}

const ROWS = "[data-part='app-settings'] [data-part='settings-rows']";
const TITLE = "[data-part='app-settings'] [data-part='settings-title']";
const TRAY = "[data-part='app-settings'] [data-part='setting-dependents']";
const NEXT_ROW = "[data-part='app-settings'] [data-part='setting-row'] + [data-part='setting-row']";

/**
 * The settings of the app read as a list on the ground of the dialog, the way the preferences of
 * an API client are cut: a line under the title of each group and a line between its rows, and
 * no box around a group.
 */
describe('the groups of the settings of the app', () => {
    it('lays the rows of a group on the dialog, with no box around them', async () => {
        const rows = ruleFor(await cssOf('runtime.css'), ROWS);

        expect(rows).not.toMatch(/background|border|radius/);
    });

    it('draws a line under the title of a group and between its rows', async () => {
        const runtime = await cssOf('runtime.css');
        const line = '1px solid var(--border-subtle)';

        expect(ruleFor(runtime, TITLE)).toContain(`border-block-end: ${line}`);
        expect(ruleFor(runtime, NEXT_ROW)).toContain(`border-block-start: ${line}`);
    });

    /** Air of the group on top of the air of the row left the line nearer to one of the two. */
    it('leaves the air between two rows to the rows, on the tray of the dependent ones too', async () => {
        const runtime = await cssOf('runtime.css');

        expect(runtime).toContain(`${ROWS},\n${TRAY} {\n    gap: 0;\n}`);
        expect(ruleFor(runtime, TRAY)).toContain('padding-block: 0');
    });

    /** At the largest zoom the two columns lay the control over the name of its own row. */
    it('puts each control under its name once the column is narrow', async () => {
        const runtime = await cssOf('runtime.css');

        expect(runtime).toContain('container: app-settings / inline-size;');
        expect(runtime).toContain('@container app-settings (max-width: 24rem)');
    });

    /** On its own the box is as wide as what it says: empty, there was nothing to click. */
    it('gives a line of text the whole column of the control', async () => {
        const line = "[data-part='setting-control'] > [data-part='input']";

        expect(ruleFor(await cssOf('runtime.css'), line)).toContain('width: 100%');
    });
});
