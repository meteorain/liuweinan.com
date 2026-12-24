import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel'
import { cacheVercel } from '@astrojs/vercel/cache'
import { fileURLToPath } from 'node:url'
import { unified } from '@astrojs/markdown-remark'

import UnoCSS from '@unocss/astro'
import remarkWikiLink from "./src/plugins/wiki-link/index.ts";
import { getPermalinks } from "./src/plugins/wiki-link/getPermalinks.ts";
import yaml from '@rollup/plugin-yaml'
import expressiveCode from 'astro-expressive-code'

/**
 * Route-cache rules for public, content-collection pages.
 * `/en/*` duplicates are required: CDN cache matching runs on the
 * original pathname before locale middleware rewrites to the unprefixed route.
 * Deliberately omitted (auth / mutations): studio, actions.
 */
const publicCacheRules = {
    '/': { maxAge: 300, swr: 3600, tags: ['home', 'posts'] },
    '/posts/[...slug]': { maxAge: 3600, swr: 86400, tags: ['posts'] },
    '/docs': { maxAge: 3600, swr: 86400, tags: ['docs'] },
    '/docs/[...slug]': { maxAge: 3600, swr: 86400, tags: ['docs'] },
    '/tags/[tag]': { maxAge: 300, swr: 3600, tags: ['posts', 'tags'] },
    '/categories/[category]': { maxAge: 300, swr: 3600, tags: ['posts', 'categories'] },
    '/whois': { maxAge: 3600, swr: 86400, tags: ['whois'] },
    '/raw/posts/[...slug]': { maxAge: 300, swr: 3600, tags: ['posts', 'raw'] },
    '/rss.xml': { maxAge: 300, swr: 3600, tags: ['posts', 'rss'] },
    '/gallery': { maxAge: 3600, swr: 86400, tags: ['gallery'] },
    '/moments': { maxAge: 60, swr: 300, tags: ['moments'] },
    '/moments/[id]': { maxAge: 60, swr: 300, tags: ['moments'] },
    '/moments/p/[page]': { maxAge: 60, swr: 300, tags: ['moments'] },
    '/reviews': { maxAge: 60, swr: 300, tags: ['reviews'] },
    '/reviews/p/[page]': { maxAge: 60, swr: 300, tags: ['reviews'] },
    '/places': { maxAge: 120, swr: 600, tags: ['places'] },
    '/footprint': { maxAge: 120, swr: 600, tags: ['places'] },
}

/** Mirror each rule under `/en…` for manual i18n URLs. */
function withEnLocale(rules) {
    /** @type {Record<string, (typeof rules)[string]>} */
    const out = { ...rules }
    for (const [pattern, rule] of Object.entries(rules)) {
        out[pattern === '/' ? '/en' : `/en${pattern}`] = rule
    }
    return out
}

// import nightOwlDark from './src/styles/expressive-code/night-owl-dark.json'
// import nightOwlLight from './src/styles/expressive-code/night-owl-light.json'

import { remarkModifiedTime } from './src/plugins/remark-modified-time.mjs'
import remarkDirective from 'remark-directive'
// rehype-figure
import { RDBilibiliPlugin } from "./src/plugins/remark-directive.mjs";
import { InternalLinkPlugin } from "./src/plugins/remark-internal-link.mjs";
import { remarkWikiLinkLocale } from "./src/plugins/remark-wiki-link-locale.mjs";
import remarkObsidianCallout from './src/plugins/callout/index.js'
import mdx from "@astrojs/mdx";
import remarkFigureCaption from "@microflash/remark-figure-caption";

/** Ensure Vercel sends /en/* to SSR so manual i18n middleware can rewrite. */
function vercelEnLocaleRoutes() {
    return {
        name: 'vercel-en-locale-routes',
        hooks: {
            'astro:build:done': async () => {
                const { patchVercelEnRoutes } = await import('./scripts/patch-vercel-en-routes.mjs');
                patchVercelEnRoutes();
            },
        },
    };
}

// https://astro.build/config
export default defineConfig({
    vite: {
        plugins: [yaml()],
        resolve: {
            alias: {
                picomatch: fileURLToPath(new URL('./src/shims/picomatch.mjs', import.meta.url)),
            },
        },
    },
    compressHTML: true,
    env: {
        validateSecrets: true,
        schema: {
            API_URL: envField.string({ context: "server", access: "public" }),
            API_JWT_PRIVATE_KEY: envField.string({ context: "server", access: "secret" }),
            STUDIO_SECRET: envField.string({ context: "server", access: "secret" }),
            MAPBOX_TOKEN: envField.string({ context: "client", access: "public" }),
            AMAP_KEY: envField.string({ context: "server", access: "secret" }),
        }
    },
    i18n: {
        locales: ['zh', 'en'],
        defaultLocale: 'zh',
        routing: 'manual',
    },
    prefetch: {
        prefetchAll: false,
        defaultStrategy: 'hover',
    },
    site: 'https://yuhang.ch',
    scopedStyleStrategy: 'where',
    trailingSlash: 'always',
    build: {
        format: 'directory',
        assets: 'assets',
    },
    markdown: {
        processor: unified({
            remarkRehype: {
                footnoteLabel: ' '
            },
            remarkPlugins: [
                remarkModifiedTime, // Run first to set lastModified before other plugins
                remarkDirective,
                remarkFigureCaption,
                // RDNotePlugin,
                [
                    remarkObsidianCallout,
                    {
                        blockquoteClass: 'callout',
                        titleTextTagName: "span",
                        iconTagName: "span",
                        // ...
                    },
                ],
                RDBilibiliPlugin,
                InternalLinkPlugin,
                [remarkWikiLink, {
                    permalinks: getPermalinks("src/content/"),
                    pathFormat: "obsidian-short",
                    hrefTemplate: (permalink) => {
                        let href = permalink.replaceAll("src/content/", "/");
                        href = href.replace(/^\/?posts-en\//, "/posts/");
                        if (!href.startsWith("/")) href = "/" + href;
                        if (!href.endsWith("/")) href += "/";
                        return href;
                    }
                }],
                remarkWikiLinkLocale,
            ],
        }),
        syntaxHighlight: false,
    },

    integrations: [
        vercelEnLocaleRoutes(),
        UnoCSS(),
        expressiveCode({
            themes: ['dracula-soft', 'snazzy-light'],
            themeCssSelector: (theme) => {
                return '.' + theme.type
            }
        }),
        mdx({
            extendMarkdownConfig: true, // Ensure MDX inherits markdown config including remark plugins
        }),
    ],
    output: 'server',
    adapter: vercel({
        // functionPerRoute: false
    }),
    cache: {
        provider: cacheVercel(),
    },
    routeRules: withEnLocale(publicCacheRules),
});
