import { describe, expect, it } from 'vitest';

import { GraphqlPayloadError } from '@mandor/graphql';
import { failure, type ErrorCode } from '@mandor/ipc';
import { sendReasonOf, SyncSendError, type SyncSendReason } from '@mandor/transport-sync';

import { NetworkFileError } from '../../src/network/network-file-error.js';
import { failureOfSend } from '../../src/request/failure-of-send.js';
import { RepoFileError } from '../../src/request/repo-file-error.js';

const NOT_WRITTEN = { writes: false };
const WRITTEN = { writes: true };

const CODE_OF_REASON: [SyncSendReason, ErrorCode][] = [
    ['aborted', 'request-aborted'],
    ['timeout-connect', 'request-timeout'],
    ['timeout-total', 'request-timeout'],
    ['tls', 'request-tls'],
    ['tls-client-cert', 'network-tls-client-cert'],
    ['tls-passphrase', 'network-tls-passphrase'],
    ['tls-ciphers', 'network-tls-ciphers'],
    ['http-version', 'request-http-version'],
    ['dns', 'request-unreachable'],
    ['refused', 'request-unreachable'],
    ['unreachable', 'request-unreachable'],
    ['closed', 'request-closed'],
    ['unreadable', 'request-unreadable'],
    ['invalid', 'request-invalid'],
    ['redirect-scheme', 'request-redirect'],
    ['redirect-limit', 'request-redirect-limit'],
    ['redirect-unreached', 'request-redirect-unreached'],
    ['proxy-scheme', 'network-proxy'],
    ['proxy-auth', 'network-proxy-auth'],
    ['proxy-refused', 'network-proxy-refused'],
    ['proxy-failed', 'network-proxy-failed'],
    ['proxy-cut', 'network-proxy-failed'],
    ['proxy-url', 'network-proxy-url'],
    ['tls-plain', 'network-tls-plain'],
    ['tls-cut', 'network-tls-cut'],
    ['tls-client-required', 'network-tls-client-required'],
    ['tls-versions', 'network-tls-version-range'],
    ['tls-mismatch', 'network-tls-mismatch'],
    ['tls-authority', 'network-tls-authority'],
    ['too-large', 'request-too-large'],
    ['scheme', 'request-failed'],
    ['unknown', 'request-failed'],
];

describe('the code a failed send comes back with', () => {
    it.each(CODE_OF_REASON)('names `%s` as %s when the send wrote nothing', (reason, code) => {
        expect(failureOfSend(new SyncSendError(reason, 'boom'), sendReasonOf, NOT_WRITTEN)).toEqual(
            failure(code, 'boom'),
        );
    });

    it.each<[SyncSendReason, ErrorCode]>([
        ['closed', 'request-closed-unsure'],
        ['timeout-total', 'request-timeout-unsure'],
        ['proxy-cut', 'request-closed-unsure'],
    ])(
        'names `%s` as %s when the send wrote, for the server may have applied it',
        (reason, code) => {
            expect(failureOfSend(new SyncSendError(reason, 'boom'), sendReasonOf, WRITTEN)).toEqual(
                failure(code, 'boom'),
            );
        },
    );

    const UNSURE: SyncSendReason[] = ['closed', 'timeout-total', 'proxy-cut'];

    it.each(CODE_OF_REASON.filter(([reason]) => !UNSURE.includes(reason)))(
        'names `%s` as %s whether the send wrote or not: it never reached the server',
        (reason, code) => {
            expect(failureOfSend(new SyncSendError(reason, 'boom'), sendReasonOf, WRITTEN)).toEqual(
                failure(code, 'boom'),
            );
        },
    );

    /** The transport decides what is its own: runner never checks a class it is not handed. */
    it('takes the reason the transport gives, whatever was thrown', () => {
        expect(failureOfSend('cut', () => 'aborted', NOT_WRITTEN)).toEqual(
            failure('request-aborted', 'cut'),
        );
    });

    it('names a file the request could not read', () => {
        expect(failureOfSend(new RepoFileError('x'), sendReasonOf, WRITTEN).error.code).toBe(
            'request-file',
        );
    });

    it.each<[GraphqlPayloadError['reason'], ErrorCode]>([
        ['variables', 'graphql-variables-invalid'],
        ['syntax', 'graphql-query-syntax'],
        ['subscription', 'graphql-subscription-over-http'],
    ])('names a GraphQL payload that cannot be built by its `%s`', (reason, code) => {
        const error = new GraphqlPayloadError(reason, 'line 1, column 8');

        expect(failureOfSend(error, sendReasonOf, WRITTEN)).toEqual(
            failure(code, 'line 1, column 8'),
        );
    });

    it('leaves what is not of the send to the codes of any run', () => {
        const gone = new NetworkFileError('ca.pem', new Error('ENOENT'));

        expect(failureOfSend(gone, sendReasonOf, WRITTEN).error.code).toBe('network-file');
        expect(failureOfSend(new Error('who knows'), sendReasonOf, WRITTEN).error.code).toBe(
            'unknown',
        );
    });
});
