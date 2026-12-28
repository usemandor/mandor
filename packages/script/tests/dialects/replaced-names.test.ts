import { describe, expect, it } from 'vitest';

import { translateScript } from '../../src/dialects/translate-script.js';

function translated(source: string): string {
    return translateScript(source).text;
}

describe('the built-in names a script resolves through replaceIn', () => {
    it.each([
        ['"{{$guid}}"', '"{{$uuid}}"'],
        ["'{{$randomUUID}}-{{$guid}}'", "'{{$uuid}}-{{$uuid}}'"],
        ['`{{$guid}}/${id}`', '`{{$uuid}}/${id}`'],
        ['"{{$timestamp}} {{$randomInt}} {{$uuid}}"', '"{{$timestamp}} {{$randomInt}} {{$uuid}}"'],
        ['"id-" + "{{$guid}}", "{{$guid}}"', '"id-" + "{{$uuid}}", "{{$guid}}"'],
    ])('writes the built-in names of %s as mandor has them', (from, to) => {
        expect(translated(`pm.variables.replaceIn(${from});`)).toBe(
            `mandor.variables.replaceIn(${to});`,
        );
    });

    it('rewrites a name inside replaceIn beside the variables it reads there', () => {
        expect(translated('pm.variables.replaceIn("{{$guid}}" + pm.environment.get("a"));')).toBe(
            'mandor.variables.replaceIn("{{$uuid}}" + mandor.variables.get("a"));',
        );
    });

    it('leaves a replaceIn of a built-in name mandor has not, and marks it', () => {
        const source = 'pm.variables.replaceIn("{{$randomBitcoin}}");';

        expect(translateScript(source)).toMatchObject({
            text: source,
            untranslated: [{ dialect: 'postman', translatable: false }],
        });
    });

    it('renames a replaceIn that is read and not called', () => {
        expect(translated('const fill = pm.variables.replaceIn;')).toBe(
            'const fill = mandor.variables.replaceIn;',
        );
    });

    it('leaves a replaceIn called with nothing as a plain rename', () => {
        expect(translated('pm.variables.replaceIn();')).toBe('mandor.variables.replaceIn();');
    });

    it.each(['bru.interpolate', 'insomnia.variables.replaceIn'])(
        'are written as mandor has them under %s too',
        (name) => {
            expect(translated(`${name}("{{$guid}}");`)).toBe(
                'mandor.variables.replaceIn("{{$uuid}}");',
            );
        },
    );
});
