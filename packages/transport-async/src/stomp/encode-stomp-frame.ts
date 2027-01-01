import { UnsendableValueError } from '../client/unsendable-value-error.js';
import { escapeHeader, escapesOf, isAsWritten, type Escapes } from './stomp-escaping.js';
import type { StompFrame, StompHeader } from './stomp-frame.js';
import type { StompVersion } from './stomp-version.js';
import { utf8Of } from './utf8-text.js';

const CONTENT_LENGTH = 'content-length';

/** A frame to write; `binary` says its body is bytes even when they happen to read as text. */
export type OutgoingStompFrame = StompFrame & { binary?: boolean | undefined };

type Rules = { escapes: Escapes; name: RegExp; value: RegExp };

/**
 * What a header cannot hold once escaped. A greeting is read before a version is agreed, where a
 * carriage return before the line feed belongs to the end of the line.
 */
function rulesOf(command: string, version: StompVersion | undefined): Rules {
    const escapes = escapesOf(command, version);
    const asWritten = isAsWritten(command);

    return {
        escapes,
        name: asWritten ? /[\n\r\0:]/u : /[\n\0:]/u,
        value: asWritten ? /[\n\r\0]/u : /[\n\0]/u,
    };
}

function lineOf([name, value]: StompHeader, rules: Rules): string {
    const written = [
        escapeHeader(name, rules.escapes),
        escapeHeader(value, rules.escapes),
    ] as const;
    const unfit = rules.name.exec(written[0])?.[0] ?? rules.value.exec(written[1])?.[0];

    if (unfit !== undefined) {
        throw new UnsendableValueError(
            'header',
            `${JSON.stringify(name)}: ${JSON.stringify(unfit)}`,
        );
    }

    return `${written[0]}:${written[1]}\n`;
}

/**
 * The headers to write. The count of bytes is this side's to say: what the caller wrote of it
 * only asks for one, and a body that a NUL would cut or that is no text always carries it. A text
 * goes without, since brokers read a counted body as bytes.
 */
function headersOf({ binary, body, headers }: OutgoingStompFrame): readonly StompHeader[] {
    const rest = headers.filter(([name]) => name !== CONTENT_LENGTH);
    const counted =
        binary === true ||
        rest.length < headers.length ||
        body.includes(0) ||
        utf8Of(body) === undefined;

    return counted ? [...rest, [CONTENT_LENGTH, String(body.length)]] : rest;
}

/** The bytes of a frame, as the version agreed writes them; none agreed yet for a greeting. */
export function encodeStompFrame(
    frame: OutgoingStompFrame,
    version: StompVersion | undefined,
): Uint8Array {
    const rules = rulesOf(frame.command, version);
    const lines = headersOf(frame).map((header) => lineOf(header, rules));
    const head = Buffer.from(`${frame.command}\n${lines.join('')}\n`);
    const bytes = new Uint8Array(head.length + frame.body.length + 1);

    bytes.set(head);
    bytes.set(frame.body, head.length);

    return bytes;
}
