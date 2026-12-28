import { describe, expect, it } from 'vitest';

import { translateScript } from '../../src/dialects/translate-script.js';

function translated(source: string): string {
    return translateScript(source).text;
}

/** The stretches of the script the bulb leaves marked, as written. */
function marked(source: string): string[] {
    return translateScript(source).untranslated.map(({ from, to }) => source.slice(from, to));
}

/**
 * The names are followed by `held-values` and `held-flow`, their reads written by `held-members`
 * (over `chain-words`), and `held-groups` decides what goes together.
 */
describe('a response a script keeps under a name of its own', () => {
    it.each([
        [
            'const res = await pm.sendRequest(u);\nif (res.code === 401) { pm.environment.set("a", res.responseTime); }',
            'const res = await mandor.sendRequest(u);\nif (res.status === 401) { mandor.variables.set("a", res.time); }',
        ],
        [
            'const res = pm.sendRequest(u); res?.code;',
            'const res = await mandor.sendRequest(u); res?.status;',
        ],
        ['(await pm.sendRequest(u)).code;', '(await mandor.sendRequest(u)).status;'],
        [
            'await pm.sendRequest(u).then((r) => r.code);',
            'await mandor.sendRequest(u).then((r) => r.status);',
        ],
        [
            'pm.sendRequest(u).then(async function (r) { return r.json().id + r.code; });',
            'mandor.sendRequest(u).then(async function (r) { return r.json().id + r.status; });',
        ],
        [
            'let res = null;\ntry { res = await pm.sendRequest(u); } catch (e) {}\nres.code;',
            'let res = null;\ntry { res = await mandor.sendRequest(u); } catch (e) {}\nres.status;',
        ],
        [
            'res = await pm.sendRequest(u); res.code;',
            'res = await mandor.sendRequest(u); res.status;',
        ],
        [
            'const a = await pm.sendRequest(u); const b = a; const c = await b; c.code;',
            'const a = await mandor.sendRequest(u); const b = a; const c = await b; c.status;',
        ],
        [
            'let res = await pm.sendRequest(a); res = await pm.sendRequest(b); res.code;',
            'let res = await mandor.sendRequest(a); res = await mandor.sendRequest(b); res.status;',
        ],
        [
            'const res = pm.response; res.code; res.json(); res.text(); res.headers.get("a"); res.to.have.status(200);',
            'const res = mandor.response; res.status; res.json(); res.text(); res.headers.get("a"); res.to.have.status(200);',
        ],
        [
            'var res = pm.response; if (ok) { res.responseTime; }',
            'var res = mandor.response; if (ok) { res.time; }',
        ],
        [
            'const r = await insomnia.sendRequest(u); r.code;',
            'const r = await mandor.sendRequest(u); r.status;',
        ],
    ])('is read as mandor words it: %s', (from, to) => {
        expect(translated(from)).toBe(to);
        expect(marked(from)).toEqual([]);
    });

    it('is told apart from a name of another scope that is spelled the same', () => {
        const source = [
            'const res = await pm.sendRequest(u);',
            'list.map((res) => res.code);',
            'function f(res) { return res.code; }',
            'for (const res of list) { res.code; }',
            'try {} catch (res) { res.code; }',
            '{ const res = other; res.code; }',
            'res.code;',
        ].join('\n');

        expect(translated(source)).toBe(
            source.replace('await pm.', 'await mandor.').replace(/res\.code;$/u, 'res.status;'),
        );
    });

    it('follows two names that take each other, and no other name it goes into', () => {
        const source = [
            'let res = await pm.sendRequest(u); let other = res; res = other;',
            'seen[res] = 1; seen.last = 2; other.code;',
        ].join('\n');

        expect(translated(source)).toContain('seen[res] = 1; seen.last = 2; other.status;');
    });

    it.each([
        ['pm.sendRequest(u).then(handle);', 'mandor.sendRequest(u).then(handle);'],
        ['pm.sendRequest(u).then(() => 1);', 'mandor.sendRequest(u).then(() => 1);'],
    ])('keeps nothing of the answer %s takes no name for', (from, to) => {
        expect(translated(from)).toContain(to.slice(0, 20));
        expect(marked(from)).toEqual([]);
    });

    it.each([
        ['res = undefined;', []],
        ['res = null;', []],
        ['res = 1;', ['pm.sendRequest', 'res']],
        ['res = none;', ['pm.sendRequest', 'res']],
    ])('takes a name given %s as one that keeps the answer or nothing', (line, expected) => {
        expect(marked(`let res = await pm.sendRequest(u); res.code; ${line}`)).toEqual(expected);
    });

    it('tells apart two values kept under names of their own', () => {
        const source = 'const res = pm.response; const env = pm.environment; res.code; env.gone();';

        expect(translated(source)).toContain('mandor.response; const env = pm.environment;');
        expect(marked(source)).toContain('env.gone');
    });

    it('marks a replaceIn of a kept environment that is not called where it is read', () => {
        const source = 'const env = pm.environment; const fill = env.replaceIn;';

        expect(marked(source)).toContain('env.replaceIn');
    });

    it.each(["pm['response'];", 'const own = pm; own.response;'])(
        'keeps nothing of %s, where the API is not read by its member',
        (source) => {
            expect(translated(source)).toBe(source);
            expect(marked(source)).toEqual(['pm']);
        },
    );

    it('keeps no answer of a send that hands it to a callback', () => {
        const source = 'const sent = pm.sendRequest(u, done); sent.code;';

        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual(['pm.sendRequest']);
    });

    it('leaves alone what is done with it whole', () => {
        const source = 'const res = await pm.sendRequest(u); console.log(res, !res, { res }); res;';

        expect(translated(source)).toBe(source.replace('pm.', 'mandor.'));
        expect(marked(source)).toEqual([]);
    });

    it.each([
        ['res.status;', 'res.status'],
        ['res.reason();', 'res.reason'],
        ['res.responseSize;', 'res.responseSize'],
        ['res["code"];', 'res["code"]'],
        ['res.headers;', 'res.headers'],
        ['res.headers.all();', 'res.headers'],
        ['res.to.have.cookie("a");', 'res.to'],
        ['const { code } = res;', '{ code }'],
        ['res = res.json();', 'res'],
    ])('stays whole, and marked, when %s has no match', (line, offending) => {
        const source = `let res = await pm.sendRequest(u); res.code; ${line}`;

        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual(['pm.sendRequest', offending]);
    });

    it('stays as it is when the send cannot be awaited where it is', () => {
        const source = 'function f() { const res = pm.sendRequest(u); return res.code; }';

        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual(['pm.sendRequest']);
    });

    it('stays as it is when the answer is taken apart at once', () => {
        const source = 'const { code } = await pm.sendRequest(u);';

        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual(['pm.sendRequest', '{ code }']);
    });

    it.each(['check(pm.response);', 'const { code } = pm.response;'])(
        'leaves %s marked, as no name of its own holds it',
        (source) => {
            expect(translated(source)).toBe(source);
            expect(marked(source)).toEqual(['pm.response']);
        },
    );

    it.each([0, 1])('is converted whole when line %d alone is asked for', (line) => {
        const lines = ['const res = await pm.sendRequest(u);', 'res.code;'];
        const source = lines.join('\n');
        const written = lines[line] ?? '';
        const from = source.indexOf(written);

        expect(translateScript(source, { from, to: from + written.length }).text).toBe(
            'const res = await mandor.sendRequest(u);\nres.status;',
        );
    });
});

describe('the variables a script keeps under a name of its own', () => {
    it.each([
        [
            'const env = pm.environment; env.set("a", 1); env.get("a"); env.has("a");',
            'const env = mandor.variables; env.set("a", 1); env.get("a"); env.has("a");',
        ],
        [
            'const v = pm.variables; v.replaceIn("{{$guid}}");',
            'const v = mandor.variables; v.replaceIn("{{$uuid}}");',
        ],
        ['let g; g = pm.globals; g.get("a");', 'let g; g = mandor.variables; g.get("a");'],
        [
            'const base = insomnia.baseEnvironment; base.get("a");',
            'const base = mandor.variables; base.get("a");',
        ],
    ])('are read as mandor words them: %s', (from, to) => {
        expect(translated(from)).toBe(to);
        expect(marked(from)).toEqual([]);
    });

    it.each([
        ['env.unset("a");', 'env.unset'],
        ['env.toObject();', 'env.toObject'],
        ['env.name;', 'env.name'],
        ['env.replaceIn("{{$randomBitcoin}}");', 'env.replaceIn'],
    ])('stay whole, and marked, when %s has no match', (line, offending) => {
        const source = `const env = pm.environment; env.get("a"); ${line}`;

        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual(['pm.environment', offending]);
    });
});
