import { degradation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { withTemplates } from '../../../src/insomnia/import/template-of.js';

describe('withTemplates', () => {
    it('writes the references the way Mandor does, in either form of Insomnia', () => {
        expect(withTemplates('{{ _.base }}/pets/{{ id }}?q={{_.q}}')).toEqual({
            value: '{{base}}/pets/{{id}}?q={{q}}',
            notes: [],
        });
    });

    it('rewrites inside lists and objects, and leaves other values alone', () => {
        const value = {
            url: '{{ _.a }}',
            rows: ['{{ _.b }}', 3, true, null],
            deep: { x: '{{ c }}' },
        };

        expect(withTemplates(value).value).toEqual({
            url: '{{a}}',
            rows: ['{{b}}', 3, true, null],
            deep: { x: '{{c}}' },
        });
    });

    it('leaves a tag or an expression as text and says so once', () => {
        const written = [
            "{% base64 'encode', 'normal', 'x' %}",
            "{% base64 'encode', 'normal', 'x' %}",
            "{% now 'millis', '' %}",
            "{% now 'custom', 'yyyy' %}",
            "{{ _['a'] }}",
            'x {{ now | date }}',
        ];
        const result = withTemplates(written);

        expect(result.value).toEqual(written);
        expect(result.notes).toEqual(
            [written[0], written[2], written[3], written[4], '{{ now | date }}'].map((template) =>
                degradation('templateUnsupported', { template: template ?? '' }),
            ),
        );
    });

    it('writes a nested name with its dots', () => {
        expect(withTemplates('{{ _.api.host }}/{{ api.v-2 }}')).toEqual({
            value: '{{api.host}}/{{api.v-2}}',
            notes: [],
        });
    });

    it.each([
        ["{% uuid 'v4' %}", '{{$uuid}}'],
        ["{% uuid 'v1' %}", '{{$uuid}}'],
        ['{% uuid %}', '{{$uuid}}'],
        ["{% now 'iso-8601', '' %}", '{{$isoTimestamp}}'],
        ['{% now %}', '{{$isoTimestamp}}'],
        ["{% now 'unix', '' %}", '{{$timestamp}}'],
        ["{% now 'seconds' %}", '{{$timestamp}}'],
        ["{% faker 'guid' %}", '{{$uuid}}'],
        ["{% faker 'randomEmail' %}", '{{$randomEmail}}'],
    ])('writes the tag %s as the variable %s', (tag, variable) => {
        expect(withTemplates(`a ${tag} b`)).toEqual({ value: `a ${variable} b`, notes: [] });
    });

    it('leaves a faker tag Mandor has no variable for, and says so', () => {
        const written = withTemplates("{% faker 'randomColor' %}");

        expect(written.value).toBe("{% faker 'randomColor' %}");
        expect(written.notes).toHaveLength(1);
    });

    it('does not count a reference as a template', () => {
        expect(withTemplates('{{plain}} and {{ _.other }}').notes).toEqual([]);
    });
});
