import type { useMessages } from '@mandor/i18n';
import type { ImportProblem } from '@mandor/ipc';
import type { WorkspaceKind } from '@mandor/schema';

type Words = ReturnType<typeof useMessages<'import'>>;

/** The names the apps go by, which no language translates. */
const APP_NAMES: Readonly<Record<WorkspaceKind, string>> = {
    async: 'Mandor Realtime',
    sync: 'Mandor Request',
};

/**
 * Why a document did not get in, in the language of the window. Each code is a message of its
 * own: a new one with no words does not compile.
 */
export function problemWords(words: Words, problem: ImportProblem): string {
    return words(`problem.${problem.code}`, {
        app: 'app' in problem ? APP_NAMES[problem.app] : '',
        format: 'format' in problem ? problem.format : '',
        limit: 'limit' in problem ? problem.limit : 0,
        line: 'line' in problem ? problem.line : 0,
        syntax: 'syntax' in problem ? problem.syntax.toUpperCase() : '',
    });
}

/** What main adds about a failure, for who wants to know more: never part of the row. */
export function problemDetail(problem: ImportProblem | null): string | undefined {
    return problem !== null && 'detail' in problem ? problem.detail : undefined;
}
