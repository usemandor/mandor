import type { ElectronApplication, Page } from '@playwright/test';

export type BurstCost = {
    writing: number;
    first: number;
    after: number;
    stall: number;
    cpu: number;
};

export function measureBurst(burst: {
    app: ElectronApplication;
    page: Page;
    count: number;
    write: (at: number) => Promise<unknown>;
    first: () => Promise<unknown>;
    all: () => Promise<unknown>;
}): Promise<BurstCost>;

export function burstLine(label: string, count: number, cost: BurstCost): string;
