import { MessagesProvider, useMessages } from '@mandor/i18n';
import { renderHook } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../../src/renderer/activity/activity-entry.js';
import { entryWords, type EntryWords } from '../../../../src/renderer/activity/lib/entry-words.js';
import {
    faultEntryOf,
    messageEntryOf,
    scriptEntryOf,
    statusEntryOf,
} from '../../support/activity-entries.js';

function Spanish({ children }: PropsWithChildren) {
    return createElement(MessagesProvider, { preferences: { language: 'es' } }, children);
}

function wordsOf(entry: ActivityEntry): EntryWords {
    const { result } = renderHook(() => useMessages('connections'), { wrapper: Spanish });

    return entryWords(entry, result.current, 'es');
}

function hintOf(entry: ActivityEntry): string {
    return wordsOf(entry).hint;
}

describe('the words of an entry', () => {
    it('says a frame by its direction, its names and what the line left out', () => {
        const words = wordsOf(messageEntryOf({ args: 2, event: 'order', origin: 'Alta' }));

        expect(words.title).toBe('Recibido');
        expect(words.name).toBe('Alta · order');
        expect(words.hint).toBe('Recibido · Alta · order · Argumentos: 2');
    });

    it('calls a frame that travelled as no event by the one read inside its payload', () => {
        const { result } = renderHook(() => useMessages('connections'), { wrapper: Spanish });
        const words = entryWords(messageEntryOf(), result.current, 'es', 'DeviceLogin');

        expect(words.hint).toBe('Recibido · DeviceLogin');
    });

    it('shows no name for an event the server named with nothing', () => {
        expect(hintOf(messageEntryOf({ event: '' }))).toBe('Recibido');
    });

    it('leaves the name out when the frame has none', () => {
        expect(hintOf(messageEntryOf({ direction: 'out' }))).toBe('Enviado');
    });

    it('says a reply with what it answered, how long it took and that it was late', () => {
        const entry = messageEntryOf({
            elapsedMs: 1,
            event: 'order',
            lateReply: true,
            replyTo: 'ack-1',
        });

        expect(wordsOf(entry).title).toBe('Respuesta');
        expect(hintOf(entry)).toBe('Respuesta a order · 1 ms · tardía');
        expect(hintOf(messageEntryOf({ replyTo: 'ack-1' }))).toBe('Respuesta');
    });

    it('says a wait that ran out, and keeps how long it waited for the band', () => {
        const entry = messageEntryOf({
            elapsedMs: 5000,
            event: 'order',
            replyTo: 'ack-1',
            timedOut: true,
        });

        expect(hintOf(entry)).toBe('Sin respuesta · order');
        expect(wordsOf(entry).facts).toEqual(['5 s']);
    });

    it('names a lost operation by itself', () => {
        const entry = messageEntryOf({ graphql: { message: 'lost', operationId: 'op-1' } });

        expect(hintOf(entry)).toBe('Operación anónima');
    });

    it('says what happened to the connection and its scripts in a word', () => {
        const broke = { error: { errorName: 'Error', message: 'x' } };

        expect(hintOf(statusEntryOf('connected'))).toBe('Conectada');
        expect(hintOf(statusEntryOf('disconnected'))).toBe('Desconectada');
        expect(hintOf(faultEntryOf())).toBe('Error');
        expect(hintOf(scriptEntryOf())).toBe('Script');
        expect(hintOf(scriptEntryOf(broke))).toBe('Error');
    });
});
