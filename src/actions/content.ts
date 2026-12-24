import { defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import {
    createMoment as createMomentApi,
    createReview as createReviewApi,
    getMoment as getMomentApi,
    updateMoment as updateMomentApi,
} from '../services/api';
import { actionErrorFrom, requireStudioAuth } from '../utils/studio-auth';

const momentInput = z.object({
    tags: z.string().trim().min(1).max(500),
    body: z.string().trim().min(1).max(50_000),
});

export const createMoment = defineAction({
    accept: 'json',
    input: momentInput,
    handler: async ({ tags, body }, context) => {
        requireStudioAuth(context.request);
        try {
            return await createMomentApi(tags, body);
        } catch (error) {
            throw actionErrorFrom(error);
        }
    },
});

const reviewInput = z.object({
    moments_id: z.string().trim().min(1).max(64),
    imdb_id: z.string().trim().min(1).max(32),
    imdb_rating: z.number().nullable(),
    rated_date: z.string().trim().min(1).max(32),
    release_date: z.string().max(32).nullable(),
    title: z.string().trim().min(1).max(500),
    title_en: z.string().max(500),
    media_type: z.string().trim().min(1).max(32),
    rating: z.string().trim().min(1).max(16),
    content: z.string().max(50_000),
});

export const createReview = defineAction({
    accept: 'json',
    input: reviewInput,
    handler: async (review, context) => {
        requireStudioAuth(context.request);
        try {
            await createReviewApi({
                ...review,
                imdb_rating: review.imdb_rating ?? null,
                release_date: review.release_date ?? null,
            });
            return { ok: true };
        } catch (error) {
            throw actionErrorFrom(error);
        }
    },
});

export const getMoment = defineAction({
    accept: 'json',
    input: z.object({ id: z.string().trim().min(1) }),
    handler: async ({ id }, context) => {
        requireStudioAuth(context.request);
        try {
            return await getMomentApi(id);
        } catch (error) {
            throw actionErrorFrom(error);
        }
    },
});

export const updateMoment = defineAction({
    accept: 'json',
    input: momentInput.extend({ id: z.string().trim().min(1) }),
    handler: async ({ id, tags, body }, context) => {
        requireStudioAuth(context.request);
        try {
            await updateMomentApi(id, tags, body);
            return { ok: true };
        } catch (error) {
            throw actionErrorFrom(error);
        }
    },
});
