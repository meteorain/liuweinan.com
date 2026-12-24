import { getCollection, type CollectionEntry } from 'astro:content';
import { getShortUrl } from '../services/api';
import { getLocalePath, type Locale } from './locale';
import { getPostsCollectionName } from './content';

const SHORT_SLUG = /^[A-Za-z0-9_-]{2,64}$/;

export const isShortSlug = (value: string): boolean => SHORT_SLUG.test(value);

type PostEntry = CollectionEntry<'posts'> | CollectionEntry<'posts-en'>;

const shortIndex = new Map<string, Promise<Map<string, PostEntry>>>();

const getShortIndex = (locale: Locale): Promise<Map<string, PostEntry>> => {
    const cached = shortIndex.get(locale);
    if (cached) return cached;

    const pending = getCollection(getPostsCollectionName(locale)).then((entries) => {
        const index = new Map<string, PostEntry>();
        for (const entry of entries) {
            if (entry.data.id) index.set(entry.data.id, entry);
        }
        return index;
    });
    shortIndex.set(locale, pending);
    return pending;
};

const findPostByShortId = async (
    locale: Locale,
    shortId: string,
): Promise<PostEntry | undefined> => (await getShortIndex(locale)).get(shortId);

export const resolvePostShortPath = async (
    locale: Locale,
    slug: string,
): Promise<string | null> => {
    if (!slug.startsWith('b') || slug.length < 3) return null;
    const shortId = slug.slice(1);
    const preferred = await findPostByShortId(locale, shortId);
    const fallback = preferred ?? await findPostByShortId(locale === 'en' ? 'zh' : 'en', shortId);
    if (!fallback) return null;
    return getLocalePath(locale, `/posts/${fallback.id}/`);
};

export const resolveShortTarget = async (
    locale: Locale,
    slug: string,
): Promise<string | null> => {
    if (!isShortSlug(slug)) return null;

    const postPath = await resolvePostShortPath(locale, slug);
    if (postPath) return postPath;

    try {
        return await getShortUrl(slug);
    } catch {
        return null;
    }
};

export const expandShortUrlsInHtml = async (html: string, locale: Locale): Promise<string> => {
    const matches = [...html.matchAll(/https?:\/\/yuhang\.ch\/(b[A-Za-z0-9_-]{2,63})\/?/g)];
    if (matches.length === 0) return html;

    let output = html;
    const seen = new Set<string>();
    for (const match of matches) {
        const slug = match[1];
        if (seen.has(slug)) continue;
        seen.add(slug);
        const target = await resolvePostShortPath(locale, slug);
        if (!target) continue;
        const absolute = target.startsWith('http') ? target : `https://yuhang.ch${target}`;
        output = output.replaceAll(match[0], absolute);
    }
    return output;
};
