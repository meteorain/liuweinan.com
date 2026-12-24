import MarkdownIt from 'markdown-it';

export const momentMarkdown = new MarkdownIt('commonmark', {
    html: false,
    breaks: true,
    typographer: true,
});
