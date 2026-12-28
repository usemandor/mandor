import { describe, expect, it } from 'vitest';

import { translateScript } from '../../src/dialects/translate-script.js';

function translated(source: string): string {
    return translateScript(source).text;
}

/** The stretches of the script the bulb leaves marked, as written. */
function marked(source: string): string[] {
    return translateScript(source).untranslated.map(({ from, to }) => source.slice(from, to));
}

/** The values of `legacy-globals`: what the older API of Postman left loose in a script. */
describe('a value the older API of Postman left loose', () => {
    it.each([
        ['JSON.parse(responseBody).id;', 'JSON.parse(mandor.response.text()).id;'],
        ['responseBody.indexOf("a");', 'mandor.response.text().indexOf("a");'],
        ['responseCode.code === 200;', 'mandor.response.status === 200;'],
        ['responseTime < 500;', 'mandor.response.time < 500;'],
        ['postman.getResponseHeader("a");', 'mandor.response.headers.get("a");'],
        [
            'environment.a; environment["b c"]; globals[name]; globals?.d;',
            "mandor.variables.get('a'); mandor.variables.get(\"b c\"); mandor.variables.get(name); mandor.variables.get('d');",
        ],
        [
            'environment.hasOwnProperty("a"); globals.hasOwnProperty(name);',
            'mandor.variables.has("a"); mandor.variables.has(name);',
        ],
        [
            'environment[environment.a + responseTime];',
            "mandor.variables.get(mandor.variables.get('a') + mandor.response.time);",
        ],
        [
            'request.url.indexOf("a"); request.method === "GET";',
            'mandor.request.url.indexOf("a"); mandor.request.method === "GET";',
        ],
        [
            'request.headers["a-b"]; request.headers.Accept; request.headers[name];',
            'mandor.request.headers.get("a-b"); mandor.request.headers.get(\'Accept\'); mandor.request.headers.get(name);',
        ],
        ['request.headers.hasOwnProperty("a");', 'mandor.request.headers.has("a");'],
    ])('is read as mandor words it: %s', (from, to) => {
        expect(translated(from)).toBe(to);
        expect(marked(from)).toEqual([]);
    });

    it.each([
        ['responseBody.has("a");', 'responseBody.has'],
        ['responseCode.name;', 'responseCode.name'],
        ['check(responseCode);', 'responseCode'],
        ['responseHeaders["a"];', 'responseHeaders'],
        ['data.user;', 'data.user'],
        ['send(data);', 'data'],
        ['environment.a = 1;', 'environment.a'],
        ['environment["a"] = 1;', 'environment'],
        ['delete environment.a;', 'environment.a'],
        ['globals.a++;', 'globals.a'],
        ['environment.toString();', 'environment.toString'],
        ['const text = environment.toString;', 'environment.toString'],
        ['environment.hasOwnProperty();', 'environment.hasOwnProperty'],
        ['environment[a, b];', 'environment'],
        ['environment[/* which */ key];', 'environment'],
        ['Object.keys(globals);', 'globals'],
        ['const all = { environment };', 'environment'],
        ['postman.clearEnvironmentVariable("a");', 'postman.clearEnvironmentVariable'],
        ['environment.a();', 'environment.a'],
        ['request.url = "a";', 'request.url'],
        ['request.method += "a";', 'request.method'],
        ['request.url.has("a");', 'request.url.has'],
        ['request.method.has("a");', 'request.method.has'],
        ['request.data;', 'request.data'],
        ['request["url"];', 'request'],
        ['send(request);', 'request'],
        ['send(request.headers);', 'request.headers'],
        ['request.headers["a"] = "b";', 'request.headers'],
        ['delete request.headers.a;', 'request.headers.a'],
        ['request.headers.add({ key: "a" });', 'request.headers.add'],
        ['responseCookies[0].value;', 'responseCookies'],
        ['iteration === 0;', 'iteration'],
    ])('stays marked where mandor has no match: %s', (source, use) => {
        expect(translated(source)).toBe(source);
        expect(marked(source)).toEqual([use]);
    });

    it.each([
        'const data = read(); data.a;',
        'var environment = {}; environment.a = 1;',
        'globals = {}; globals.a;',
        'let responseBody; responseBody.has("a");',
        'function f(responseCode) { return responseCode.code; }',
        'config.data = 1; config.environment.a; log.responseTime = 2;',
        'const request = require("request"); request.url; request(options);',
        'for (let iteration = 0; iteration < 3; iteration++) { use(iteration); }',
        'responseCookies = []; responseCookies.push(1);',
    ])('leaves the script its own names: %s', (source) => {
        expect(translateScript(source)).toMatchObject({ text: source, untranslated: [] });
    });
});
