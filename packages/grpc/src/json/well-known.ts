const SPECIAL =
    /^\.google\.protobuf\.(Any|Timestamp|Duration|FieldMask|Struct|Value|ListValue|\w+Value)$/;

export const ANY = '.google.protobuf.Any';

/** Whether the proto3 mapping writes this message as something other than its fields. */
export function isSpecialJson(fullName: string): boolean {
    return SPECIAL.test(fullName) && fullName !== '.google.protobuf.EnumValue';
}
