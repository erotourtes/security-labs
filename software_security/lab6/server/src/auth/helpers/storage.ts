import * as fs from 'node:fs/promises';
import { TokenResponse } from '../auth.controller';

class Storage<T = unknown> {
    private store: Partial<Record<string, T>> | null = null;

    constructor(private readonly prefix: string) { }

    async get(key: string): Promise<T | null> {
        const res = await this.getStore().then(store => store[key]);
        return res || null;
    }

    async update(key: string, updater: (value: T | null) => Promise<T> | T): Promise<void> {
        const store = await this.getStore();
        const value = store[key];
        const updated = await updater(value);
        await this.set(key, updated);
    }

    async clear(key: string): Promise<void> {
        await this.set(key, null);
    }

    private async set(key: string, value: T | null) {
        const store = await this.getStore();
        store[key] = value;
        await fs.writeFile(this.getFilePath(), JSON.stringify(store, null, 2), 'utf-8');
    }

    private async getStore() {
        if (!this.store) {
            const file = await fs.readFile(this.getFilePath(), 'utf-8').catch(() => '{}');
            const data = JSON.parse(file);
            this.store = data;
            return data;
        }
        return this.store;
    }

    private getFilePath() {
        return `${this.prefix}.json.ignore`;
    }
}

export type UserStorage = {
        refreshToken: string;
        user: Omit<TokenResponse, 'refresh_token'>;
}

export const getAuthStorage = (() => {
    let instance: Storage<UserStorage> | null = null;

    const get = () => {
        if (!instance) {
            instance = new Storage('auth_storage');
        }
        return instance;
    }

    return get;
})();

export const getRedirectStorage = (() => {
    let instance: Storage<{
        state: string;
    }> | null = null;

    const get = () => {
        if (!instance) {
            instance = new Storage('redirect_storage');
        }
        return instance;
    }

    return get;
})();
