export const ANY = '.google.protobuf.Any';

const WRAPPED = [
    'Double',
    'Float',
    'Int64',
    'UInt64',
    'Int32',
    'UInt32',
    'Bool',
    'String',
    'Bytes',
];

/** A closed list: `google.protobuf.EnumValue` ends the same and is a message like any other. */
const WRAPPERS: ReadonlySet<string> = new Set(
    WRAPPED.map((scalar) => `.google.protobuf.${scalar}Value`),
);

const OWN_FORM: ReadonlySet<string> = new Set([
    ANY,
    '.google.protobuf.Timestamp',
    '.google.protobuf.Duration',
    '.google.protobuf.FieldMask',
    '.google.protobuf.Struct',
    '.google.protobuf.Value',
    '.google.protobuf.ListValue',
]);

/** A message the proto3 mapping writes as the one scalar it holds. */
export function isWrapper(fullName: string): boolean {
    return WRAPPERS.has(fullName);
}

/** Whether the proto3 mapping writes this message as something other than its fields. */
export function isSpecialJson(fullName: string): boolean {
    return OWN_FORM.has(fullName) || isWrapper(fullName);
}
