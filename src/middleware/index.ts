import { defineMiddleware, sequence } from 'astro:middleware';
import { getLocaleFromPath, stripLocaleFromPath } from '../utils/locale';
import { acceptsMarkdown } from '../utils/markdown/response';
import { renderMarkdownRequest } from '../utils/markdown/renderers';
import { isStudioAuthorized } from '../utils/studio-auth';
import { runWithRenderLocale } from '../utils/render-locale.mjs';
import { localizeHtml } from '../utils/locale-html';

const isStudioPath = (pathname: string): boolean => {
    const localPath = stripLocaleFromPath(pathname);
    return localPath === '/studio' || localPath.startsWith('/studio/');
};

const isActionsPath = (pathname: string): boolean => {
    const localPath = stripLocaleFromPath(pathname);
    return localPath === '/_actions' || localPath.startsWith('/_actions/');
};

const withNoStore = (response: Response): Response => {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
};

const applySecurityHeaders = (response: Response, url: URL): Response => {
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    if (url.protocol === 'https:') {
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    // Avoid advertising server tech; ignore if absent.
    headers.delete('X-Powered-By');
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
};

/** Keep Studio + Actions off the shared CDN cache (Basic auth / mutations). */
export const handleCachePolicy = defineMiddleware(async (context, next) => {
    const pathname = new URL(context.request.url).pathname;
    if (isStudioPath(pathname) || isActionsPath(pathname)) {
        context.cache.set(false);
        return withNoStore(await next());
    }
    return next();
});

export const handleStudioAuth = defineMiddleware(async (context, next) => {
    if (
        isStudioPath(new URL(context.request.url).pathname) &&
        !isStudioAuthorized(context.request)
    ) {
        return new Response('Unauthorized', {
            status: 401,
            headers: {
                'WWW-Authenticate': 'Basic realm="YH Visible Realm"',
                'Cache-Control': 'no-store',
            },
        });
    }
    return next();
});

const needsTrailingSlash = (pathname: string): boolean => {
    if (pathname === '/' || pathname.endsWith('/')) return false;
    // Site uses trailingSlash: 'always'; raw markdown URLs still end in .md/.mdx.
    if (/\.(md|mdx)$/i.test(pathname) && /(?:^|\/)raw\//.test(pathname)) return true;
    return !/\.[a-zA-Z0-9]+$/.test(pathname);
};

const localizeHtmlResponse = async (response: Response, locale: string): Promise<Response> => {
    if (locale !== 'en') return response;
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html')) return response;

    const html = localizeHtml(await response.text(), locale);
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    return new Response(html, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
};

export const handleLocale = defineMiddleware(async (context, next) => {
    const originalUrl = new URL(context.request.url);
    const originalPathname = originalUrl.pathname;
    const locale = getLocaleFromPath(originalPathname);

    context.locals.locale = locale;
    context.locals.originalPathname = originalPathname;
    context.locals.originalUrl = originalUrl;

    if (
        (context.request.method === 'GET' || context.request.method === 'HEAD') &&
        needsTrailingSlash(originalPathname)
    ) {
        const redirected = new URL(originalUrl);
        redirected.pathname = `${originalPathname}/`;
        return Response.redirect(redirected, 308);
    }

    return runWithRenderLocale(locale, async () => {
        let response: Response;
        if (locale === 'en') {
            const rewrittenUrl = new URL(originalUrl);
            rewrittenUrl.pathname = stripLocaleFromPath(originalPathname);
            response = await next(rewrittenUrl);
        } else {
            response = await next();
        }
        return localizeHtmlResponse(response, locale);
    });
});

export const handleMarkdownNegotiation = defineMiddleware(async (context, next) => {
    const pathname = context.url.pathname;
    const isExcluded =
        pathname.startsWith('/raw/') ||
        pathname.startsWith('/studio') ||
        pathname.endsWith('.xml') ||
        pathname.endsWith('.html') ||
        pathname === '/404';

    const negotiable = !context.isPrerendered && !isExcluded;

    if (negotiable && acceptsMarkdown(context.request)) {
        // Keep markdown off the shared HTML CDN entry for this URL.
        context.cache.set(false);
        const response = await renderMarkdownRequest(
            context.request,
            context.url,
            context.locals.locale,
        );
        if (response) return response;
    }

    const response = await next();
    if (!negotiable || context.request.method !== 'GET') return response;

    // HTML and markdown share the same path; vary the CDN key on Accept.
    const headers = new Headers(response.headers);
    const vary = headers.get('Vary');
    if (!vary) {
        headers.set('Vary', 'Accept');
    } else if (!vary.toLowerCase().split(',').some((part) => part.trim() === 'accept')) {
        headers.set('Vary', `${vary}, Accept`);
    }
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
});

export const handleSecurityHeaders = defineMiddleware(async (context, next) => {
    const response = await next();
    return applySecurityHeaders(response, context.url);
});

export const onRequest = sequence(
    handleSecurityHeaders,
    handleCachePolicy,
    handleStudioAuth,
    handleLocale,
    handleMarkdownNegotiation,
);
