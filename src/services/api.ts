import { API_URL } from 'astro:env/server';
import { getApiAuthorizationHeader } from './api-jwt';

const REQUEST_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly status?: number,
        public readonly path?: string,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

export interface Moment {
    id: string;
    body: string;
    created_at: string;
    tags?: string;
    title?: string;
    title_en?: string;
    imdb_id?: string;
    name?: string;
    name_en?: string;
    location?: string;
    image?: string;
}

export interface Review {
    moments_id?: string | number;
    imdb_id: string;
    imdb_rating?: number | null;
    rated_date: string;
    release_date?: string | null;
    title: string;
    title_en?: string;
    media_type?: string;
    rating: string | number;
}

export interface Place {
    id: number;
    name: string;
    name_en?: string;
    type?: string;
    location?: string;
    latitude?: number;
    longitude?: number;
    coordinates?: string;
    rating?: number;
    visit_date?: string;
    description?: string;
    photos?: string;
    moments_id?: number | string;
    created_at?: string;
    updated_at?: string;
}

export interface PageResult<T> {
    items: T[];
    prev: number | null;
    next: number | null;
}

export interface MediaSearchResult {
    id: number;
    release_date?: string;
    first_air_date?: string;
    title?: string;
    name?: string;
    media_type: string;
}

export interface MediaEntity {
    imdb_id: string;
    title: string;
    title_en: string;
    media_type: string;
    imdb_rating: number | null;
    rating: number;
    release_date: string | null;
    rated_date: string | null;
}

export interface CreateReviewInput {
    moments_id: string;
    imdb_id: string;
    imdb_rating: number | null;
    rated_date: string;
    release_date: string | null;
    title: string;
    title_en: string;
    media_type: string;
    rating: string;
    content: string;
}

export interface CreatePlaceInput {
    name: string;
    name_en: string;
    type: string;
    location: string;
    coordinates: string;
    rating: number;
    visit_date: string;
    description: string;
    photos: string;
    moments_id: string;
}

interface PageResponse<T> {
    moments?: T[];
    reviews?: T[];
    prev?: number | null;
    next?: number | null;
}

interface PlacesResponse {
    places?: Place[];
}

function apiPath(path: string): string {
    return `${API_URL.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function toError(error: unknown, path: string): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof Error && error.name === 'AbortError') {
        return new ApiError(`API request timed out: ${path}`, undefined, path);
    }
    return new ApiError(
        `API request failed: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        path,
    );
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const headers = new Headers(init.headers);
    const method = (init.method ?? 'GET').toUpperCase();
    headers.set('Authorization', await getApiAuthorizationHeader(method));
    headers.set('Accept', headers.get('Accept') ?? 'application/json');

    try {
        const response = await fetch(apiPath(path), {
            ...init,
            headers,
            signal: init.signal ?? controller.signal,
        });

        const responseText = await response.text();
        if (!response.ok) {
            throw new ApiError(
                `API returned ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`,
                response.status,
                path,
            );
        }

        if (!responseText) return undefined as T;

        try {
            return JSON.parse(responseText) as T;
        } catch {
            return responseText as T;
        }
    } catch (error) {
        throw toError(error, path);
    } finally {
        clearTimeout(timeout);
    }
}

function jsonRequest(body: unknown): RequestInit {
    return {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    };
}

export async function getMoment(id: string): Promise<Moment | null> {
    if (!id.trim()) return null;
    return apiFetch<Moment | null>(`moments/${encodeURIComponent(id)}`);
}

export async function getMomentsPage(page: number): Promise<PageResult<Moment>> {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const result = await apiFetch<PageResponse<Moment>>(`moments?page=${safePage}`);
    return {
        items: result.moments ?? [],
        prev: result.prev ?? null,
        next: result.next ?? null,
    };
}

export async function getReviewsPage(page: number, mediaType = ''): Promise<PageResult<Review>> {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const query = new URLSearchParams({ page: String(safePage) });
    if (mediaType) query.set('media_type', mediaType);

    const result = await apiFetch<PageResponse<Review>>(`reviews?${query}`);
    return {
        items: result.reviews ?? [],
        prev: result.prev ?? null,
        next: result.next ?? null,
    };
}

let placesCache: { expiresAt: number; promise: Promise<Place[]> } | null = null;

export async function getPlaces(): Promise<Place[]> {
    if (placesCache && placesCache.expiresAt > Date.now()) return placesCache.promise;

    const promise = apiFetch<PlacesResponse | Place[]>('places').then((result) =>
        Array.isArray(result) ? result : result.places ?? [],
    );
    placesCache = { expiresAt: Date.now() + 30_000, promise };
    try {
        return await promise;
    } catch (error) {
        placesCache = null;
        throw error;
    }
}

export async function getPlace(id: string): Promise<Place | null> {
    if (!id.trim()) return null;
    try {
        return await apiFetch<Place | null>(`places/${encodeURIComponent(id)}`);
    } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
            const places = await getPlaces();
            return places.find((item) => String(item.id) === String(id)) ?? null;
        }
        throw error;
    }
}

export async function getShortUrl(id: string): Promise<string | null> {
    if (!id.trim()) return null;
    try {
        const result = await apiFetch<{ code?: number; url?: string | null }>(
            `shorts/${encodeURIComponent(id)}`,
        );
        return result.url ?? null;
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
    }
}

export async function createMoment(tags: string, body: string): Promise<string> {
    return apiFetch<string>('moments', jsonRequest({ tags, body }));
}

export async function updateMoment(id: string, tags: string, body: string): Promise<string> {
    return apiFetch<string>(`moments/${encodeURIComponent(id)}`, jsonRequest({ tags, body }));
}

export async function createReview(data: CreateReviewInput): Promise<void> {
    await apiFetch('reviews', jsonRequest(data));
}

export async function createPlace(data: CreatePlaceInput): Promise<void> {
    await apiFetch('places', jsonRequest(data));
}

export async function searchMedia(keyword: string): Promise<MediaSearchResult[]> {
    const query = new URLSearchParams({ query: keyword, language: 'zh' });
    const result = await apiFetch<{ results?: MediaSearchResult[] }>(`tmdb/3/search/multi?${query}`);
    return result.results ?? [];
}

async function getTmdbFindResult(id: string, language: string): Promise<Record<string, unknown> | null> {
    const query = new URLSearchParams({ external_source: 'imdb_id', language });
    const result = await apiFetch<{
        movie_results?: Record<string, unknown>[];
        tv_results?: Record<string, unknown>[];
        tv_episode_results?: Record<string, unknown>[];
        tv_season_results?: Record<string, unknown>[];
    }>(`tmdb/3/find/${encodeURIComponent(id)}?${query}`);

    return result.movie_results?.[0]
        ?? result.tv_results?.[0]
        ?? result.tv_episode_results?.[0]
        ?? result.tv_season_results?.[0]
        ?? null;
}

export async function findEntityByImdbId(id: string): Promise<MediaEntity | null> {
    const [zhResult, enResult] = await Promise.all([
        getTmdbFindResult(id, 'zh'),
        getTmdbFindResult(id, 'en'),
    ]);

    if (!zhResult) return null;

    const title = String(zhResult.title ?? zhResult.name ?? '');
    const titleEn = String(enResult?.title ?? enResult?.name ?? title);
    return {
        imdb_id: id,
        title,
        title_en: titleEn,
        media_type: String(zhResult.media_type ?? ''),
        imdb_rating: typeof zhResult.vote_average === 'number' ? zhResult.vote_average : null,
        rating: -1,
        release_date: String(zhResult.release_date ?? zhResult.first_air_date ?? '') || null,
        rated_date: null,
    };
}

export async function findEntityByTmdbId(id: string, type: string): Promise<MediaEntity | null> {
    const query = new URLSearchParams({ language: 'zh' });
    const externalIds = await apiFetch<{ imdb_id?: string }>(
        `tmdb/3/${encodeURIComponent(type)}/${encodeURIComponent(id)}/external_ids?${query}`,
    );
    return externalIds.imdb_id ? findEntityByImdbId(externalIds.imdb_id) : null;
}
