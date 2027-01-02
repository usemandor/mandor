import { describe, expect, it } from 'vitest';

import type { CallEnd } from '../../src/call/call-report.js';
import { contractFromProto } from '../../src/contract/contract-from-proto.js';
import type { FileDescriptor } from '../../src/contract/file-descriptor.js';
import { rootFromDescriptors } from '../../src/contract/root-from-descriptors.js';
import { decodeFile } from '../../src/reflection/decode-file.js';
import { errorOfEnd, isUnimplemented } from '../../src/reflection/error-of-end.js';
import { readDescriptors } from '../../src/reflection/read-descriptors.js';
import { reflect } from '../../src/reflection/reflect.js';
import { ReflectionError } from '../../src/reflection/reflection-error.js';
import { reflectionMethod, reflectionProto } from '../../src/reflection/reflection-proto.js';
import { SHOP_FILES } from '../support/shop-descriptors.js';

function end(changes: Partial<CallEnd>): CallEnd {
    const base = { code: 13, name: '', message: 'm', trailers: [], details: [] };

    return { kind: 'end', source: 'server', ...base, ...changes };
}

describe('errorOfEnd', () => {
    it.each([
        [end({ failure: 'refused', code: 14 }), 'unreachable'],
        [end({ code: 12 }), 'unsupported'],
        [end({ code: 12, source: 'client' }), 'failed'],
        [end({}), 'failed'],
    ])('tells what %o means', (call, kind) => {
        expect(errorOfEnd(call, 50)).toMatchObject({ kind, end: call });
    });

    it('lets only a missing method send the reading to the older version', () => {
        expect(isUnimplemented(errorOfEnd(end({ code: 12 }), 50))).toBe(true);
        expect(isUnimplemented(errorOfEnd(end({}), 50))).toBe(false);
        expect(isUnimplemented(new Error('m'))).toBe(false);
        expect(isUnimplemented(new ReflectionError('cancelled', 'm'))).toBe(false);
    });
});

describe('reflectionProto and reflectionMethod', () => {
    it.each(['v1', 'v1alpha'] as const)('name the messages of %s', (version) => {
        const contract = contractFromProto([reflectionProto(version)]);
        const { input, output, path } = reflectionMethod(version);

        expect(path).toBe(`/grpc.reflection.${version}.ServerReflection/ServerReflectionInfo`);
        expect([input, output].map((name) => contract.describeMessage(name).name)).toEqual([
            input,
            output,
        ]);
    });
});

describe('decodeFile and rootFromDescriptors', () => {
    const files: FileDescriptor[] = SHOP_FILES.map((file) =>
        decodeFile(Buffer.from(file.bytes).toString('base64')),
    );

    it('builds one resolved root', () => {
        expect(rootFromDescriptors(files, []).lookupType('shop.Item').fields).toHaveProperty(
            'price',
        );
    });

    it('fills a Google file in without repeating a type that was sent', () => {
        const sent = files.filter((file) => file.package === 'google.protobuf');
        const root = rootFromDescriptors(sent, [
            'google/protobuf/timestamp.proto',
            'google/protobuf/duration.proto',
            'vendor/other.proto',
        ]);

        expect(root.lookupType('google.protobuf.Duration').fields).toHaveProperty('nanos');
    });

    it('fills in enums too', () => {
        const root = rootFromDescriptors([], ['google/protobuf/struct.proto']);

        expect(root.lookupEnum('google.protobuf.NullValue').values).toHaveProperty('NULL_VALUE');
    });

    it('refuses bytes that are no descriptor', () => {
        expect(() => decodeFile(Buffer.from([7]).toString('base64'))).toThrow(ReflectionError);
    });
});

describe('readDescriptors', () => {
    it('says why a service the server gives nothing for is missing', async () => {
        const found = await readDescriptors((request) =>
            Promise.resolve(
                'listServices' in request
                    ? { listServicesResponse: { service: [{ name: 'a.B' }] } }
                    : { fileDescriptorResponse: { fileDescriptorProto: [] } },
            ),
        );

        const reason = 'the server sent no descriptor';

        expect([...found.refused]).toEqual([['a.B', { reason, denied: false }]]);
    });
});

describe('reflect', () => {
    it('refuses an address it cannot use', async () => {
        await expect(reflect({ url: 'ftp://a.test' })).rejects.toMatchObject({
            name: 'GrpcUrlError',
        });
    });
});
