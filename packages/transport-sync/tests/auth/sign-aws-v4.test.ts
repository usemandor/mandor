import { describe, expect, it } from 'vitest';

import { signAwsV4 } from '../../src/auth/sign-aws-v4.js';
import { headerOf, request } from '../support/cookie-fixtures.js';

const EMPTY_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

describe('signing a request with AWS Signature Version 4', () => {
    /** The example of the AWS documentation for IAM: same request, same key, same signature. */
    it('signs the documented IAM request with the documented signature', () => {
        const signed = signAwsV4(
            request('https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08', {
                headers: [['Content-Type', 'application/x-www-form-urlencoded; charset=utf-8']],
            }),
            {
                accessKeyId: 'AKIDEXAMPLE',
                secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
                region: 'us-east-1',
                service: 'iam',
            },
            new Date('2015-08-30T12:36:00Z'),
        );

        expect(headerOf(signed, 'x-amz-date')).toBe('20150830T123600Z');
        expect(headerOf(signed, 'authorization')).toBe(
            'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/iam/aws4_request, ' +
                'SignedHeaders=content-type;host;x-amz-date, ' +
                'Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7',
        );
    });

    /** The S3 example of the AWS documentation, with region and service read from the host. */
    it('signs the documented S3 request, its payload hash in a header of its own', () => {
        const signed = signAwsV4(
            request('https://examplebucket.s3.amazonaws.com/test.txt', {
                headers: [['Range', 'bytes=0-9']],
            }),
            {
                accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
                secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            },
            new Date('2013-05-24T00:00:00Z'),
        );

        expect(headerOf(signed, 'x-amz-content-sha256')).toBe(EMPTY_HASH);
        expect(headerOf(signed, 'authorization')).toBe(
            'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
                'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
                'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
        );
    });

    /** The signatures `curl --aws-sigv4` and `aws4` give for these same requests. */
    it.each([
        [
            '/model/amazon.nova-lite-v1:0/converse',
            'eecba6520b93ae5231e0226dbea7c0955703e8857f7883010a6e7b2eae19bbd9',
        ],
        ['/a(1)', 'b5c494b92743eb85fc9604da4d30803eb7db1243dd32383da95130398b565500'],
        ["/at@x+y!z*'", '85807e275dff8cd9f14188696a147a1afb4a17d8a6480aa9f00bccb49edea5e3'],
        [
            '/model/amazon.nova-lite-v1%3A0/converse',
            'a0fd248c00d21c3df1b2e849256ef6befd4261979d7e139f0244ba60a2a3739b',
        ],
        ['/a%20b', '01870b485755e5cce5d2e86c3bbfba5c0aba8b519f0d7911a9bf39a593ffb104'],
    ])('signs the path %s as it travels', (path, signature) => {
        const signed = signAwsV4(
            request(`https://bedrock-runtime.us-east-1.amazonaws.com${path}`),
            { accessKeyId: 'AK', secretAccessKey: 'SK', region: 'us-east-1', service: 'bedrock' },
            new Date('2026-01-02T03:04:05Z'),
        );

        expect(headerOf(signed, 'authorization')).toContain(`Signature=${signature}`);
    });

    it.each(['s3-outposts', 's3-object-lambda', 's3express'])(
        'sends the payload hash in a header for %s, as for S3',
        (service) => {
            const signed = signAwsV4(
                request('https://h.example.com/a'),
                { accessKeyId: 'AK', secretAccessKey: 'SK', region: 'r', service },
                new Date('2026-01-02T03:04:05Z'),
            );

            expect(headerOf(signed, 'x-amz-content-sha256')).toBe(EMPTY_HASH);
        },
    );

    it('signs the session token of temporary keys and sends it beside them', () => {
        const signed = signAwsV4(
            request('https://sqs.eu-west-1.amazonaws.com/'),
            { accessKeyId: 'AK', secretAccessKey: 'SK', sessionToken: 'session' },
            new Date('2026-10-15T08:00:00Z'),
        );

        expect(headerOf(signed, 'x-amz-security-token')).toBe('session');
        expect(headerOf(signed, 'authorization')).toContain(
            'Credential=AK/20261015/eu-west-1/sqs/aws4_request, ' +
                'SignedHeaders=host;x-amz-date;x-amz-security-token,',
        );
    });

    it('leaves out of the signature the headers a jar or a proxy may change on the way', () => {
        const signed = signAwsV4(
            request('https://iam.amazonaws.com/', {
                headers: [
                    ['User-Agent', 'mandor'],
                    ['Cookie', 'a=1'],
                    ['X-Custom', '  two   words '],
                ],
            }),
            { accessKeyId: 'AK', secretAccessKey: 'SK' },
            new Date('2026-10-15T08:00:00Z'),
        );

        expect(headerOf(signed, 'authorization')).toContain(
            'SignedHeaders=host;x-amz-date;x-custom,',
        );
    });

    /** The written `Host` is what goes on the wire: the url's beside it would not match. */
    it('signs a Host written by hand in place of the one of the url', () => {
        const auth = { accessKeyId: 'AK', secretAccessKey: 'SK', region: 'r', service: 's3' };
        const now = new Date('2026-10-15T08:00:00Z');
        const written = signAwsV4(
            request('http://127.0.0.1:9000/a', { headers: [['Host', 'bucket.test']] }),
            auth,
            now,
        );
        const named = signAwsV4(request('http://bucket.test/a'), auth, now);
        const signatureOf = (sent: typeof named) =>
            headerOf(sent, 'authorization')?.split('Signature=')[1];

        expect(signatureOf(written)).toBe(signatureOf(named));
    });

    it('signs the payload hash written by hand instead of hashing the body', () => {
        const body = new TextEncoder().encode('hello');
        const hashed = signAwsV4(
            request('https://bucket.s3.eu-west-1.amazonaws.com/a', { method: 'PUT', body }),
            { accessKeyId: 'AK', secretAccessKey: 'SK' },
            new Date('2026-10-15T08:00:00Z'),
        );
        const unsigned = signAwsV4(
            request('https://bucket.s3.eu-west-1.amazonaws.com/a', {
                method: 'PUT',
                body,
                headers: [['X-Amz-Content-Sha256', 'UNSIGNED-PAYLOAD']],
            }),
            { accessKeyId: 'AK', secretAccessKey: 'SK' },
            new Date('2026-10-15T08:00:00Z'),
        );

        expect(headerOf(hashed, 'x-amz-content-sha256')).toBe(
            '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
        );
        expect(
            unsigned.headers.filter(([name]) => name.toLowerCase() === 'x-amz-content-sha256'),
        ).toEqual([['X-Amz-Content-Sha256', 'UNSIGNED-PAYLOAD']]);
    });
});

/** The vectors of the AWS Signature Version 4 test suite, which `curl --aws-sigv4` gives too. */
describe('the canonical path and headers of a service that is not S3', () => {
    const VANILLA = '5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31';
    const SLASHES = '9a624bd73a37c9a373b5312afbebe7a714a789de108f0bdfe846570885f57e84';
    const WHEN = new Date('2015-08-30T12:36:00Z');
    const SUITE = {
        accessKeyId: 'AKIDEXAMPLE',
        secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
        region: 'us-east-1',
        service: 'service',
    };

    function signatureOf(path: string, headers: [string, string][] = [], now = WHEN): string {
        const sent = request(`https://example.amazonaws.com${path}`, { headers });
        const authorization = headerOf(signAwsV4(sent, SUITE, now), 'authorization') ?? '';

        return authorization.replace(/^.*Signature=/u, '');
    }

    it.each([
        ['/', VANILLA],
        ['//', VANILLA],
        ['/./', VANILLA],
        ['/example/..', VANILLA],
        ['/example1/example2/../..', VANILLA],
        ['//example//', SLASHES],
        ['/example/', SLASHES],
    ])('signs %s with its slashes and dots resolved', (path, signature) => {
        expect(signatureOf(path)).toBe(signature);
    });

    it('signs the time written by hand, once', () => {
        const headers: [string, string][] = [['x-amz-date', '20150830T123600Z']];
        const later = new Date('2026-01-02T03:04:05Z');
        const sent = request('https://example.amazonaws.com/', { headers });
        const signed = signAwsV4(sent, SUITE, later);

        expect(signed.headers.filter(([name]) => name.toLowerCase() === 'x-amz-date')).toEqual(
            headers,
        );
        expect(signatureOf('/', headers, later)).toBe(VANILLA);
    });

    it('sends the session token written by hand, once, over the one of the auth', () => {
        const headers: [string, string][] = [['X-Amz-Security-Token', 'mine']];
        const sent = request('https://example.amazonaws.com/', { headers });
        const signed = signAwsV4(sent, { ...SUITE, sessionToken: 'theirs' }, WHEN);
        const tokens = signed.headers.filter(([name]) => /security-token/iu.test(name));

        expect(tokens).toEqual(headers);
    });
});
