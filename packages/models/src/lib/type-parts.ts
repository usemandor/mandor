import { called, type SchemaBook, type WrittenNode } from './schema-calls.js';
import type { SchemaShape } from './schema-shape.js';
import { typeWords } from './type-words.js';

/** One of the things a field may take: a model to open, one that is not there, or plain words. */
export type TypePart = { said: 'model' | 'missing' | 'word'; text: string };

function partOf(member: WrittenNode, book: SchemaBook): TypePart {
    const call = called(member, book);

    if (call?.byName !== true) {
        return { said: 'word', text: typeWords(member.node) };
    }

    const missing = call.to === undefined && book.complete;

    return { said: missing ? 'missing' : 'model', text: call.name };
}

/** What a field takes, one part for each alternative and `null` last. */
export function typeParts(shape: SchemaShape, field: WrittenNode, book: SchemaBook): TypePart[] {
    const parts = shape.members.map((node) => partOf({ ...field, node }, book));
    const orNull: TypePart[] = shape.nullable ? [{ said: 'word', text: 'null' }] : [];
    const told = [...parts, ...orNull].filter((part) => part.text !== '');

    return [...new Map(told.map((part) => [`${part.said} ${part.text}`, part])).values()];
}
