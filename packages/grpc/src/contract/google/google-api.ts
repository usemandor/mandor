/*
 * Message definitions of googleapis (https://github.com/googleapis/googleapis), `google/api`,
 * comments and language options removed.
 * Copyright Google LLC. Licensed under the Apache License, Version 2.0:
 * http://www.apache.org/licenses/LICENSE-2.0
 */

const HEADER = 'syntax = "proto3";\npackage google.api;\n';

const HTTP = `${HEADER}
message Http {
  repeated HttpRule rules = 1;
  bool fully_decode_reserved_expansion = 2;
}
message HttpRule {
  string selector = 1;
  oneof pattern {
    string get = 2;
    string put = 3;
    string post = 4;
    string delete = 5;
    string patch = 6;
    CustomHttpPattern custom = 8;
  }
  string body = 7;
  string response_body = 12;
  repeated HttpRule additional_bindings = 11;
}
message CustomHttpPattern {
  string kind = 1;
  string path = 2;
}
`;

const ANNOTATIONS = `${HEADER}
import "google/api/http.proto";
import "google/protobuf/descriptor.proto";
extend google.protobuf.MethodOptions { HttpRule http = 72295728; }
`;

export const GOOGLE_API: Readonly<Record<string, string>> = {
    'google/api/annotations.proto': ANNOTATIONS,
    'google/api/http.proto': HTTP,
};
