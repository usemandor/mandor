import { contractOf } from '../contract-of.js';

export const ECHO = contractOf(`
service Echo {
  rpc Unary(Msg) returns (Msg);
  rpc Split(Msg) returns (stream Msg);
  rpc Join(stream Msg) returns (Msg);
  rpc Chat(stream Msg) returns (stream Msg);
}
message Msg { string text = 1; int32 times = 2; bytes blob = 3; }
`);

export type Msg = { text: string; times: number; blob: string };

export type EchoName = 'Unary' | 'Split' | 'Join' | 'Chat';

export function echoMethod(name: EchoName) {
    const method = ECHO.services[0]?.methods.find((candidate) => candidate.name === name);

    if (method === undefined) {
        throw new Error(`no method ${name}`);
    }

    return method;
}
