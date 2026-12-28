import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import { outputOf } from './guest/support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** What `foreign-hint` adds to the error of a script written for another app. */
describe('a script of another app that was not converted', () => {
    it.each([
        ['pm.environment.set("a", "1");', 'pm', 'Postman'],
        ['postman.setEnvironmentVariable("a", "1");', 'postman', 'Postman'],
        ['insomnia.environment.set("a", "1");', 'insomnia', 'Insomnia'],
        ['bru.setVar("a", "1");', 'bru', 'Bruno'],
        ['test("ok", function () {});', 'test', 'Bruno'],
        ['tests["a"] = true;', 'tests', 'Postman'],
        ['JSON.parse(responseBody);', 'responseBody', 'Postman'],
        ['environment.token;', 'environment', 'Postman'],
        ['data.user;', 'data', 'Postman'],
        ['request.url;', 'request', 'Postman'],
        ['responseCookies;', 'responseCookies', 'Postman'],
        ['iteration;', 'iteration', 'Postman'],
    ])('fails saying whose it is and how to convert it: %s', async (source, name, app) => {
        const output = await outputOf(wasm, source);

        expect(output.error?.message).toBe(
            `'${name}' is not defined. It is the API of ${app}: convert the script with the bulb of the script editor in the Mandor app, or by hand (SCRIPTS.md)`,
        );
    });

    it('says it beside a case that fails for it too', async () => {
        const output = await outputOf(
            wasm,
            'mandor.test("status", () => { pm.response.to.have.status(200); });',
        );

        expect(output.tests).toMatchObject([{ name: 'status', passed: false }]);
        expect(output.tests[0]?.message).toMatch(/'pm' is not defined.*Postman.*SCRIPTS\.md/u);
    });

    it('leaves as it is what the other cases of that run say', async () => {
        const output = await outputOf(
            wasm,
            `mandor.test('theirs', () => { pm.response; });
            mandor.test('own', () => { mandor.expect(1).to.equal(2); });
            mandor.test('passes', () => {});`,
        );
        const [theirs, own, passes] = output.tests;

        expect(theirs?.message).toContain('SCRIPTS.md');
        expect(own?.message).toBe('AssertionError: expected 1 to equal 2');
        expect(passes).toEqual({ name: 'passes', passed: true });
    });

    it.each([
        'missing();',
        'const pm = 1; pm2;',
        'mandor.variables.get("a"); responseXml;',
        'const data = 1; other(data);',
        'throw new ReferenceError("\'pm\' is not defined");',
        'throw new Error("\'pm\' is not defined");',
    ])('leaves the error of any other script as it is: %s', async (source) => {
        const output = await outputOf(wasm, source);

        expect(output.error?.message).not.toContain('SCRIPTS.md');
    });
});
