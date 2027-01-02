import type { Contract, FieldSummary } from '@mandor/grpc';

type Schema = Record<string, unknown>;

/** Integers wider than a double travel as text, and every number is also accepted as one. */
const INTEGER: Schema = { type: ['integer', 'string'] };

const NUMBER: Schema = { type: ['number', 'string'] };

const TEXT: Schema = { type: 'string' };

const SCALAR_SCHEMAS: Readonly<Record<string, Schema>> = {
    string: TEXT,
    bytes: TEXT,
    bool: { type: 'boolean' },
    double: NUMBER,
    float: NUMBER,
    int32: INTEGER,
    uint32: INTEGER,
    sint32: INTEGER,
    fixed32: INTEGER,
    sfixed32: INTEGER,
    int64: INTEGER,
    uint64: INTEGER,
    sint64: INTEGER,
    fixed64: INTEGER,
    sfixed64: INTEGER,
};

/** The messages the proto3 mapping writes as something other than their fields. */
const WELL_KNOWN_SCHEMAS: Readonly<Record<string, Schema>> = {
    'google.protobuf.Any': { type: 'object' },
    'google.protobuf.Timestamp': { type: 'string', format: 'date-time' },
    'google.protobuf.Duration': TEXT,
    'google.protobuf.FieldMask': TEXT,
    'google.protobuf.Struct': { type: 'object' },
    'google.protobuf.Value': {},
    'google.protobuf.ListValue': { type: 'array' },
    'google.protobuf.NullValue': { type: 'null' },
    'google.protobuf.DoubleValue': NUMBER,
    'google.protobuf.FloatValue': NUMBER,
    'google.protobuf.Int64Value': INTEGER,
    'google.protobuf.UInt64Value': INTEGER,
    'google.protobuf.Int32Value': INTEGER,
    'google.protobuf.UInt32Value': INTEGER,
    'google.protobuf.BoolValue': { type: 'boolean' },
    'google.protobuf.StringValue': TEXT,
    'google.protobuf.BytesValue': TEXT,
};

/** An enum is written by name, and its number is accepted too. */
function enumSchema(values: readonly string[]): Schema {
    return { anyOf: [{ type: 'string', enum: [...values] }, { type: 'integer' }] };
}

function builtInSchema({ type, values }: FieldSummary): Schema | undefined {
    const known = WELL_KNOWN_SCHEMAS[type] ?? SCALAR_SCHEMAS[type];

    if (known !== undefined) {
        return known;
    }

    return values === null ? undefined : enumSchema(values);
}

function described(schema: Schema, comment: string | null): Schema {
    return comment === null ? schema : { ...schema, description: comment };
}

/** The other spelling a field is accepted by, as a pattern that passes whatever it holds. */
function aliasesOf(fields: readonly FieldSummary[]): Schema {
    const aliases = fields.filter((field) => field.protoName !== field.name);

    if (aliases.length === 0) {
        return {};
    }

    const names = aliases.map((field) => field.protoName).join('|');

    return { patternProperties: { [`^(${names})$`]: {} } };
}

class SchemaBook {
    readonly defs: Record<string, Schema> = {};

    constructor(private readonly contract: Contract) {}

    /** Writes a message once, with every message it reaches. */
    add(name: string): void {
        const pending = [name];

        for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
            this.write(next, pending);
        }
    }

    private write(name: string, pending: string[]): void {
        if (Object.hasOwn(this.defs, name) || Object.hasOwn(WELL_KNOWN_SCHEMAS, name)) {
            return;
        }

        const { fields, comment } = this.contract.describeMessage(name);
        const properties = fields.map((field) => [field.name, this.property(field, pending)]);
        const required = fields.filter((field) => field.required).map((field) => field.name);

        this.defs[name] = described(
            {
                type: 'object',
                properties: Object.fromEntries(properties) as Schema,
                additionalProperties: false,
                ...aliasesOf(fields),
                ...(required.length === 0 ? {} : { required }),
            },
            comment,
        );
    }

    private property(field: FieldSummary, pending: string[]): Schema {
        const one = builtInSchema(field) ?? this.reference(field.type, pending);

        if (field.mapKey !== null) {
            return described({ type: 'object', additionalProperties: one }, field.comment);
        }

        return described(field.repeated ? { type: 'array', items: one } : one, field.comment);
    }

    private reference(name: string, pending: string[]): Schema {
        pending.push(name);

        return { $ref: `#/$defs/${name}` };
    }
}

/**
 * The JSON Schema of the messages the methods of a contract take, one definition per message: what
 * the editor suggests from and underlines against. Sending is still judged by the contract.
 */
export function grpcMessageSchemas(
    contract: Contract,
    names: readonly string[],
): Record<string, Schema> {
    const book = new SchemaBook(contract);

    for (const name of names) {
        book.add(name);
    }

    return book.defs;
}
