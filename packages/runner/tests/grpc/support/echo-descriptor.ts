/** The descriptor of the echo service, written by hand in the wire format of protobuf. */

function field(no: number, value: string | number[]): number[] {
    const bytes = typeof value === 'string' ? [...Buffer.from(value)] : value;

    // Every length here fits in one byte.
    return [no * 8 + 2, bytes.length, ...bytes];
}

function number(no: number, value: number): number[] {
    return [no * 8, value];
}

const TEXT = 9;

function member(name: string, at: number, type: number): number[] {
    return field(2, [...field(1, name), ...number(3, at), ...number(4, 1), ...number(5, type)]);
}

const MESSAGE = [...field(1, 'Msg'), ...member('text', 1, TEXT)];

const UNARY = [...field(1, 'Unary'), ...field(2, '.t.Msg'), ...field(3, '.t.Msg')];

const ECHO = Buffer.from([
    ...field(1, 'echo.proto'),
    ...field(2, 't'),
    ...field(4, MESSAGE),
    ...field(6, [...field(1, 'Echo'), ...field(2, UNARY)]),
    ...field(12, 'proto3'),
]);

/** What reflection answers with the file that declares a symbol, and for one it lacks. */
export const FOUND = Buffer.from(field(4, field(1, [...ECHO])));
export const LACKING = Buffer.from(field(7, [...number(1, 5), ...field(2, 'not found')]));
/** PERMISSION_DENIED: a server that has the symbol and will not describe it. */
export const DENIED = Buffer.from(field(7, [...number(1, 7), ...field(2, 'not for you')]));
