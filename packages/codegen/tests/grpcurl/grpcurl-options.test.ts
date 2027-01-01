import { describe, expect, it } from 'vitest';

import { GRPCURL_FLAGS, type GrpcurlDraft } from '../../src/grpcurl/grpcurl-options.js';

function draft(): GrpcurlDraft {
    return {
        headers: [],
        call: {},
        message: '',
        plaintext: false,
        insecure: false,
        words: [],
        notices: [],
    };
}

function read(flag: string, value: string): GrpcurlDraft {
    const said = draft();

    GRPCURL_FLAGS.get(flag)?.read(said, value, flag);

    return said;
}

describe('the flags of a grpcurl command', () => {
    it('keeps a time of seconds in milliseconds', () => {
        expect(read('max-time', '1.5').call).toEqual({ deadlineMs: 1500 });
    });

    it('says a time that is none is out of range instead of keeping it', () => {
        const said = read('connect-timeout', 'soon');

        expect(said.call).toEqual({});
        expect(said.notices).toEqual([{ code: 'settingOutOfRange', subject: 'connect-timeout' }]);
    });

    it('reads a header written as one word', () => {
        expect(read('H', 'x-trace: a:b').headers).toEqual([
            { key: 'x-trace', value: 'a:b', enabled: true },
        ]);
    });

    it('says a flag of local files was left out', () => {
        expect(read('proto', 'shop.proto').notices).toEqual([
            { code: 'unsupportedOption', subject: 'proto' },
        ]);
    });
});
