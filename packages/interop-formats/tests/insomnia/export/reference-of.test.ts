import { describe, expect, it } from 'vitest';

import { withInsomniaVariables } from '../../../src/insomnia/export/reference-of.js';

describe('withInsomniaVariables', () => {
    it('writes the references the way Insomnia does', () => {
        expect(withInsomniaVariables('{{baseUrl}}/pets/{{ id-2 }}/{{region}}')).toBe(
            '{{ _.baseUrl }}/pets/{{ id-2 }}/{{ _.region }}',
        );
    });

    it('leaves a dynamic variable alone: it is not a name of an environment', () => {
        expect(withInsomniaVariables('{{$nope}} {{ _.already }}')).toBe(
            '{{$nope}} {{ _.already }}',
        );
    });

    it('leaves escaped braces as written, and rewrites after an even run of backslashes', () => {
        expect(withInsomniaVariables('\\{{a}} \\{{$uuid}} C:\\\\{{b}}')).toBe(
            '\\{{a}} \\{{$uuid}} C:\\\\{{ _.b }}',
        );
    });

    it('rewrites inside lists and objects, and leaves other values alone', () => {
        const value = { url: '{{a}}', rows: ['{{b}}', 3, true, null], deep: { x: '{{c}}' } };

        expect(withInsomniaVariables(value)).toEqual({
            url: '{{ _.a }}',
            rows: ['{{ _.b }}', 3, true, null],
            deep: { x: '{{ _.c }}' },
        });
    });
});

describe('the variables Insomnia has a tag or a nest for', () => {
    it.each([
        ['{{$uuid}}', "{% uuid 'v4' %}"],
        ['{{$guid}}', "{% uuid 'v4' %}"],
        ['{{$randomUUID}}', "{% uuid 'v4' %}"],
        ['{{$timestamp}}', "{% now 'unix', '' %}"],
        ['{{$isoTimestamp}}', "{% now 'iso-8601', '' %}"],
        ['{{$randomInt}}', "{% faker 'randomInt' %}"],
        ['{{$randomEmail}}', "{% faker 'randomEmail' %}"],
        ['{{$randomColor}}', '{{$randomColor}}'],
        ['{{api.host}}', '{{ _.api.host }}'],
    ])('writes %s as %s', (from, to) => {
        expect(withInsomniaVariables(from)).toBe(to);
    });
});
