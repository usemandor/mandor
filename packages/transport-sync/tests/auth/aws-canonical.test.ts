import { describe, expect, it } from 'vitest';

import { awsEncode, canonicalPath, canonicalQuery } from '../../src/auth/aws-canonical.js';

describe('the canonical parts of an AWS signature', () => {
    it('encodes everything but the unreserved characters', () => {
        expect(awsEncode("a b!'()*~._-/ñ")).toBe('a%20b%21%27%28%29%2A~._-%2F%C3%B1');
    });

    it('encodes once more each segment as it travels, except for S3', () => {
        expect(canonicalPath('/a%20b/c', 'execute-api')).toBe('/a%2520b/c');
        expect(canonicalPath('/a%20b/c', 's3')).toBe('/a%20b/c');
        expect(canonicalPath('', 's3')).toBe('/');
    });

    it('never decodes first a character that travels raw, except for S3', () => {
        expect(canonicalPath('/v1:0/a(1)', 'bedrock')).toBe('/v1%3A0/a%281%29');
        expect(canonicalPath('/v1%3A0', 'bedrock')).toBe('/v1%253A0');
        expect(canonicalPath('/v1:0/a(1)', 's3')).toBe('/v1%3A0/a%281%29');
    });

    it.each(['s3-outposts', 's3-object-lambda', 's3express'])(
        'signs the name of the object for %s, as for S3',
        (service) => {
            expect(canonicalPath('/a%20b//a(1)', service)).toBe('/a%20b//a%281%29');
        },
    );

    it('signs a segment that decodes to nothing as it is written', () => {
        expect(canonicalPath('/100%/a%20b', 's3')).toBe('/100%25/a%20b');
        expect(canonicalPath('/100%', 'execute-api')).toBe('/100%25');
    });

    it('sorts the query by key and then by value, every pair encoded', () => {
        expect(canonicalQuery(new URLSearchParams('b=2&a=z&a=y&c=x+y&d'))).toBe(
            'a=y&a=z&b=2&c=x%20y&d=',
        );
    });
});
