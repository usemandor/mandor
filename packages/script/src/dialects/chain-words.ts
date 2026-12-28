import type { AnyNode, CallExpression, MemberExpression } from 'acorn';

/** The call `named` is the callee of, or none. */
export function callOf(named: AnyNode, holder: AnyNode | undefined): CallExpression | undefined {
    if (holder?.type !== 'CallExpression' || holder.callee !== named) {
        return undefined;
    }

    return holder;
}

/** The name a member reads, or none when only running the script would tell. */
export function wordOf({ computed, property }: MemberExpression): string {
    if (!computed && property.type === 'Identifier') {
        return property.name;
    }

    return property.type === 'Literal' && typeof property.value === 'string' ? property.value : '';
}

/** The names read past the node at `at`, in order, through what each call on the way gives. */
export function wordsPast(ancestors: readonly AnyNode[], at: number, inner: AnyNode): string[] {
    const holder = ancestors[at - 1];
    const call = callOf(inner, holder);

    if (call !== undefined) {
        return wordsPast(ancestors, at - 1, call);
    }

    if (holder?.type !== 'MemberExpression' || holder.object !== inner) {
        return [];
    }

    return [wordOf(holder), ...wordsPast(ancestors, at - 1, holder)];
}
