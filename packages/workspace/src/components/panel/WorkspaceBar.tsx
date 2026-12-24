import { useMessages } from '@mandor/i18n';
import { pageViewStore, setPageShape, setWorkspaceOrder } from '@mandor/shell';
import { PageBar, PageFilter, PageViewSwitch, Select } from '@mandor/ui';
import { useStore } from 'zustand';

type WorkspaceBarProps = {
    query: string;
    onQueryChange: (query: string) => void;
};

/** What narrows the list, what orders it and the shape it is seen in. */
export function WorkspaceBar({ query, onQueryChange }: WorkspaceBarProps) {
    const messages = useMessages('workspace');
    const shell = useMessages('shell');
    const shape = useStore(pageViewStore, (state) => state.shapes.workspaces);
    const order = useStore(pageViewStore, (state) => state.workspaceOrder);

    return (
        <PageBar>
            <PageFilter label={shell('pageFilter')} onValueChange={onQueryChange} value={query} />
            <Select
                className="h-control shrink-0"
                label={messages('sortLabel')}
                onValueChange={setWorkspaceOrder}
                options={[
                    { label: messages('sortRecent'), value: 'recent' },
                    { label: messages('sortName'), value: 'name' },
                ]}
                value={order}
            />
            <PageViewSwitch
                labels={{ list: shell('pageViewList'), grid: shell('pageViewGrid') }}
                onShapeChange={(next) => {
                    setPageShape('workspaces', next);
                }}
                shape={shape}
            />
        </PageBar>
    );
}
