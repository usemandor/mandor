import {
    type handleBidiStreamingCall,
    type Metadata,
    Server,
    ServerCredentials,
    type ServiceError,
} from '@grpc/grpc-js';
import { parse } from 'protobufjs';

import type { TestServer } from './echo-server.js';
import { SHOP_FILES, type ShopFile } from './shop-descriptors.js';

/** The reflection service as gRPC publishes it, written here apart from the code under test. */
const PROTO = `syntax = "proto3";
message ServerReflectionRequest {
    string host = 1;
    oneof message_request {
        string file_by_filename = 3;
        string file_containing_symbol = 4;
        string list_services = 7;
    }
}
message ServerReflectionResponse {
    string valid_host = 1;
    ServerReflectionRequest original_request = 2;
    oneof message_response {
        FileDescriptorResponse file_descriptor_response = 4;
        ListServiceResponse list_services_response = 6;
        ErrorResponse error_response = 7;
    }
}
message FileDescriptorResponse { repeated bytes file_descriptor_proto = 1; }
message ListServiceResponse { repeated ServiceResponse service = 1; }
message ServiceResponse { string name = 1; }
message ErrorResponse { int32 error_code = 1; string error_message = 2; }`;

const ROOT = parse(PROTO).root;
const REQUEST = ROOT.lookupType('ServerReflectionRequest');
const RESPONSE = ROOT.lookupType('ServerReflectionResponse');

/** The bytes of one answer, for a server written by hand. */
export function answerBytes(answer: object): Buffer {
    return Buffer.from(RESPONSE.encode(answer).finish());
}

export type Asked = {
    host?: string;
    fileByFilename?: string;
    fileContainingSymbol?: string;
    listServices?: string;
};

export type ReflectionSettings = {
    versions?: readonly string[];
    services?: readonly string[];
    /** Files it does not have, asked for or not. */
    without?: readonly string[];
    /** Sends a file with everything it imports, as some servers do. */
    closure?: boolean;
    /** Answers this in place of what it would. */
    answer?: (asked: Asked) => object | undefined;
    /** Ends the call with it at the first question. */
    fail?: Partial<ServiceError>;
};

export type ReflectionServer = TestServer & {
    asked: Asked[];
    metadata: Metadata[];
    /** The version of each call it served. */
    versions: string[];
};

function filesFor(asked: Asked, { without = [], closure }: ReflectionSettings): ShopFile[] {
    const held = SHOP_FILES.filter((file) => !without.includes(file.name));
    const found = held.filter(
        (file) =>
            file.name === asked.fileByFilename ||
            file.services.includes(asked.fileContainingSymbol ?? ''),
    );
    const names = new Set(found.map((file) => file.name));

    // A Set visits what is added to it while it is being walked.
    for (const name of closure === true ? names : []) {
        held.find((file) => file.name === name)?.dependency.forEach((next) => names.add(next));
    }

    return held.filter((file) => names.has(file.name));
}

function answerTo(asked: Asked, settings: ReflectionSettings): object {
    const services = settings.services ?? ['shop.Shop', 'grpc.reflection.v1.ServerReflection'];

    if (asked.listServices !== undefined) {
        return { listServicesResponse: { service: services.map((name) => ({ name })) } };
    }

    const files = filesFor(asked, settings);

    return files.length === 0
        ? { errorResponse: { errorCode: 5, errorMessage: 'not found' } }
        : { fileDescriptorResponse: { fileDescriptorProto: files.map((file) => file.bytes) } };
}

/** A gRPC server that describes the shop over the versions it is told to have. */
export function startReflectionServer(
    settings: ReflectionSettings = {},
): Promise<ReflectionServer> {
    const server = new Server();
    const asked: Asked[] = [];
    const metadata: Metadata[] = [];
    const versions: string[] = [];

    for (const version of settings.versions ?? ['v1']) {
        const serve: handleBidiStreamingCall<Asked, object> = (call) => {
            versions.push(version);
            metadata.push(call.metadata);
            call.on('error', () => undefined);
            call.on('data', (request: Asked) => {
                asked.push(request);

                if (settings.fail !== undefined) {
                    call.emit('error', settings.fail);

                    return;
                }

                call.write(settings.answer?.(request) ?? answerTo(request, settings));
            });
            call.on('end', () => {
                call.end();
            });
        };

        server.addService(
            {
                ServerReflectionInfo: {
                    path: `/grpc.reflection.${version}.ServerReflection/ServerReflectionInfo`,
                    requestStream: true,
                    responseStream: true,
                    requestSerialize: (value: Asked) => Buffer.from(REQUEST.encode(value).finish()),
                    requestDeserialize: (bytes: Buffer) => REQUEST.decode(bytes).toJSON() as Asked,
                    responseSerialize: (value: object) =>
                        Buffer.from(RESPONSE.encode(value).finish()),
                    responseDeserialize: (bytes: Buffer) => RESPONSE.decode(bytes).toJSON(),
                },
            },
            { ServerReflectionInfo: serve },
        );
    }

    return new Promise((resolve, reject) => {
        server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, port) => {
            if (error !== null) {
                reject(error);

                return;
            }

            resolve({
                port,
                url: `grpc://127.0.0.1:${String(port)}`,
                asked,
                metadata,
                versions,
                stop: () => {
                    server.forceShutdown();
                },
            });
        });
    });
}
