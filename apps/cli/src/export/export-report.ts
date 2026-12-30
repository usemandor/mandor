import {
    missingModelsOf,
    missingResponsesOf,
    type AbsentModel,
    workspaceOutline,
    type InteropFormat,
    type OutlineNode,
    type WorkspaceData,
} from '@mandor/interop-core';

import { markedName, markedPath } from '../address/marked-name.js';

/** How many names one reason lists before it only counts the rest: whoever reads pays for each. */
export const NAMES_PER_REASON = 20;

type LeftOut = { why: string; names: string[]; more?: number };

/** A model the document points at and does not have, with what calls it by name. */
type Missing = { name: string; calledBy: string[]; more?: number };

/** What of the workspace an exported document holds, and what did not fit in its format. */
export type ExportReport = {
    /** The requests, or the messages and operations, the document carries. */
    operations: number;
    /** What did not leave at all, by reason. */
    notWritten: LeftOut[];
    /** What left without a part, or written another way, by reason. */
    partly: LeftOut[];
    /** The calls to models nobody has: the document points at them. Absent when there are none. */
    missingModels?: Missing[];
    /** The shared responses nobody has, with no example where called. Absent when there are none. */
    missingResponses?: Missing[];
};

type Placed = { node: OutlineNode; name: string; inCollection: boolean };

/** Every node of the outline with the name that finds it: its labels from the top down. */
function placedNodes(nodes: readonly OutlineNode[], above = '', inCollection = false): Placed[] {
    return nodes.flatMap((node) => {
        const label = node.label === '' ? 'workspace settings' : node.label;
        const marked = markedName(label, node.mark);
        const name = above === '' ? marked : `${above}/${marked}`;
        const inside = inCollection || node.kind === 'collection';

        return [{ node, name, inCollection: inside }, ...placedNodes(node.children, name, inside)];
    });
}

function byReason(entries: readonly { why: string; name: string }[]): LeftOut[] {
    const reasons = Map.groupBy(entries, ({ why }) => why);

    return [...reasons].map(([why, found]) => {
        const names = found.slice(0, NAMES_PER_REASON).map(({ name }) => name);
        const more = found.length - names.length;

        return more > 0 ? { why, names, more } : { why, names };
    });
}

function missing({ name, callers }: AbsentModel): Missing {
    const all = callers.map(({ path, mark, model, response }) => {
        const kind = [model && 'model ', response && 'response '].find(Boolean) ?? '';

        return `${kind}${markedPath(path, mark)}`;
    });
    const calledBy = all.slice(0, NAMES_PER_REASON);
    const more = all.length - calledBy.length;

    return more > 0 ? { name, calledBy, more } : { name, calledBy };
}

function isItem({ node, inCollection }: Placed): boolean {
    return inCollection && node.kind !== 'collection' && node.kind !== 'folder';
}

/** Reads the report off the same outline the export dialog of the app shows. */
export function exportReport(data: WorkspaceData, format: InteropFormat): ExportReport {
    const outline = workspaceOutline(data, format.unwritten, format.unkept);
    const placed = placedNodes(outline);
    const missingModels = missingModelsOf(data, format.unkept, outline).map(missing);
    const missingResponses = missingResponsesOf(data, outline).map(missing);
    const barred = placed.flatMap(({ node, name }) =>
        node.reason === undefined || node.reason === '' ? [] : [{ why: node.reason, name }],
    );
    const partly = placed.flatMap(({ node, name }) =>
        node.reason === undefined ? (node.unkept ?? []).map((why) => ({ why, name })) : [],
    );

    return {
        operations: placed.filter((each) => isItem(each) && each.node.reason === undefined).length,
        notWritten: byReason(barred),
        partly: byReason(partly),
        ...(missingModels.length === 0 ? {} : { missingModels }),
        ...(missingResponses.length === 0 ? {} : { missingResponses }),
    };
}
