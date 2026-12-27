import { describe, expect, it } from 'vitest';

import { splitUrl } from '../../src/workspace/split-url.js';
import { variableNamesIn } from '../../src/workspace/templated-url.js';

describe('where a request url splits into its server and its path', () => {
    it.each([
        ['{{baseUrl}}/pets/{petId}', '{{baseUrl}}', '/pets/{petId}'],
        ['{{baseUrl}}', '{{baseUrl}}', '/'],
        ['{{baseUrl}}pets', '{{baseUrl}}', '/pets'],
        ['{{host}}:{{port}}/x?a=1', '{{host}}:{{port}}', '/x'],
        ['{{host}}.example.com/x', '{{host}}.example.com', '/x'],
        ['{{scheme}}://{{host}}/v1/orders', '{{scheme}}://{{host}}', '/v1/orders'],
        ['{{scheme}}://{{host}}', '{{scheme}}://{{host}}', '/'],
        ['https://a.b/c#f', 'https://a.b', '/c'],
        ['https://a.b', 'https://a.b', '/'],
        ['https://a.b?q={{x}}', 'https://a.b', '/'],
        ['api.example.com/orders', 'api.example.com', '/orders'],
        ['api.example.com', 'api.example.com', '/'],
        ['localhost:3000', 'localhost:3000', '/'],
        ['localhost', 'localhost', '/'],
        ['users/1', 'users', '/1'],
        ['pets', '', '/pets'],
        ['', '', '/'],
        ['/raiz', '', '/raiz'],
    ])('cuts %s into %s and %s', (url, head, path) => {
        expect(splitUrl(url)).toMatchObject({ head, path });
    });

    /** A `{{name}}` of the path is a variable of the path, which a document writes with one brace. */
    it('writes the variables of the path with one brace and names them in order, once each', () => {
        expect(splitUrl('{{baseUrl}}/users/{{userId}}/{{kind}}/{{userId}}?page={{page}}')).toEqual({
            head: '{{baseUrl}}',
            path: '/users/{userId}/{kind}/{userId}',
            pathVariables: ['userId', 'kind'],
        });
    });
});

describe('the braces a url escapes', () => {
    it('are text of the path and name no variable of it', () => {
        expect(splitUrl('{{baseUrl}}/a/\\{{literal}}/{{id}}')).toEqual({
            head: '{{baseUrl}}',
            path: '/a/{{literal}}/{id}',
            pathVariables: ['id'],
        });
    });

    it('are no variable glued to a word', () => {
        expect(splitUrl('\\{{x}}word/y').head).toBe('\\{{x}}word');
    });
});

/** The url is read with the reader of the house, so a name a send takes is the one a document takes. */
describe('the placeholders of a url', () => {
    it.each(['{{ a }}', '{{a b}}', '{{}}', '{{a{b}}', '{{$uuid}}', '{{á.b-c}}', '\\{{a}}', '{{a'])(
        'are those a send reads in %s',
        (written) => {
            expect(splitUrl(`https://a.test/${written}`).pathVariables).toEqual(
                variableNamesIn(written),
            );
        },
    );
});
