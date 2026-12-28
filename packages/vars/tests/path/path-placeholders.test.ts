import { describe, expect, it } from 'vitest';

import {
    colonPathOfBraces,
    mapPathPlaceholders,
    pathPlaceholdersOf,
    pathPlaceholderSpotsOf,
} from '../../src/path/path-placeholders.js';

describe('a `:name` in the path of a url', () => {
    it.each([
        ['http://api.test/users/:id/:kind/x', ['id', 'kind']],
        ['/users/:id', ['id']],
        ['{{base}}/users/:id', ['id']],
        ['{{base}}users/:id/', ['id']],
        ['localhost:8080/:id', ['id']],
        ['/a/:owner-id/:v1/:_x', ['owner-id', 'v1', '_x']],
        ['/a/:año', ['año']],
    ])('is a param when it is a whole segment: %s', (url, names) => {
        expect(pathPlaceholdersOf(url)).toEqual(names);
    });

    it.each([
        'http://user:pw@api.test:8080/v1/foo:batchGet',
        '/:1x/a:b/:',
        '/a?q=/:q#/:f',
        ':8080/x',
        '{{base}}:id',
        '/v1/things:batch',
        '/a::b/x:y,:z',
        '/:id{{suffix}}',
        '[::1]:8080/x',
        '/pets/{petId}/{{raw}}/{}',
    ])('is nothing anywhere else, and braces are text: %s', (url) => {
        expect(pathPlaceholdersOf(url)).toEqual([]);
    });

    /** Each segment that opens with a param holds as many as it writes. */
    it.each([
        ['/m/:a,:b', ['a', 'b']],
        ['/x/:a.json', ['a']],
        ['/x/:name.:ext', ['name', 'ext']],
        ['/x/:from-:to', ['from', 'to']],
        ['/x/:lat;:lng', ['lat', 'lng']],
        ['/v1/things/:id:cancel', ['id']],
        ['/a/:owner::kind', ['owner']],
    ])('shares a segment with others: %s', (url, names) => {
        expect(pathPlaceholdersOf(url)).toEqual(names);
    });

    it('names each one once, in the order the path says them', () => {
        expect(pathPlaceholdersOf('/:owner/pets/:petId/:owner')).toEqual(['owner', 'petId']);
    });

    it('puts what the replacer answers, and the placeholder back when it has nothing', () => {
        const url = 'http://api.test:80/pets/:petId/:kind?q=/:x';

        expect(
            mapPathPlaceholders(url, (name, placeholder) => (name === 'petId' ? '7' : placeholder)),
        ).toBe('http://api.test:80/pets/7/:kind?q=/:x');
    });

    it('gives the stretch of each one, as many times as it is said', () => {
        const url = 'http://api.test:8080/:id/{kind}.json/:id?q=/:x';

        expect(
            pathPlaceholderSpotsOf(url).map(({ name, from, to }) => [name, url.slice(from, to)]),
        ).toEqual([
            ['id', ':id'],
            ['id', ':id'],
        ]);
        expect(pathPlaceholderSpotsOf('/a/:x,:y').map(({ from, to }) => [from, to])).toEqual([
            [3, 5],
            [6, 8],
        ]);
    });
});

describe('a url that writes its path as OpenAPI does', () => {
    it.each([
        ['/users/{id}', '/users/:id'],
        ['/users/{id}/pets/{petId}/', '/users/:id/pets/:petId/'],
        ['/files/{name}.{ext}', '/files/:name.:ext'],
        ['/m/{a},{b}', '/m/:a,:b'],
        ['/things/{id}:cancel', '/things/:id:cancel'],
        ['/x/{from}-{to}/{a}.json', '/x/:from-:to/:a.json'],
        ['/x/{a}{b}', '/x/{{a}}{{b}}'],
        ['/x/{user.name}', '/x/{{user.name}}'],
        ['/x/file-{id}', '/x/file-{{id}}'],
        ['/v{version}/pets', '/v{{version}}/pets'],
        ['/a/{user id}', '/a/{{user id}}'],
        ['{{baseUrl}}/users/{id}?q={x}#{y}', '{{baseUrl}}/users/:id?q={x}#{y}'],
        ['http://{host}/pets/{petId}', 'http://{host}/pets/:petId'],
        ['{host}/pets', '{{host}}/pets'],
        ['/a/{{raw}}/{}/:id', '/a/{{raw}}/{}/:id'],
    ])('turns into the notation of Mandor: %s', (url, written) => {
        expect(colonPathOfBraces(url)).toBe(written);
    });
});
