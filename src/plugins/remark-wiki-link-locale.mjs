import { visit } from 'unist-util-visit';
import { getRenderLocale, withLocalePrefix } from '../utils/render-locale.mjs';

const filePathOf = (file) => file?.path || file?.history?.[0] || '';

/**
 * 修复 wiki link 的 locale，确保链接使用正确的 locale
 */
export function remarkWikiLinkLocale() {
    return function (tree, file) {
        const locale = getRenderLocale(filePathOf(file));

        visit(tree, (node) => {
            if (node.type === 'wikiLink') {
                const href = node.data?.hProperties?.href;
                if (href && typeof href === 'string') {
                    node.data.hProperties.href = withLocalePrefix(href, locale);
                }
            }
        });
    };
}
