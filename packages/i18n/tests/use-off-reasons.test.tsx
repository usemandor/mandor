import { renderHook } from '@testing-library/react';
import { MessagesProvider, useOffReasons } from '@mandor/i18n';
import { describe, expect, it } from 'vitest';

function inSpanish(): ReturnType<typeof useOffReasons> {
    const { result } = renderHook(() => useOffReasons(), {
        wrapper: ({ children }) => (
            <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>
        ),
    });

    return result.current;
}

describe('useOffReasons', () => {
    it('says why a generation has nothing to read, by what it reads', () => {
        const { body, payload, schema } = inSpanish();

        expect(schema).toEqual({
            blank: 'Escribe un schema primero',
            broken: 'El schema tiene errores',
            ready: undefined,
        });
        expect(payload).toEqual({
            blank: 'Escribe un payload primero',
            broken: 'El payload tiene errores',
            ready: undefined,
        });
        expect(body).toEqual({
            blank: 'Escribe un body primero',
            broken: 'El body tiene errores',
            ready: undefined,
        });
    });

    it('says why there is nothing to lay out', () => {
        expect(inSpanish().format).toBe('No hay nada escrito');
    });
});
