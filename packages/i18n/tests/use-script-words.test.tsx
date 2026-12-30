import { renderHook } from '@testing-library/react';
import { MessagesProvider, useScriptWords, type ScriptWords } from '@mandor/i18n';
import { KIB_BYTES, MIB_BYTES } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

function wordsIn(language: 'en' | 'es'): ScriptWords {
    const { result } = renderHook(() => useScriptWords(), {
        wrapper: ({ children }) => (
            <MessagesProvider preferences={{ language }}>{children}</MessagesProvider>
        ),
    });

    return result.current;
}

describe('useScriptWords', () => {
    it('keeps a line a script wrote as it wrote it', () => {
        expect(wordsIn('es').line({ level: 'log', text: 'hello' })).toBe('hello');
    });

    it('says what main said in the language of the interface, with what it said it with', () => {
        const words = wordsIn('es');

        expect(
            words.line({ level: 'warn', notice: 'secret-unreadable', params: { name: 'token' } }),
        ).toBe('La variable «token» es un secreto: un script no puede leerla.');
        expect(words.line({ level: 'warn', notice: 'note-cut' })).toBe(
            'La salida de los scripts era demasiado larga: se cortó el resto.',
        );
        expect(wordsIn('en').line({ level: 'warn', notice: 'no-reconnect' })).toBe(
            'A script ran before this connection opened: it does not reconnect on its own.',
        );
    });

    it('counts in the singular and the plural', () => {
        const words = wordsIn('es');

        expect(words.line({ level: 'warn', notice: 'queue-full', params: { count: 1 } })).toBe(
            'Llegó 1 mensaje con la cola llena: no se ejecutó ningún script sobre él.',
        );
        expect(words.line({ level: 'warn', notice: 'queue-full', params: { count: 3 } })).toBe(
            'Llegaron 3 mensajes con la cola llena: no se ejecutó ningún script sobre ellos.',
        );
    });

    it('says an error of main in its words, with the limit when main told it', () => {
        const words = wordsIn('es');

        expect(words.error({ message: 'ran long', errorName: 'Timeout', limit: 10_000 })).toBe(
            'El script tardó más de 10 s. Cambia el límite en Configuración → Scripts.',
        );
        expect(words.error({ message: 'ran long', errorName: 'Timeout' })).toBe(
            'El script superó el tiempo límite',
        );
        expect(words.error({ message: 'gone', errorName: 'WorkerDied' })).toBe(
            'El worker del script se detuvo',
        );
    });

    it('names the size a body went past and where it is changed', () => {
        const fiveMb = { limit: 5 * MIB_BYTES };

        expect(
            wordsIn('es').line({ level: 'warn', notice: 'body-too-large', params: fiveMb }),
        ).toBe(
            'Un body supera 5 MB y el script se ejecutó sin él. Cambia el tamaño en Configuración → Scripts.',
        );
        expect(
            wordsIn('en').line({
                level: 'warn',
                notice: 'message-too-large',
                params: { limit: 2 * MIB_BYTES },
            }),
        ).toBe(
            'A message is over 2 MB: onMessage ran without its text. Change the size in Settings → Scripts.',
        );
    });

    it('names the size of any other limit in the same way, the one of an output included', () => {
        const words = wordsIn('es');
        const limit = 64 * KIB_BYTES;

        expect(
            words.error({ message: 'big', errorName: 'OutputTooLarge', limit: 5 * MIB_BYTES }),
        ).toBe(
            'El script devolvió más de 5 MB en total. El límite crece con el tamaño de body definido en Configuración → Scripts.',
        );
        expect(
            words.line({
                level: 'warn',
                notice: 'effects-variable-too-large',
                params: { name: 'token', limit },
            }),
        ).toBe('Cambios rechazados: la variable «token» supera 64 kB.');
    });

    it('says an error the script threw as it threw it', () => {
        expect(
            wordsIn('es').error({ message: 'x is not defined', errorName: 'ReferenceError' }),
        ).toBe('ReferenceError: x is not defined');
    });
});
