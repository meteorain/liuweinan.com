import type { Locale } from './locale';

const SKIP_LOCALIZE =
    /^\/(?:en(?:\/|$)|@|node_modules(?:\/|$)|src(?:\/|$)|assets(?:\/|$)|_astro(?:\/|$)|_image(?:\/|$)|favicon\.ico$)/;

export const localizePath = (locale: Locale | string, path: string): string => {
    if (locale !== 'en') return path;
    if (!path.startsWith('/') || path.startsWith('//')) return path;
    if (path === '/en' || path.startsWith('/en/')) return path;
    if (SKIP_LOCALIZE.test(path)) return path;
    return path === '/' ? '/en/' : `/en${path}`;
};

export const localizeHtml = (html: string, locale: Locale | string): string => {
    if (locale !== 'en') return html;
    return html.replace(
        /\b(href|src|action|poster)=("|')(\/[^"']*)\2/gi,
        (_match, attr: string, quote: string, value: string) =>
            `${attr}=${quote}${localizePath(locale, value)}${quote}`,
    );
};
