import { createPlainI18n } from '@mandor/i18n';
import type { ImportProblem } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { problemDetail, problemWords } from '../../src/import/lib/problem-words.js';

/** One of each reason main can give. */
const PROBLEMS: readonly ImportProblem[] = [
    { code: 'cut', syntax: 'json', line: 812 },
    { code: 'broken', syntax: 'yaml', line: 40 },
    { code: 'unknown' },
    { code: 'newer', format: 'Mandor' },
    { code: 'other-app', app: 'async' },
    { code: 'refused', format: 'OpenAPI', detail: 'info is missing' },
    { code: 'too-big', limit: 500 * 1024 * 1024 },
    { code: 'too-slow' },
    { code: 'too-much-memory' },
    { code: 'locked' },
    { code: 'missing' },
    { code: 'no-room' },
    { code: 'workspace-gone' },
    { code: 'failed', detail: 'EIO' },
];

function said(language: 'en' | 'es'): string[] {
    const words = createPlainI18n(language).getFixedT(language, 'import');

    return PROBLEMS.map((problem) => problemWords(words, problem));
}

describe('why a document did not get in', () => {
    it('is said in Spanish for every reason', () => {
        expect(said('es')).toEqual([
            'JSON cortado en la línea 812',
            'YAML con un error en la línea 40',
            'No es de ningún formato que Mandor lea',
            'Lo escribió una versión más nueva de Mandor',
            'Es de Mandor Realtime',
            'OpenAPI no acepta este documento',
            'Pasa de 500 MB, el límite de Configuración',
            'Tardó en leerse más que el límite de Configuración',
            'Necesita más memoria de la que hay',
            'Otro programa tiene abierto el archivo',
            'El archivo ya no está',
            'No queda espacio en el disco',
            'El workspace ya no está',
            'No se pudo guardar',
        ]);
    });

    it('is said in English for every reason', () => {
        const words = said('en');

        expect(words[0]).toBe('JSON cut off at line 812');
        expect(words.filter((each) => each.includes('problem.') || each.includes('{{'))).toEqual(
            [],
        );
        expect(new Set(words).size).toBe(PROBLEMS.length);
    });

    it('keeps what main adds apart from the words', () => {
        expect(PROBLEMS.map(problemDetail).filter((detail) => detail !== undefined)).toEqual([
            'info is missing',
            'EIO',
        ]);
        expect(problemDetail(null)).toBeUndefined();
    });
});
