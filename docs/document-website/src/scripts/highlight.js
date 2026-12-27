const CYGNUS_SYNTAX = /@when\b|@name\s*\(\s*(?:"[^"\r\n]*"|'[^'\r\n]*')(?:\s*,\s*(?:"[^"\r\n]*"|'[^'\r\n]*'))?\s*\)|@using\s+(?:CSS\s+(?:"[^"\r\n]*"|'[^'\r\n]*')|(?:"[^"\r\n]*"|'[^'\r\n]*')\s+from\s+(?:(?:"[^"\r\n]*"|'[^'\r\n]*')|\*[\p{L}_][\p{L}\p{M}\p{N}_]*)(?:\s+in\s+(?:"[^"\r\n]*"|'[^'\r\n]*'))?)|\*[\p{L}_][\p{L}\p{M}\p{N}_]*(?:\.create\b)?/gu;

const highlightCygnusSyntax = (code) => {
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let source = '';

    while (walker.nextNode()) {
        const node = walker.currentNode;
        const start = source.length;
        source += node.nodeValue;
        nodes.push({ node, start, end: source.length });
    }

    const matches = [...source.matchAll(CYGNUS_SYNTAX)];
    if (!matches.length) return;

    for (const { node, start, end } of nodes) {
        const overlaps = matches.filter(match => match.index < end && match.index + match[0].length > start);
        if (!overlaps.length) continue;

        const text = node.nodeValue;
        const fragment = document.createDocumentFragment();
        let cursor = 0;

        for (const match of overlaps) {
            const from = Math.max(0, match.index - start);
            const to = Math.min(text.length, match.index + match[0].length - start);
            if (from > cursor) fragment.append(document.createTextNode(text.slice(cursor, from)));

            const token = document.createElement('span');
            token.className = 'hljs-cygnus';
            token.textContent = text.slice(from, to);
            fragment.append(token);
            cursor = to;
        }

        if (cursor < text.length) fragment.append(document.createTextNode(text.slice(cursor)));
        node.replaceWith(fragment);
    }
};

export const highlightDocs = () => {
    document.querySelectorAll('pre code').forEach(code => {
        if (code.dataset.cygnusHighlighted) return;

        if (window.hljs) window.hljs.highlightElement(code);
        if (code.classList.contains('language-html')) highlightCygnusSyntax(code);
        code.dataset.cygnusHighlighted = 'true';
    });
};