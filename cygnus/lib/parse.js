// @fileoverview parse @using / @name() head config, and strip boilerplate from .html source

/**
 * Regex to match @using CSS stylesheet directives.
 * @using CSS "file.css"  or  @using CSS 'file.css'
 */
const CSS_RE = /@using\s+CSS\s+["'](.+?)["']/gu;

/**
 * Regex to match @using DOM injection directives.
 * Does NOT match CSS directives.
 *
 * File:           @using "#sel" from "./file.html"
 * Var:            @using "#sel" from *varName
 * Var cross-file: @using "#sel" from *varName in "file.html"
 */
const INJECT_RE = /@using\s+["'](.+?)["']\s+from\s+(?:(\*[\p{L}_][\p{L}\p{M}\p{N}_]*)(?:\s+in\s+["'](.+?)["'])?|["'](.+?)["'])/gu;

/**
 * Regex to match @name() calls for document metadata.
 * Supports both single and double quotes.
 */
const NAME_RE = /@name\(\s*["'](.+?)["']\s*(?:,\s*["'](.+?)["']\s*)?\)/;
const NAME_GLOBAL_RE = new RegExp(NAME_RE.source, 'g');
const WHEN_RE = /@when\s*\(/gu;

const maskComments = (raw) => raw.replace(/<!--[\s\S]*?-->/g, match =>
    match.replace(/[^\n]/g, ' ')
);

const CREATE_HEAD_RE = /^\*[\p{L}_][\p{L}\p{M}\p{N}_]*\.create\s*\(/u;

const findCallEnd = (source, openIndex) => {
    let depth = 0;
    let rawHtmlDepth = 0;
    let quote = null;

    for (let i = openIndex; i < source.length; i++) {
        const char = source[i];

        if (char === '\\' && source[i + 1] === ')') {
            i++;
            continue;
        }

        if (rawHtmlDepth > 0) {
            if (char === '(') depth++;
            if (char === ')') {
                depth--;
                if (depth < rawHtmlDepth) rawHtmlDepth = 0;
                if (depth === 0) return i;
            }
            continue;
        }

        if (quote) {
            if (char === '\\') {
                i++;
            } else if (char === quote) {
                quote = null;
            }
            continue;
        }

        if (char === '"' || char === "'") {
            quote = char;
            continue;
        }

        const createHead = source.slice(i).match(CREATE_HEAD_RE);
        if (createHead) {
            const createOpen = i + createHead[0].length - 1;
            depth++;
            rawHtmlDepth = depth;
            i = createOpen;
            continue;
        }

        if (char === '(') depth++;
        if (char === ')') {
            depth--;
            if (depth === 0) return i;
        }
    }

    return -1;
};

const splitTopLevel = (source, scanSource = source) => {
    const parts = [];
    let start = 0;
    let depth = 0;
    let rawHtmlDepth = 0;
    let quote = null;

    for (let i = 0; i < scanSource.length; i++) {
        const char = scanSource[i];

        if (char === '\\' && scanSource[i + 1] === ')') {
            i++;
            continue;
        }

        if (rawHtmlDepth > 0) {
            if (char === '(') depth++;
            if (char === ')') {
                depth--;
                if (depth < rawHtmlDepth) rawHtmlDepth = 0;
            }
            continue;
        }

        if (quote) {
            if (char === '\\') {
                i++;
            } else if (char === quote) {
                quote = null;
            }
            continue;
        }

        if (char === '"' || char === "'") {
            quote = char;
            continue;
        }

        const createHead = scanSource.slice(i).match(CREATE_HEAD_RE);
        if (createHead) {
            const createOpen = i + createHead[0].length - 1;
            depth++;
            rawHtmlDepth = depth;
            i = createOpen;
            continue;
        }

        if (char === '(') depth++;
        if (char === ')') depth--;
        if (char === ',' && depth === 0) {
            parts.push(source.slice(start, i).trim());
            start = i + 1;
        }
    }

    parts.push(source.slice(start).trim());
    return parts;
};

const readString = (source) => {
    const value = source.trim();
    if (value[0] === '"') {
        try {
            return JSON.parse(value);
        } catch {
            throw new Error(`cygnus: invalid string argument "${value}"`);
        }
    }
    if (value[0] === "'") {
        if (value.at(-1) !== "'") {
            throw new Error(`cygnus: invalid string argument "${value}"`);
        }
        return value.slice(1, -1).replace(/\\(['\\])/g, '$1');
    }
    throw new Error(`cygnus: expected a quoted string, got "${value}"`);
};

const parseWhenCommand = (source) => {
    const command = source.trim();
    let match = command.match(/^\*([\p{L}_][\p{L}\p{M}\p{N}_]*)\.create\s*\(/u);
    if (match) {
        const openIndex = command.indexOf('(', match[0].length - 1);
        const endIndex = findCallEnd(maskComments(command), openIndex);
        if (endIndex < 0 || command.slice(endIndex + 1).trim()) {
            throw new Error(`cygnus: invalid *${match[1]}.create(...) command`);
        }
        return {
            type: 'create',
            name: match[1],
            html: command.slice(openIndex + 1, endIndex).replace(/\\\)/g, ')').trim()
        };
    }

    match = command.match(/^([a-z]+)\s*\(([\s\S]*)\)$/u);
    if (!match) {
        throw new Error(`cygnus: invalid @when command "${command}"`);
    }

    const [, type, argumentSource] = match;
    const args = splitTopLevel(argumentSource, maskComments(argumentSource));
    const id = value => {
        const result = readString(value);
        if (!result.startsWith('#') || result.length < 2 || /\s/.test(result)) {
            throw new Error(`cygnus: expected an element ID, got "${result}"`);
        }
        return result;
    };
    const variable = value => {
        const result = value.trim().match(/^\*([\p{L}_][\p{L}\p{M}\p{N}_]*)$/u);
        if (!result) throw new Error(`cygnus: expected a variable name, got "${value}"`);
        return result[1];
    };

    if (type === 'using') {
        if (args.length < 2 || args.length > 3) {
            throw new Error('cygnus: using() expects a slot and a variable or file');
        }
        const slot = id(args[0]);
        const sourceArg = args[1];
        if (sourceArg.startsWith('*')) {
            return {
                type,
                slot,
                name: variable(sourceArg),
                file: args[2] === undefined ? null : readString(args[2])
            };
        }
        if (args.length !== 2) {
            throw new Error('cygnus: using() accepts a file as its only source argument');
        }
        return { type, slot, file: readString(sourceArg), name: null };
    }

    if (type === 'disappear') {
        if (args.length !== 1) throw new Error('cygnus: disappear() expects one slot');
        return { type, slot: id(args[0]) };
    }

    if (type === 'remove') {
        if (args.length !== 1) throw new Error('cygnus: remove() expects one variable');
        return { type, name: variable(args[0]) };
    }

    if (type === 'href') {
        if (args.length < 1 || args.length > 2) {
            throw new Error('cygnus: href() expects a URL and optional target');
        }
        const url = readString(args[0]);
        if (!/^(?:https:\/\/|\.\/|\/)[^\s"'`]*$/u.test(url)) {
            throw new Error(`cygnus: invalid href URL "${url}"`);
        }
        const target = args[1] === undefined ? '_self' : readString(args[1]);
        if (target !== '_self' && target !== '_blank') {
            throw new Error(`cygnus: invalid href target "${target}"`);
        }
        return { type, url, target };
    }

    throw new Error(`cygnus: unsupported @when command "${type}"`);
};

const findWhenCalls = (raw) => {
    const masked = maskComments(raw);
    const calls = [];
    WHEN_RE.lastIndex = 0;
    let match;

    while ((match = WHEN_RE.exec(masked)) !== null) {
        const openIndex = masked.indexOf('(', match.index);
        const endIndex = findCallEnd(masked, openIndex);
        if (endIndex < 0) {
            throw new Error('cygnus: unclosed @when(...) directive');
        }
        const argumentStart = openIndex + 1;
        const args = splitTopLevel(
            raw.slice(argumentStart, endIndex),
            masked.slice(argumentStart, endIndex)
        );
        if (args.length < 3) {
            throw new Error('cygnus: @when() expects a target, event, and at least one command');
        }
        const target = readString(args[0]);
        if (!target.startsWith('#') || target.length < 2 || /\s/.test(target)) {
            throw new Error(`cygnus: @when target must be an element ID, got "${target}"`);
        }
        const event = readString(args[1]);
        if (!event.trim()) throw new Error('cygnus: @when event must not be empty');
        calls.push({
            target,
            event,
            commands: args.slice(2).map(parseWhenCommand),
            start: match.index,
            end: endIndex + 1
        });
        WHEN_RE.lastIndex = endIndex + 1;
    }

    return calls;
};

const stripWhen = (raw) => {
    const calls = findWhenCalls(raw);
    let out = raw;
    for (const call of calls.reverse()) {
        out = out.slice(0, call.start) +
            out.slice(call.start, call.end).replace(/[^\n]/g, ' ') +
            out.slice(call.end);
    }
    return out;
};

const extractWhenCalls = (raw) => findWhenCalls(raw);

// Regex for stripping HTML boilerplate.
const DOCTYPE_RE = /<!DOCTYPE\s+html>\s*/i;
const HTML_OPEN_RE = /<html([^>]*)>\s*/i;
const HTML_CLOSE_RE = /\s*<\/html>/i;

/**
 * Extract @using DOM injection calls that appear before the <html> tag.
 * @param {string} raw - Raw HTML source code
 * @returns {Array<Object>} Array of call objects
 * @description
 *
 * Returns objects in two possible formats:
 * - { sel, src }            Load from normal file
 * - { sel, varName, file }  Load from *name variable (file = null if same file)
 * Note: CSS directives are NOT included - extracted separately by extractCssLinks()
 */
const extractCalls = (raw) => {
    const beforeHtml = raw.split(/<html/i)[0];
    const calls = [];
    let match;

    INJECT_RE.lastIndex = 0;

    while ((match = INJECT_RE.exec(beforeHtml)) !== null) {
        // @using "#sel" from *varName (optionally: in "file.html")
        if (match[2]) {
            calls.push({
                sel: match[1],
                varName: match[2].slice(1), // strip *
                file: match[3] || null
            });
            continue;
        }

        // @using "#sel" from "./file.html"
        if (match[4]) {
            calls.push({
                sel: match[1],
                src: match[4]
            });
        }
    }

    return calls;
};

/**
 * Extract @using CSS calls that appear before the <html> tag.
 * @param {string} raw - Raw HTML source code
 * @returns {string[]} Array of CSS file paths (e.g., ['dialog.css'])
 */
const extractCssLinks = (raw) => {
    const beforeHtml = raw.split(/<html/i)[0];
    const links = [];
    let match;

    CSS_RE.lastIndex = 0;

    while ((match = CSS_RE.exec(beforeHtml)) !== null) {
        links.push(match[1]);
    }

    return links;
};

/**
 * Extract @name() call that appears before the <html> tag.
 * @param {string} raw - Raw HTML source code
 * @returns {Object|null} Object with title and favicon, or null if not found
 * @returns {string} return.title - Document title
 * @returns {string|null} return.favicon - Favicon path or null
 */
const extractName = (raw) => {
    const beforeHtml = raw.split(/<html/i)[0];
    const match = NAME_RE.exec(beforeHtml);

    if (!match) return null;

    return {
        title: match[1],
        favicon: match[2] || null
    };
};

/**
 * Strip @using/@name() calls, <!DOCTYPE html>, <html>, </html>.
 * Returns only the inner content.
 *
 * @param {string} raw - Raw HTML source code
 * @returns {{content: string, lang: string}} Object with content and lang attribute
 *
 * @description
 * - Removes everything before <html> (where @using/@name() calls live)
 * - Strips DOCTYPE declaration
 * - Extracts lang attribute from <html> tag
 * - Removes opening and closing <html> tags
 */
const strip = (raw) => {
    // Remove everything before <html> (@using/@name() calls live here)
    let out = raw.replace(/^[\s\S]*?(?=<html)/i, '');

    // Remove <!DOCTYPE html> if present
    out = out.replace(DOCTYPE_RE, '');

    // Extract lang attribute then remove <html ...>
    const langMatch = out.match(HTML_OPEN_RE);
    const lang = langMatch?.[1]?.trim() || 'lang="en"';

    out = out.replace(HTML_OPEN_RE, '');
    out = out.replace(HTML_CLOSE_RE, '');

    return {
        content: out.trim(),
        lang: lang
    };
};

/**
 * Remove Cygnus directives from a fragment that does not have an <html> wrapper.
 * @param {string} raw
 * @returns {string}
 */
const stripDirectives = (raw) => stripWhen(raw)
    .replace(CSS_RE, '')
    .replace(INJECT_RE, '')
    .replace(NAME_GLOBAL_RE, '');

export {
    extractCalls,
    extractWhenCalls,
    extractCssLinks,
    extractName,
    stripWhen,
    strip,
    stripDirectives
};
