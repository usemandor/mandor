import { describe, expect, it } from 'vitest';

import { e2eTagProblems } from '../guards/e2e-tags.mjs';
import { testFiles } from '../guards/test-files.mjs';

const PATH = 'apps/sync/tests/e2e/sample.spec.ts';

function spec(title, ...body) {
    return [`test('${title}', async () => {`, ...body.map((line) => `    ${line}`), '});'].join(
        '\n',
    );
}

function problemsOf(text, runner = 'e2e') {
    return e2eTagProblems([{ path: PATH, runner, text }]);
}

describe('the tags of the cases that open the app', () => {
    it('are written on every case of the repository that needs one', () => {
        expect(e2eTagProblems(testFiles(process.cwd()))).toEqual([]);
    });

    it.each([
        ['the clipboard', 'await app.evaluate(({ clipboard }) => clipboard.readText());'],
        ['the store of secrets', "await row.getByRole('button', { name: 'Secret variable' });"],
        ['the menu of the app', 'await app.evaluate(({ Menu }) => Menu.getApplicationMenu());'],
        ['a key that changes with the system', "await page.keyboard.press('ControlOrMeta+s');"],
        ['a key that changes with the system', "await page.keyboard.down('Control');"],
        ['a key that changes with the system', "await page.keyboard.press('F2');"],
        ['files that change under the app', "await writeFile(file, text.replace('a', 'b'));"],
        ['files that change under the app', 'await bringToFront(app);'],
        ['a second start of the app', 'await reopen(root);'],
        ['a second start of the app', 'await app.close(); app = await launchSync(root);'],
        ['a dialog of the system', 'await pickFile(app, file);'],
        ['the size of the window', 'window.setSize(1024, 640);'],
    ])('are asked of a case that leans on %s', (what, line) => {
        expect(problemsOf(spec('does it', line))).toEqual([
            expect.stringMatching(`^${PATH}:1: leans on ${what} and is not tagged @sistema`),
        ]);
        expect(problemsOf(spec('does it @sistema', line))).toEqual([]);
    });

    it('are not asked of select-all, which is how a test empties a field', () => {
        const text = spec('types it', "await page.keyboard.press('ControlOrMeta+a');");

        expect(problemsOf(text)).toEqual([]);
    });

    it('are asked of what a case reaches through the functions of its file', () => {
        const text = [
            spec('keeps it', 'await keep();'),
            'async function keep() {',
            '    await save();',
            '}',
            'async function save() {',
            "    await page.keyboard.press('ControlOrMeta+s');",
            '}',
        ].join('\n');

        expect(problemsOf(text)).toEqual([expect.stringMatching(`^${PATH}:1: leans on a key`)]);
    });

    it('give way to a reason written above the case', () => {
        const text = [
            '// system-policy: the key only empties the editor.',
            spec('types it', "await page.keyboard.press('ControlOrMeta+s');"),
        ].join('\n');

        expect(problemsOf(text)).toEqual([]);
        expect(problemsOf(text.replace(': the key only empties the editor.', ':'))).toHaveLength(1);
    });

    it('ask @medida of a case that measures, whatever else it is tagged', () => {
        const line = 'await app.evaluate(({ app: each }) => each.getAppMetrics());';

        expect(problemsOf(spec('weighs it @sistema', line))).toEqual([
            expect.stringMatching(`^${PATH}:1: measures memory, CPU or start time`),
        ]);
        expect(problemsOf(spec('weighs it @medida', line))).toEqual([]);
        expect(problemsOf(spec('weighs it @sistema @medida', line))).toEqual([]);
    });

    it('take a measured case for one of Linux alone, whatever it leans on', () => {
        const text = spec('weighs it @medida', "await page.keyboard.press('ControlOrMeta+w');");

        expect(problemsOf(text)).toEqual([]);
    });

    it('are only the two a run selects, so a misspelled one is caught', () => {
        expect(problemsOf(spec('does it @sitema', 'await act();'))).toEqual([
            expect.stringMatching(`^${PATH}:1: is tagged @sitema, which no run selects`),
        ]);
    });

    it('are read in a title written as a template, and only in the files that open the app', () => {
        const text = [
            'for (const format of FORMATS) {',
            '    test(`a ${format} leaves @sistema`, async () => {',
            '        await pickFile(app, format);',
            '    });',
            '}',
        ].join('\n');

        expect(problemsOf(text)).toEqual([]);
        expect(problemsOf(spec('does it', 'await pickFile(app, file);'), 'node')).toEqual([]);
    });
});
