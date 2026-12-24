import { getCollection } from 'astro:content';
import { getPermalinks } from '../plugins/wiki-link/getPermalinks.ts';
import { getLocalePath, type Locale } from './locale';
import { localizePath } from './locale-html';

const loadFsPermalinks = (): string[] => {
    try {
        return getPermalinks('src/content/');
    } catch {
        return [];
    }
};

let permalinks = loadFsPermalinks();
let permalinksReady: Promise<void> | null = null;

const permalinkFromId = (prefix: string, id: string): string =>
    `${prefix}/${id}`.replace(/\/index$/i, '').replace(/\/+/g, '/');

export const ensureWikiPermalinks = async (): Promise<void> => {
    if (!permalinksReady) {
        permalinksReady = (async () => {
            try {
                const [posts, postsEn, docs, whois] = await Promise.all([
                    getCollection('posts'),
                    getCollection('posts-en'),
                    getCollection('docs'),
                    getCollection('whois'),
                ]);
                permalinks = [
                    ...posts.map((entry) => permalinkFromId('posts', entry.id)),
                    ...postsEn.map((entry) => permalinkFromId('posts-en', entry.id)),
                    ...docs.map((entry) => permalinkFromId('docs', entry.id)),
                    ...whois.map((entry) => permalinkFromId('whois', entry.id)),
                ];
            } catch {
                if (permalinks.length === 0) permalinks = loadFsPermalinks();
            }
        })();
    }
    await permalinksReady;
};

const toHref = (permalink: string): string => {
    let href = permalink.replaceAll('src/content/', '/');
    href = href.replace(/^\/?posts-en\//, '/posts/');
    if (!href.startsWith('/')) href = `/${href}`;
    if (!href.endsWith('/')) href += '/';
    return href;
};

const mapOutsideCode = (markdown: string, transform: (chunk: string) => string): string => {
    const parts = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
    return parts.map((part, index) => (index % 2 === 1 ? part : transform(part))).join('');
};

export const resolveWikiTarget = (target: string, locale: Locale): string | null => {
    const slug = target.trim().replace(/\.mdx?$/i, '').replace(/\/index$/i, '');
    if (!slug) return null;

    const candidates = permalinks.filter((entry) => entry === slug || entry.endsWith(`/${slug}`) || entry.endsWith(slug));
    const preferred = locale === 'en'
        ? candidates.find((entry) => entry.includes('posts-en/')) ?? candidates.find((entry) => !entry.includes('posts-en/'))
        : candidates.find((entry) => !entry.includes('posts-en/')) ?? candidates[0];

    if (!preferred) return null;
    return getLocalePath(locale, toHref(preferred));
};

const replaceWikiLinksInText = (markdown: string, locale: Locale): string => {
    const withExternalWiki = markdown.replace(
        /\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]\(([^)\s]+)\)/g,
        (_match, target: string, alias: string | undefined, url: string) => {
            const label = (alias ?? target).trim();
            return `[${label}](${url})`;
        },
    );

    return withExternalWiki.replace(
        /\[\[([^\]|#]+)(#[^\]|]+)?(?:\|([^\]]+))?\]\]/g,
        (_match, target: string, heading = '', alias?: string) => {
            const href = resolveWikiTarget(target, locale);
            const label = (alias ?? target).trim();
            if (!href) return label;
            return `[${label}](${href}${heading ?? ''})`;
        },
    );
};

export const replaceWikiLinks = (markdown: string, locale: Locale): string =>
    mapOutsideCode(markdown, (chunk) => replaceWikiLinksInText(chunk, locale));

export const localizeMarkdownLinks = (markdown: string, locale: Locale): string =>
    mapOutsideCode(markdown, (chunk) =>
        chunk.replace(/(!?\[[^\]]*]\()(\/[^)\s]+)(\))/g, (_match, start: string, href: string, end: string) => {
            const hashIndex = href.indexOf('#');
            const path = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
            const hash = hashIndex >= 0 ? href.slice(hashIndex) : '';
            return `${start}${localizePath(locale, path)}${hash}${end}`;
        }),
    );

export const prepareMarkdownBody = (markdown: string, locale: Locale): string =>
    localizeMarkdownLinks(replaceWikiLinks(markdown, locale), locale);
