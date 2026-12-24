import { getCollection, type CollectionEntry } from 'astro:content';

export type PostEntry = CollectionEntry<'posts'> | CollectionEntry<'posts-en'>;

export interface PostListItem {
    id: string;
    url: string;
    title?: string;
    description?: string;
    tags?: string[];
    categories?: string[];
    pubDate: Date;
    lastModified?: Date;
    isDraft?: boolean;
}

export interface PostsByYear {
    year: string;
    list: PostListItem[];
}

export const getPostsCollectionName = (locale: string): 'posts' | 'posts-en' =>
    locale === 'en' ? 'posts-en' : 'posts';

export const slugifyTag = (value: string): string =>
    value.trim().toLowerCase().replace(/\s+/g, '-');

export const tagMatches = (candidate: string, requested: string): boolean => {
    if (!requested) return true;
    const left = slugifyTag(candidate);
    const right = slugifyTag(requested.replace(/-/g, ' '));
    return left === slugifyTag(requested) || left === right || candidate === requested;
};

const publishedPosts = (entries: PostEntry[]) =>
    entries.filter((entry): entry is PostEntry & { data: PostEntry['data'] & { pubDate: Date } } =>
        !entry.data.isDraft && entry.data.pubDate instanceof Date,
    );

export const resolveTagName = async (locale: string, requested: string): Promise<string> => {
    if (!requested) return '';
    const allPosts = publishedPosts(await getCollection(getPostsCollectionName(locale)));
    const tags = allPosts.flatMap((entry) => entry.data.tags ?? []);
    return tags.find((tag) => tagMatches(tag, requested)) ?? requested.replace(/-/g, ' ');
};

export const getAllPosts = async (
    locale: string,
    tag = '',
    category = '',
): Promise<{ posts: PostsByYear[]; tags: Set<string>; resolvedTag: string }> => {
    const allPosts = publishedPosts(await getCollection(getPostsCollectionName(locale)));
    const resolvedTag = tag
        ? (allPosts.flatMap((entry) => entry.data.tags ?? []).find((item) => tagMatches(item, tag))
            ?? tag.replace(/-/g, ' '))
        : '';

    const filteredPosts: PostListItem[] = allPosts
        .filter((entry) => {
            if (resolvedTag) return entry.data.tags?.some((item) => tagMatches(item, resolvedTag)) ?? false;
            if (category) return entry.data.categories?.includes(category) ?? false;
            return true;
        })
        .map((entry) => ({
            id: entry.id,
            url: `/posts/${entry.id}/`,
            title: entry.data.title,
            description: entry.data.description,
            tags: entry.data.tags,
            categories: entry.data.categories,
            pubDate: entry.data.pubDate,
            lastModified: entry.data.lastModified,
            isDraft: entry.data.isDraft,
        }))
        .sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());

    const byYear = new Map<string, PostListItem[]>();
    for (const post of filteredPosts) {
        const year = String(post.pubDate.getFullYear());
        const posts = byYear.get(year) ?? [];
        posts.push(post);
        byYear.set(year, posts);
    }

    const posts = [...byYear.entries()]
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([year, list]) => ({ year, list }));

    const tags = new Set(filteredPosts.flatMap((post) => post.tags ?? []));
    return { posts, tags, resolvedTag };
};
