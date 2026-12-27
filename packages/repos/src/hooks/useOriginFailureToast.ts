import { useFailureToast } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { originFailureStore } from '../lib/origin-failure-store.js';

/** Says once why an origin did not open, from wherever the switch was asked. */
export function useOriginFailureToast(): void {
    const code = useStore(originFailureStore, (state) => state.code);
    const notifyFailure = useFailureToast();

    useEffect(() => {
        if (code !== null) {
            notifyFailure(code);
            originFailureStore.setState({ code: null });
        }
    }, [code, notifyFailure]);
}
