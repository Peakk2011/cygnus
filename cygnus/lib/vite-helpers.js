// @fileoverview Vite integration helpers for Cygnus.
// Extracts the pipeline glue (safeResolve, processCygnusHtml, copyDirWithHtml,
// plugin factory) so that consumer projects can build their own vite.config.js
// without re-implementing the same code.

import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { extractCalls, extractCssLinks, extractName, strip, stripDirectives } from './parse.js';
import { extractVars, stripVars, interpolatePrimitives } from './vars.js';
import { rebuild } from './inject.js';
import { buildErrorOverlay } from './error-overlay.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read the getHTML.js source and inline it within the script tag.
const getHtmlSrc = readFileSync(
    path.join(__dirname, 'getHTML.js'),
    'utf-8'
);

// Detect any Cygnus directive or variable declaration.
// Covers: @using, @name, using(), name(), *name.create(), *name = value
export const HAS_DECL_RE = /(?:@using|@name\s*\(|using\s*\(|name\s*\(|\*[\p{L}_][\p{L}\p{M}\p{N}_]*(\.create\(|\s*=\s*))/u;

/**
 * Resolve a path requested relative to `baseDir` and guarantee the result
 * stays inside `rootDir`. Throws on any "../" (or absolute-path) escape
 * attempt, preventing path-traversal reads of files outside the project.
 */
export const safeResolve = (baseDir, requestPath, rootDir) => {
    const abs = path.resolve(baseDir, requestPath);
    const rel = path.relative(rootDir, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`cygnus: refused to access "${requestPath}" — outside of project root`);
    }
    return abs;
};

/**
 * Process a raw HTML string through the full Cygnus pipeline.
 * Returns processed HTML, or an error overlay page if the pipeline throws.
 */
export const processCygnusHtml = (html, opts = {}) => {
    try {
        const hasDecl = HAS_DECL_RE.test(html);
        const calls = extractCalls(html);
        const cssLinks = extractCssLinks(html);
        const name = extractName(html);

        // Nothing to do — return original HTML untouched
        if (!calls.length && !name && !hasDecl && !cssLinks.length) {
            return html;
        }

        const { vars, ranges } = extractVars(html);
        const rawClean = stripVars(html, ranges);
        const document = strip(rawClean);
        const fileDir = opts.fileDir || process.cwd();
        const rootDir = opts.rootDir || process.cwd();
        const filePath = opts.filePath || path.join(fileDir, 'index.html');
        const content = resolveFileContent(html, filePath, rootDir, new Set(), 0);

        return rebuild(content, document.lang, [], {
            getHtmlSrc,
            name,
            vars,
            cssLinks,
            rootDir,
            ...opts
        });
    } catch (err) {
        return buildErrorOverlay(err);
    }
};

const MAX_COMPONENT_DEPTH = 32;
const VOID_ELEMENTS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
    'meta', 'param', 'source', 'track', 'wbr'
]);

const parseAttributes = (source) => {
    const attributes = new Map();
    const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let match;
    while ((match = re.exec(source)) !== null) {
        attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '');
    }
    return attributes;
};

const selectorMatches = (selector, tagName, attributes) => {
    const match = selector.match(/^(?:([a-z][\w-]*))?(?:#([\w-]+)|\.([\w-]+))?$|^(?:([a-z][\w-]*)?\[([\w-]+)(?:=["']?([^"'\]]+)["']?)?\])$/i);
    if (!match) {
        throw new Error(`cygnus: unsupported @using selector "${selector}" (use a tag, #id, .class, or [attribute] selector)`);
    }

    const tag = match[1] || match[4];
    if (tag && tag.toLowerCase() !== tagName) return false;
    if (match[2] && attributes.get('id') !== match[2]) return false;
    if (match[3] && !(attributes.get('class') || '').split(/\s+/).includes(match[3])) return false;
    if (match[5]) {
        if (!attributes.has(match[5].toLowerCase())) return false;
        if (match[6] !== undefined && attributes.get(match[5].toLowerCase()) !== match[6]) return false;
    }
    return true;
};

const replaceSelectedContent = (html, selector, replacement) => {
    const tokenRe = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
    const stack = [];
    let match;

    while ((match = tokenRe.exec(html)) !== null) {
        const token = match[0];
        if (token.startsWith('<!--') || token.startsWith('<!')) continue;
        const closing = /^<\//.test(token);
        const tagMatch = token.match(/^<\/?\s*([a-z][\w:-]*)/i);
        if (!tagMatch) continue;
        const tagName = tagMatch[1].toLowerCase();

        if (closing) {
            let open;
            for (let i = stack.length - 1; i >= 0; i--) {
                if (stack[i].tagName === tagName) {
                    open = stack.splice(i, 1)[0];
                    break;
                }
            }
            if (open && open.selected) {
                return html.slice(0, open.contentStart) + replacement + html.slice(match.index);
            }
            continue;
        }

        const attrStart = tagMatch[0].length;
        const attributes = parseAttributes(token.slice(attrStart, token.length - 1));
        const selected = selectorMatches(selector, tagName, attributes);

        if (['script', 'style', 'textarea', 'title'].includes(tagName)) {
            const closingRe = new RegExp(`<\\/\\s*${tagName}\\s*>`, 'ig');
            closingRe.lastIndex = tokenRe.lastIndex;
            const closingTag = closingRe.exec(html);
            if (selected) {
                if (!closingTag) {
                    throw new Error(`cygnus: unclosed @using target "${selector}"`);
                }
                return html.slice(0, tokenRe.lastIndex) + replacement + html.slice(closingTag.index);
            }
            tokenRe.lastIndex = closingTag
                ? closingRe.lastIndex
                : html.length;
            continue;
        }

        if (selected) {
            if (VOID_ELEMENTS.has(tagName) || /\/\s*>$/.test(token)) {
                throw new Error(`cygnus: @using target "${selector}" must be a non-void element`);
            }
            stack.push({ tagName, contentStart: tokenRe.lastIndex, selected: true });
        } else if (!VOID_ELEMENTS.has(tagName) && !/\/\s*>$/.test(token)) {
            stack.push({ tagName, selected: false });
        }
    }

    throw new Error(`cygnus: no element matches @using selector "${selector}"`);
};

const resolveFileContent = (raw, filePath, rootDir, stack, depth) => {
    if (depth > MAX_COMPONENT_DEPTH) {
        throw new Error(`cygnus: component nesting exceeds ${MAX_COMPONENT_DEPTH} levels`);
    }

    const absPath = path.resolve(filePath);
    if (stack.has(absPath)) {
        throw new Error(`cygnus: component cycle detected at "${path.relative(rootDir, absPath)}"`);
    }

    const nextStack = new Set(stack);
    nextStack.add(absPath);
    const calls = extractCalls(raw);
    const { vars, ranges } = extractVars(raw);
    const cleaned = stripVars(raw, ranges);
    const content = /<html\b/i.test(cleaned)
        ? strip(cleaned).content
        : stripDirectives(cleaned).replace(/<!DOCTYPE\s+html>\s*/i, '').trim();

    return resolveFragment(content, calls, vars, path.dirname(absPath), rootDir, nextStack, depth);
};

const resolveFragment = (fragment, calls, vars, fileDir, rootDir, stack, depth) => {
    if (depth > MAX_COMPONENT_DEPTH) {
        throw new Error(`cygnus: component nesting exceeds ${MAX_COMPONENT_DEPTH} levels`);
    }

    let content = interpolatePrimitives(fragment, vars);

    for (const call of calls) {
        let component;
        let componentPath = path.join(fileDir, 'fragment.html');

        if (call.src !== undefined) {
            componentPath = safeResolve(fileDir, call.src, rootDir);
            component = resolveFileContent(readFileSync(componentPath, 'utf-8'), componentPath, rootDir, stack, depth + 1);
        } else if (call.file) {
            componentPath = safeResolve(fileDir, call.file, rootDir);
            const raw = readFileSync(componentPath, 'utf-8');
            const { vars: fileVars } = extractVars(raw);
            const entry = fileVars.get(call.varName);
            if (!entry || entry.type !== 'html') {
                throw new Error(`cygnus: *${call.varName}.create(...) not found in "${call.file}"`);
            }
            const childCalls = extractCalls(entry.value);
            component = resolveFragment(entry.value, childCalls, fileVars, path.dirname(componentPath), rootDir, stack, depth + 1);
        } else {
            const entry = vars.get(call.varName);
            if (!entry || entry.type !== 'html') {
                throw new Error(`cygnus: *${call.varName}.create(...) is not defined in this file`);
            }
            const childCalls = extractCalls(entry.value);
            component = resolveFragment(entry.value, childCalls, vars, fileDir, rootDir, stack, depth + 1);
        }

        content = replaceSelectedContent(content, call.sel, component);
    }

    return content;
};

/**
 * Recursively copy a directory from src to dest.
 * .html files are processed through Cygnus before being written.
 * All other files are copied as-is.
 */
export const copyDirWithHtml = (src, dest, isBuild, rootDir = src) => {
    mkdirSync(dest, { recursive: true });
    const entries = readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);

        if (entry.isDirectory()) {
            copyDirWithHtml(srcPath, destPath, isBuild, rootDir);
            continue;
        }

        if (entry.name.endsWith('.html')) {
            const raw = readFileSync(srcPath, 'utf-8');
            const processed = processCygnusHtml(raw, {
                isBuild,
                fileDir: path.dirname(srcPath),
                filePath: srcPath,
                rootDir
            });
            writeFileSync(destPath, processed, 'utf-8');
            console.log(`cygnus: processed  ${path.relative(process.cwd(), srcPath)}`);
        } else {
            copyFileSync(srcPath, destPath);
        }
    }
};

/**
 * Build the Vite plugin instance. Factory takes optional options and returns
 * a Vite plugin object. Call as: cygnusPlugin({ srcRoot: 'src' })
 */
export const cygnusPlugin = (opts = {}) => {
    const srcRootRel = opts.srcRoot || '.';
    const silent = opts.silent || false;

    const collectedCss = new Set();
    const collectedDirs = new Set();
    let rootDir;
    let resolvedOutDir;

    /**
     * Scan and collect all top-level directories in rootDir,
     * excluding common ignored ones.
     */
    const collectAllDirs = (dir) => {
        try {
            const entries = readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    const dirName = entry.name;
                    if (!['node_modules', '.git', 'dist', 'build', '.vite'].includes(dirName)) {
                        collectedDirs.add(path.join(dir, dirName));
                    }
                }
            }
        } catch (err) {
            console.warn(`cygnus: could not scan directories in ${dir}`);
        }
    };

    return {
        name: 'vite-plugin-cygnus',

        /**
         * Capture the fully resolved Vite config, so we read the real
         * outDir instead of assuming it's always "dist".
         */
        configResolved(config) {
            const projectRoot = path.resolve(config.root);
            rootDir = path.isAbsolute(srcRootRel)
                ? path.resolve(srcRootRel)
                : path.resolve(projectRoot, srcRootRel);
            resolvedOutDir = path.isAbsolute(config.build.outDir)
                ? config.build.outDir
                : path.resolve(config.root, config.build.outDir);
        },

        /**
         * Load to serve .html files as raw text in dev mode.
         */
        load(id) {
            if (!id.endsWith('.html')) return null;

            try {
                const raw = readFileSync(id, 'utf-8');
                return raw;
            } catch (err) {
                return null;
            }
        },

        /**
         * Make dev server to serve non-index .html files as raw text.
         * SECURITY: req.url is untrusted client input. It is decoded and
         * resolved against srcRoot, then verified with safeResolve().
         */
        configureServer(server) {
            return () => {
                server.middlewares.use((req, res, next) => {
                    const isHtmlFile = req.url.endsWith('.html') &&
                        req.url !== '/' &&
                        req.url !== '/index.html' &&
                        !req.url.startsWith('/@');
                    if (!isHtmlFile) return next();

                    let filePath;
                    try {
                        const decodedUrl = decodeURIComponent(req.url.split('?')[0]);
                        const projectRoot = server.config?.root
                            ? path.resolve(server.config.root)
                            : process.cwd();
                        const baseDir = path.isAbsolute(srcRootRel)
                            ? path.resolve(srcRootRel)
                            : path.resolve(projectRoot, srcRootRel);
                        filePath = safeResolve(baseDir, `.${decodedUrl}`, baseDir);
                    } catch (err) {
                        res.statusCode = 403;
                        res.end('Forbidden');
                        return;
                    }

                    try {
                        const raw = readFileSync(filePath, 'utf-8');
                        res.setHeader('Content-Type', 'text/html;charset=UTF-8');
                        res.end(raw);
                    } catch (err) {
                        next();
                    }
                });
            };
        },

        /**
         * Transform the Vite entry point index.html through the Cygnus pipeline.
         * Also collects CSS paths and folder names during a production build.
         */
        transformIndexHtml(html, ctx) {
            const isBuild = ctx.server === undefined;
            const fileDir = path.dirname(ctx.filename);
            const componentRoot = rootDir || path.resolve(fileDir, srcRootRel);

            if (isBuild) {
                for (const css of extractCssLinks(html)) {
                    collectedCss.add(safeResolve(fileDir, css, componentRoot));
                }
                collectAllDirs(componentRoot);
            }

            return processCygnusHtml(html, {
                isBuild,
                fileDir,
                filePath: ctx.filename,
                rootDir: componentRoot
            });
        },

        /**
         * After the bundle is written:
         * - Copy individual CSS files that were referenced in the entry HTML
         * - Walk every collected folder and copy it to dist,
         *   processing any .html files through Cygnus along the way
         */
        closeBundle() {
            const outDir = resolvedOutDir || path.resolve(process.cwd(), 'dist');

            for (const absCss of collectedCss) {
                const rel = path.relative(rootDir, absCss);
                const dest = path.join(outDir, rel);
                mkdirSync(path.dirname(dest), { recursive: true });
                copyFileSync(absCss, dest);
                if (!silent) console.log(`cygnus: copied  ${rel} → dist/${rel}`);
            }

            for (const srcDir of collectedDirs) {
                const rel = path.relative(rootDir, srcDir);
                const destDir = path.join(outDir, rel);
                copyDirWithHtml(srcDir, destDir, true, rootDir);
                if (!silent) console.log(`cygnus: copied folder ${rel} → dist/${rel}`);
            }
        }
    };
};