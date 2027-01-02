import type { ContractFile } from '../contract/contract-file.js';
import type { MethodSummary } from '../contract/contract.js';

export type ReflectionVersion = 'v1' | 'v1alpha';

/** What is asked: one member at a time. */
export type ReflectionRequest =
    { listServices: string } | { fileContainingSymbol: string } | { fileByFilename: string };

export type ReflectionAnswer = {
    listServicesResponse?: { service: readonly { name: string }[] };
    fileDescriptorResponse?: { fileDescriptorProto: readonly string[] };
    errorResponse?: { errorCode: number; errorMessage: string };
};

/** The one method of the service: it answers each question as it comes. */
export function reflectionMethod(version: ReflectionVersion): MethodSummary {
    const service = `grpc.reflection.${version}.ServerReflection`;

    return {
        name: 'ServerReflectionInfo',
        path: `/${service}/ServerReflectionInfo`,
        kind: 'bidi',
        input: `${service}Request`,
        output: `${service}Response`,
        comment: null,
    };
}

/**
 * The messages of the service as gRPC publishes them, alike in both versions. Fields that are never
 * read are left out: the decoder skips them.
 */
export function reflectionProto(version: ReflectionVersion): ContractFile {
    return {
        path: 'reflection.proto',
        text: `syntax = "proto3";
package grpc.reflection.${version};
message ServerReflectionRequest {
    oneof message_request {
        string file_by_filename = 3;
        string file_containing_symbol = 4;
        string list_services = 7;
    }
}
message ServerReflectionResponse {
    oneof message_response {
        FileDescriptorResponse file_descriptor_response = 4;
        ListServiceResponse list_services_response = 6;
        ErrorResponse error_response = 7;
    }
}
message FileDescriptorResponse {
    repeated bytes file_descriptor_proto = 1;
}
message ListServiceResponse {
    repeated ServiceResponse service = 1;
}
message ServiceResponse {
    string name = 1;
}
message ErrorResponse {
    int32 error_code = 1;
    string error_message = 2;
}
`,
    };
}
