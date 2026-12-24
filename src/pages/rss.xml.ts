import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import MarkdownIt from 'markdown-it';
import zh from '../locales/zh.yml';
import en from '../locales/en.yml';
import { getLocalePath, type Locale } from '../utils/locale';
import { expandShortUrlsInHtml } from '../utils/shorts';
import { ensureWikiPermalinks, prepareMarkdownBody } from '../utils/wiki-links';

export const prerender = false;

const parser = new MarkdownIt({ html: false, linkify: true });
const rssMemory = new Map<Locale, { expiresAt: number; xml: string; contentType: string }>();
const RSS_TTL_MS = 60_000;

function absolutizeHtml(html: string, locale: Locale): string {
    const origin = 'https://yuhang.ch';
    return html.replace(/(href|src)="(\/\/?[^"]*)"/g, (_match, attr: string, value: string) => {
        if (value.startsWith('//')) return `${attr}="https:${value}"`;
        const localized = value.startsWith('/en/') || value === '/en' || locale !== 'en'
            ? value
            : value === '/'
              ? '/en/'
              : `/en${value}`;
        return `${attr}="${origin}${localized}"`;
    });
}

async function renderRss(locale: Locale): Promise<{ xml: string; contentType: string }> {
    const collectionName = locale === 'en' ? 'posts-en' : 'posts';
    const messages = locale === 'en' ? en : zh;
    await ensureWikiPermalinks();
    const blog = await getCollection(
        collectionName,
        (entry) => Boolean(entry.data.title && !entry.data.isDraft && entry.data.pubDate),
    );
    const posts = await Promise.all(
        blog
            .sort((a, b) => Number(b.data.pubDate) - Number(a.data.pubDate))
            .map(async (post) => {
                const markdown = prepareMarkdownBody(post.body ?? '', locale);
                const html = absolutizeHtml(parser.render(markdown), locale);
                return {
                    ...post.data,
                    link: getLocalePath(locale, `/posts/${post.id}/`),
                    pubDate: post.data.pubDate,
                    content: await expandShortUrlsInHtml(html, locale),
                };
            }),
    );

    const response = await rss({
        title: messages.layout.title,
        description: messages.layout.description,
        site: 'https://yuhang.ch',
        items: posts,
    });
    return {
        xml: await response.text(),
        contentType: response.headers.get('Content-Type') ?? 'application/xml',
    };
}

export const GET: APIRoute = async ({ locals }) => {
    const locale: Locale = locals.locale;
    const cached = rssMemory.get(locale);
    if (cached && cached.expiresAt > Date.now()) {
        return new Response(cached.xml, {
            headers: { 'Content-Type': cached.contentType },
        });
    }

    const rendered = await renderRss(locale);
    rssMemory.set(locale, {
        ...rendered,
        expiresAt: Date.now() + RSS_TTL_MS,
    });
    return new Response(rendered.xml, {
        headers: { 'Content-Type': rendered.contentType },
    });
};
