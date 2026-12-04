const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const main = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
const nginx = fs.readFileSync(path.join(root, 'nginx.conf'), 'utf8');
const redirects = fs.readFileSync(path.join(root, '_redirects'), 'utf8');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const privacy = fs.readFileSync(path.join(root, 'privacy.html'), 'utf8');
const terms = fs.readFileSync(path.join(root, 'terms.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('the primary SEO surface targets the warm-up planner intent', () => {
    assert.match(html, /<title>Warm-Up Planner for Squat, Bench Press &amp; Deadlift \| PeakLoads<\/title>/);
    assert.match(html, /<meta name="description"[\s\S]*?squat, bench press and deadlift/i);
    assert.match(html, /<h1[^>]*>Warm-Up Planner for Squat, Bench Press &amp; Deadlift<\/h1>/);
    assert.match(html, /id="section-adv-warmup" class="tool-section active"/);
});

test('the page keeps one canonical H1 and avoids unsupported SEO markup', () => {
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.doesNotMatch(html, /<meta name="keywords"/i);
    assert.doesNotMatch(html, /"@type": "FAQPage"/);
    assert.match(html, /<link rel="canonical" href="https:\/\/peakloads\.com\/">/);
});

test('warm-up planner is the application default without changing protocols', () => {
    assert.match(main, /activateSection\('section-adv-warmup'\)/);
    assert.doesNotMatch(main, /seoRoutes/);
    assert.equal(manifest.start_url, '/');
});

test('only the app root and legal pages are canonical sitemap URLs', () => {
    const urls = Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g), match => match[1]);
    assert.deepEqual(urls, [
        'https://peakloads.com/',
        'https://peakloads.com/privacy',
        'https://peakloads.com/terms'
    ]);
    assert.match(privacy, /<link rel="canonical" href="https:\/\/peakloads\.com\/privacy">/);
    assert.match(terms, /<link rel="canonical" href="https:\/\/peakloads\.com\/terms">/);
});

test('retired tool paths permanently redirect to the app root and partner redirect is configured', () => {
    for (const pathName of [
        'squat-1rm-calculator',
        'advanced-1rm-estimator',
        'bench-press-warm-up-planner',
        'squat-warm-up-planner',
        'deadlift-warm-up-planner',
        'rpe-rir-translator'
    ]) {
        assert.match(nginx, new RegExp(pathName));
    }
    assert.match(nginx, /return 301 https:\/\/peakloads\.com\//);
    assert.match(redirects, /^\/crimsonlifters https:\/\/crimsonlifters\.com\/ 301$/m);
});

test('all HTML pages have unique titles, <=155 char descriptions, and zero heading-order skips', () => {
    const pages = ['index.html', 'privacy.html', 'terms.html', '404.html'].map(name => ({
        name,
        content: fs.readFileSync(path.join(root, name), 'utf8')
    }));

    const titles = new Set();
    for (const p of pages) {
        const titleMatch = p.content.match(/<title>([^<]+)<\/title>/i);
        assert.ok(titleMatch, `${p.name} must have a <title>`);
        assert.ok(!titles.has(titleMatch[1]), `Duplicate title found: ${titleMatch[1]}`);
        titles.add(titleMatch[1]);

        const descMatch = p.content.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
        assert.ok(descMatch, `${p.name} must have a meta description`);
        const decodedDesc = descMatch[1].replaceAll('&amp;', '&');
        assert.ok(decodedDesc.length <= 155, `${p.name} description too long (${decodedDesc.length} chars)`);

        const headings = Array.from(p.content.matchAll(/<h([1-6])\b/gi), m => Number(m[1]));
        for (let i = 1; i < headings.length; i++) {
            assert.ok(
                headings[i] <= headings[i - 1] + 1,
                `${p.name} has heading-order skip: h${headings[i - 1]} -> h${headings[i]}`
            );
        }
    }
});

test('GEO infrastructure (robots.txt, llms.txt, llms-full.txt, JSON-LD @graph, Edge Markdown) is configured', () => {
    const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
    const llms = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
    const llmsFull = fs.readFileSync(path.join(root, 'llms-full.txt'), 'utf8');
    const middleware = fs.readFileSync(path.join(root, 'functions', '_middleware.ts'), 'utf8');

    for (const bot of ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
        assert.match(robots, new RegExp(`User-agent: ${bot}`));
    }
    assert.match(robots, /Content-Signal:/);
    assert.match(llms, /https:\/\/peakloads\.com\//);
    assert.match(llmsFull, /Pricing: 100% Free, Client-Side/);
    assert.match(middleware, /text\/markdown/);

    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(jsonLdMatch, 'index.html must contain JSON-LD');
    const graph = JSON.parse(jsonLdMatch[1])['@graph'];
    const types = new Set(graph.map(n => n['@type']));
    for (const expected of ['WebSite', 'Organization', 'Person', 'BreadcrumbList', 'WebApplication']) {
        assert.ok(types.has(expected), `JSON-LD @graph missing ${expected}`);
    }
});
