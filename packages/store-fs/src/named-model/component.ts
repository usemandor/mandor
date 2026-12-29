import { modelFileName, responseFileName } from '@mandor/schema';

/** What the tree of models files by name: a model or a shared response. */
export type ComponentKind = 'model' | 'response';

export type Component = { kind: ComponentKind; name: string };

const FILE_NAMES: Record<ComponentKind, (name: string) => string> = {
    model: modelFileName,
    response: responseFileName,
};

export function componentFileName({ kind, name }: Component): string {
    return FILE_NAMES[kind](name);
}
