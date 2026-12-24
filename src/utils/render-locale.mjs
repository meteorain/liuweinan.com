import { AsyncLocalStorage } from 'node:async_hooks';

const STORAGE_KEY = '__yuhangRenderLocale';

const getStorage = () => {
    if (!globalThis[STORAGE_KEY]) {
        globalThis[STORAGE_KEY] = new AsyncLocalStorage();
    }
    return globalThis[STORAGE_KEY];
};

export const runWithRenderLocale = (locale, fn) => getStorage().run(locale, fn);

export const getRenderLocale = (filePath = '') => {
    const stored = getStorage().getStore();
    if (stored) return stored;
    const path = String(filePath).replaceAll('\\', '/');
    if (path.includes('/posts-en/') || path.includes('posts-en/')) return 'en';
    return 'zh';
};

export const withLocalePrefix = (href, locale) => {
    if (locale !== 'en') return href;
    if (!href.startsWith('/') || href.startsWith('//')) return href;
    if (href === '/en' || href.startsWith('/en/')) return href;
    return href === '/' ? '/en/' : `/en${href}`;
};
