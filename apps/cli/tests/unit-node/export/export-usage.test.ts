import { describe, expect, it } from 'vitest';

import { EXPORT_USAGE } from '../../../src/export/export-usage.js';

describe('the help of mandor export', () => {
    it('names the format it needs, and the formats each app writes', () => {
        const text = EXPORT_USAGE.replace(/\s+/gu, ' ');

        expect(text).toContain('--format <format> The format to write (required).');
        expect(text).toContain('Request writes openapi, postman, insomnia, bruno and mandor;');
        expect(text).toContain('Realtime writes asyncapi, insomnia, bruno and mandor');
    });

    it('says the value of a secret is never in the document, and lists its exit codes', () => {
        expect(EXPORT_USAGE).toContain('secret is never in the document');
        expect(EXPORT_USAGE).toMatch(/\n {2}0 {4}the document was written/u);
        expect(EXPORT_USAGE).toMatch(/\n {2}130 /u);
    });

    /** A shell takes the next line only after a backslash, and a template eats one that is alone. */
    it('writes an example of two lines as a shell takes it', () => {
        const [, examples = ''] = EXPORT_USAGE.split('Examples:\n');
        const [lines = ''] = examples.split('\n\n');

        const written = lines.split('\n');
        const continued = written.filter((_line, index) => written[index + 1]?.startsWith('    '));

        expect(continued).toHaveLength(2);
        expect(continued.every((line) => line.endsWith(' \\'))).toBe(true);
    });

    it('fits the width of a terminal', () => {
        expect(EXPORT_USAGE.split('\n').filter((line) => line.length > 100)).toEqual([]);
    });
});
