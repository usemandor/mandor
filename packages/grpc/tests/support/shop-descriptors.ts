import descriptor from 'protobufjs/ext/descriptor.js';

/** Field types of `FieldDescriptorProto`. */
const INT64 = 3;
const INT32 = 5;
const STRING = 9;
const MESSAGE = 11;
const BYTES = 12;
const ENUM = 14;

type Extra = {
    repeated?: boolean;
    oneofIndex?: number;
    proto3Optional?: boolean;
};

/** A field as `protoc` writes it; a text `type` is the full name of a message or an enum. */
function field(name: string, number: number, type: number | string, extra: Extra = {}) {
    const { repeated, ...rest } = extra;
    const jsonName = name.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());
    const named = typeof type === 'string';
    const kind = named ? { type: MESSAGE, typeName: type } : { type };

    return { name, number, jsonName, label: repeated === true ? 3 : 1, ...kind, ...rest };
}

type ProtoFile = {
    name: string;
    package: string;
    dependency?: string[];
    enumType?: object[];
    messageType: object[];
    service?: { name: string; method: object[] }[];
};

const TIMESTAMP = {
    name: 'google/protobuf/timestamp.proto',
    package: 'google.protobuf',
    messageType: [
        { name: 'Timestamp', field: [field('seconds', 1, INT64), field('nanos', 2, INT32)] },
    ],
};

const ANY = {
    name: 'google/protobuf/any.proto',
    package: 'google.protobuf',
    messageType: [{ name: 'Any', field: [field('type_url', 1, STRING), field('value', 2, BYTES)] }],
};

const WRAPPERS = {
    name: 'google/protobuf/wrappers.proto',
    package: 'google.protobuf',
    messageType: [{ name: 'StringValue', field: [field('value', 1, STRING)] }],
};

const MONEY = {
    name: 'money.proto',
    package: 'shop.money',
    messageType: [
        { name: 'Money', field: [field('currency', 1, STRING), field('units', 2, INT64)] },
    ],
};

const ITEM = {
    name: 'Item',
    field: [
        field('item_id', 1, STRING),
        field('price', 2, '.shop.money.Money'),
        field('added_at', 3, '.google.protobuf.Timestamp'),
        field('stock', 4, '.shop.Item.StockEntry', { repeated: true }),
        field('code', 5, STRING, { oneofIndex: 0 }),
        field('number', 6, INT32, { oneofIndex: 0 }),
        { ...field('kind', 7, '.shop.Kind'), type: ENUM },
        field('rank', 8, INT32, { oneofIndex: 1, proto3Optional: true }),
        field('extra', 9, '.google.protobuf.Any'),
        field('note', 10, '.google.protobuf.StringValue'),
        field('parent', 11, '.shop.Item'),
    ],
    nestedType: [
        {
            name: 'StockEntry',
            field: [field('key', 1, STRING), field('value', 2, INT32)],
            options: { mapEntry: true },
        },
    ],
    oneofDecl: [{ name: 'pick' }, { name: '_rank' }],
};

const SHOP = {
    name: 'shop.proto',
    package: 'shop',
    dependency: [MONEY.name, TIMESTAMP.name, ANY.name, WRAPPERS.name],
    enumType: [
        {
            name: 'Kind',
            value: [
                { name: 'KIND_NONE', number: 0 },
                { name: 'KIND_BOOK', number: 1 },
            ],
        },
    ],
    messageType: [ITEM],
    service: [
        {
            name: 'Shop',
            method: [
                { name: 'Get', inputType: '.shop.Item', outputType: '.shop.Item' },
                {
                    name: 'Watch',
                    inputType: '.shop.Item',
                    outputType: '.shop.Item',
                    serverStreaming: true,
                },
            ],
        },
        // Declared and not served.
        { name: 'Hidden', method: [] },
    ],
};

export type ShopFile = {
    name: string;
    dependency: readonly string[];
    services: readonly string[];
    bytes: Uint8Array;
};

const FILES: readonly ProtoFile[] = [SHOP, MONEY, TIMESTAMP, ANY, WRAPPERS];

/** The files of a small service, as the server of one would hold them. */
export const SHOP_FILES: readonly ShopFile[] = FILES.map((file) => ({
    name: file.name,
    dependency: file.dependency ?? [],
    services: (file.service ?? []).map(({ name }) => `${file.package}.${name}`),
    bytes: descriptor.FileDescriptorProto.encode(
        descriptor.FileDescriptorProto.fromObject({ syntax: 'proto3', ...file }),
    ).finish(),
}));
