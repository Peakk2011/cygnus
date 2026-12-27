import { highlightDocs } from './highlight.js';

highlightDocs();

const app = document.querySelector('#app');

if (app) {
    new MutationObserver(highlightDocs).observe(app, {
        childList: true,
        subtree: true
    });
}