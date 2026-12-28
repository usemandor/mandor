/** A node of a schema that says something by keyword. */
export type SchemaNode = Readonly<Record<string, unknown>>;

export function isSchemaNode(value: unknown): value is SchemaNode {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What a node takes once its list and its «or null» are taken off. */
export type SchemaShape = {
    list: boolean;
    nullable: boolean;
    /** The alternatives it may be, `null` left out. */
    members: readonly unknown[];
};

const UNIONS = ['oneOf', 'anyOf'] as const;

/** What says something of a node besides its alternatives. */
const OWN_WORDS = ['$ref', 'type', 'enum', 'properties'] as const;

export function unionMembers(node: SchemaNode): unknown[] {
    return UNIONS.flatMap((key): unknown[] => {
        const listed: unknown = node[key];

        return Array.isArray(listed) ? listed : [];
    });
}

function isNull(node: unknown): boolean {
    return isSchemaNode(node) && node['type'] === 'null';
}

function isOnlyUnion(node: SchemaNode): boolean {
    return OWN_WORDS.every((key) => node[key] === undefined) && unionMembers(node).length > 0;
}

function unionShape(node: SchemaNode): SchemaShape {
    const members = unionMembers(node);
    const rest = members.filter((member) => !isNull(member));
    const nullable = rest.length < members.length;

    if (rest.length !== 1) {
        return { list: false, nullable, members: rest };
    }

    const only = schemaShape(rest[0]);

    return { ...only, nullable: only.nullable || nullable };
}

function listShape(node: SchemaNode): SchemaShape | undefined {
    const items = node['items'];

    if (node['$ref'] !== undefined || !isSchemaNode(items)) {
        return undefined;
    }

    const inner = schemaShape(items);
    const declared = node['type'];
    const orNull = Array.isArray(declared) && declared.includes('null');

    return { list: true, nullable: inner.nullable || orNull, members: inner.members };
}

/** Takes off the list and the «or null» around a node: a list of lists reads as a list. */
export function schemaShape(node: unknown): SchemaShape {
    const plain = { list: false, nullable: false, members: [node] };

    if (!isSchemaNode(node)) {
        return plain;
    }

    if (isOnlyUnion(node)) {
        return unionShape(node);
    }

    return listShape(node) ?? plain;
}
