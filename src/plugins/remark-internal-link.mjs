import { visit } from 'unist-util-visit';
import { getRenderLocale, withLocalePrefix } from '../utils/render-locale.mjs';

const filePathOf = (file) => file?.path || file?.history?.[0] || '';

// This plugin adds class 'internal' to all internal links and preserves locale
export function InternalLinkPlugin() {
    return (tree, file) => {
        const locale = getRenderLocale(filePathOf(file));

        visit(tree, (node) => {
            if (node.type === 'link') {
                if (
                    node.attributes &&
                    node.attributes.class &&
                    node.attributes.class.includes('internal')
                )
                    return;

                if (node.url.startsWith('/') && !node.url.startsWith('//')) {
                    node.url = withLocalePrefix(node.url, locale);

                    const data = node.data || (node.data = {});
                    data.hProperties = {
                        class: 'internal',
                    };
                }
            }
        });
    };
}
