import { act } from '@testing-library/react';

/** The `import()` of the module a component loaded apart is made of. */
type ModuleLoad = () => Promise<unknown>;

/**
 * The editor of GraphQL and its language service load apart, the first time something draws a
 * component that needs them. A test that draws one and ends before the load does leaves it
 * running into the next test of the worker, which fails for a load it never asked for: the run
 * fails the one that left it (`tools/vitest/hygiene.ts`), and it waits here, inside `act`, so the
 * update the load causes lands where the test can see it.
 */
export async function lazyLoaded(load: ModuleLoad): Promise<void> {
    await act(async () => {
        await load();
    });
}

/** The operation half of a GraphQL connection with no event open (`EventHalf`). */
export const GRAPHQL_OPERATION_HALF: ModuleLoad = () =>
    import('../../../src/renderer/features/connections/components/panel/GraphqlOperationHalf.js');

/** The row of the schema in the dialog of a GraphQL connection (`GraphqlSettingsRows`). */
export const GRAPHQL_SCHEMA_ROW: ModuleLoad = () =>
    import('../../../src/renderer/features/connections/components/dialog/GraphqlSchemaRow.js');

/** The sheet of an operation of the collection (`OperationItemKind`). */
export const OPERATION_SHEET: ModuleLoad = () =>
    import('../../../src/renderer/features/operations/components/sheet/OperationSheet.js');
