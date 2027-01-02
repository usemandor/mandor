import type { CurlNotice, GrpcBlock, RequestLine } from '@mandor/schema';

/** What a grpcurl command has said so far. */
export type GrpcurlDraft = {
    headers: RequestLine[];
    call: Omit<GrpcBlock, 'method' | 'message'>;
    message: string;
    plaintext: boolean;
    insecure: boolean;
    words: string[];
    notices: CurlNotice[];
};

/** How one flag is read: whether a value follows it, and what it says of the request. */
export type GrpcurlFlag = {
    takesValue: boolean;
    read: (draft: GrpcurlDraft, value: string, flag: string) => void;
};

function readHeader(draft: GrpcurlDraft, value: string): void {
    const [key = '', ...rest] = value.split(':');

    draft.headers.push({ key: key.trim(), value: rest.join(':').trim(), enabled: true });
}

function readMessage(draft: GrpcurlDraft, value: string): void {
    // `@` reads the message from the terminal, which a paste does not carry.
    if (value === '@') {
        draft.notices.push({ code: 'unsupportedOption', subject: '-d @' });

        return;
    }

    draft.message = value;
}

/** A time grpcurl takes in seconds, kept in milliseconds. */
function seconds(field: 'deadlineMs' | 'connectTimeoutMs' | 'keepaliveMs'): GrpcurlFlag {
    return {
        takesValue: true,
        read: (draft, value, flag) => {
            const milliseconds = Math.round(Number(value) * 1000);

            if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0) {
                draft.notices.push({ code: 'settingOutOfRange', subject: flag });

                return;
            }

            draft.call[field] = milliseconds;
        },
    };
}

function text(read: GrpcurlFlag['read']): GrpcurlFlag {
    return { takesValue: true, read };
}

function toggle(read: (draft: GrpcurlDraft, on: boolean) => void): GrpcurlFlag {
    return {
        takesValue: false,
        read: (draft, value) => {
            read(draft, value !== 'false');
        },
    };
}

/** A flag of the terminal: how the answer is printed, which the app decides on its own. */
const INERT = toggle(() => undefined);

function leftOut(takesValue: boolean): GrpcurlFlag {
    return {
        takesValue,
        read: (draft, _value, flag) => {
            draft.notices.push({ code: 'unsupportedOption', subject: flag });
        },
    };
}

const header = text(readHeader);
const authority = text((draft, value) => {
    draft.call.authority = value;
});

export const GRPCURL_FLAGS: ReadonlyMap<string, GrpcurlFlag> = new Map([
    ['H', header],
    ['rpc-header', header],
    ['d', text(readMessage)],
    ['authority', authority],
    ['servername', authority],
    ['max-time', seconds('deadlineMs')],
    ['connect-timeout', seconds('connectTimeoutMs')],
    ['keepalive-time', seconds('keepaliveMs')],
    [
        'emit-defaults',
        toggle((draft, on) => {
            draft.call.includeDefaults = on;
        }),
    ],
    [
        'plaintext',
        toggle((draft, on) => {
            draft.plaintext = on;
        }),
    ],
    [
        'insecure',
        toggle((draft, on) => {
            draft.insecure = on;
        }),
    ],
    ['v', INERT],
    ['vv', INERT],
    ['msg-template', INERT],
    ['format-error', INERT],
    ['allow-unknown-fields', INERT],
    ['expand-headers', INERT],
    ['use-reflection', INERT],
    ['proto', leftOut(true)],
    ['import-path', leftOut(true)],
    ['protoset', leftOut(true)],
    ['protoset-out', leftOut(true)],
    ['proto-out-dir', leftOut(true)],
    ['cacert', leftOut(true)],
    ['cert', leftOut(true)],
    ['key', leftOut(true)],
    ['reflect-header', leftOut(true)],
    ['user-agent', leftOut(true)],
    ['max-msg-sz', leftOut(true)],
    ['format', leftOut(true)],
    ['alts', leftOut(false)],
    ['unix', leftOut(false)],
]);
