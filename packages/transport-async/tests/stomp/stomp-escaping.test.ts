import { describe, expect, it } from 'vitest';

import {
    escapeHeader,
    escapesOf,
    isAsWritten,
    unescapeHeader,
} from '../../src/stomp/stomp-escaping.js';
import { StompProtocolError } from '../../src/stomp/stomp-protocol-error.js';

const RAW = 'a\\b\nc\rd:e';

describe('header escaping', () => {
    it('escapes nothing in 1.0', () => {
        expect(escapeHeader(RAW, escapesOf('SEND', '1.0'))).toBe(RAW);
        expect(unescapeHeader('a\\nb', escapesOf('MESSAGE', '1.0'))).toBe('a\\nb');
    });

    it('escapes the backslash, the line feed and the colon in 1.1', () => {
        const escapes = escapesOf('SEND', '1.1');

        expect(escapeHeader(RAW, escapes)).toBe('a\\\\b\\nc\rd\\ce');
        expect(unescapeHeader('a\\\\b\\nc\rd\\ce', escapes)).toBe(RAW);
    });

    it('escapes the carriage return too in 1.2', () => {
        const escapes = escapesOf('SEND', '1.2');

        expect(escapeHeader(RAW, escapes)).toBe('a\\\\b\\nc\\rd\\ce');
        expect(unescapeHeader('a\\\\b\\nc\\rd\\ce', escapes)).toBe(RAW);
    });

    it('never reads an escaped backslash as the start of another escape', () => {
        expect(unescapeHeader('\\\\n', escapesOf('SEND', '1.2'))).toBe('\\n');
    });

    it('refuses an escape the version does not have, and a lone backslash', () => {
        for (const text of ['a\\tb', 'a\\r', 'a\\']) {
            expect(() => unescapeHeader(text, escapesOf('MESSAGE', '1.1'))).toThrow(
                StompProtocolError,
            );
        }
    });

    it('leaves the greetings as written in every version', () => {
        for (const command of ['CONNECT', 'STOMP', 'CONNECTED']) {
            expect(isAsWritten(command)).toBe(true);
            expect(escapeHeader(RAW, escapesOf(command, '1.2'))).toBe(RAW);
        }

        expect(isAsWritten('SEND')).toBe(false);
    });

    it('escapes nothing while no version is agreed', () => {
        expect(unescapeHeader('a\\tb', escapesOf('ERROR', undefined))).toBe('a\\tb');
    });
});
