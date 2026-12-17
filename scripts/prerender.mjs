/*
 * Static HTML for every page in PRERENDER_PATHS.
 *
 * Runs after `vite build` (client) and `vite build --ssr` (server entry):
 * renders each page with React on the server side of the build and writes
 * it into dist/<path>/index.html, so visitors and crawlers get the content
 * before any JavaScript runs. The browser app then hydrates that HTML.
 * dist/app.html keeps the empty shell for every other path (404, tools).
 */
// Production React (no dev-only warnings or checks) for the server render
process.env.NODE_ENV = 'production';

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
// The client build's index.html is the template; on a re-run (index.html
// already prerendered) the untouched copy in app.html is used instead
const EMPTY_ROOT = '<div id="root"></div>';
let template = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
if (!template.includes(EMPTY_ROOT)) {
  template = await fs.readFile(path.join(dist, 'app.html'), 'utf8').catch(() => template);
}
const { render, PRERENDER_PATHS } = await import(
  pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href
);

if (!template.includes(EMPTY_ROOT)) {
  throw new Error('prerender: <div id="root"></div> not found in dist/index.html');
}

// Route chunk per page: modulepreloaded so it downloads alongside the main
// bundle instead of after it (main.tsx loads it before hydrating)
const manifest = JSON.parse(
  await fs.readFile(path.join(dist, '.vite', 'manifest.json'), 'utf8')
);
const ROUTE_SOURCE = (url) =>
  url === '/projects/dasturi'
    ? 'src/app/baked/dasturi-case.tsx'
    : url === '/projects/fitmeal'
    ? 'src/app/baked/fitmeal-case.tsx'
    : ['/projects/mardi', '/projects/carmall', '/projects/gtcc', '/projects/arena'].includes(url)
    ? 'src/app/baked/social-cases.tsx'
    : url === '/projects/gagua'
    ? 'src/app/baked/gagua-case.tsx'
    : url === '/projects/zummo'
    ? 'src/app/baked/zummo-case.tsx'
    : url === '/projects/scope'
    ? 'src/app/baked/scope-case.tsx'
    : url === '/projects/gv-capital'
    ? 'src/app/baked/gv-case.tsx'
    : url.startsWith('/projects/')
    ? `src/app/components/${url.split('/')[2]}-case-study.tsx`
    : 'src/app/baked/page.tsx';

// The light pages' content is lazy inside the page chunk (src/app/baked/page.tsx):
// each page also preloads its own content chunk, so it hydrates without a wait.
// The home page does not: what is below its drum loads after the drum (home.tsx).
const CONTENT_SOURCE = (url) =>
  url === '/services' || url === '/contact' || url === '/work/social-media-ads' || url === '/work/social-media-motion'
    ? ['src/app/baked/pages.tsx']
    : url === '/work'
    ? ['src/app/baked/work.tsx']
    : url === '/work/ux-ui' || url === '/work/case-studies'
    ? ['src/app/baked/case-studies.tsx']
    : [];

/**
 * The template's Google Fonts stylesheet (Manrope, Syne, Inter, Space Grotesk)
 * and its noscript copy, for pages that set no text in those families. A page
 * that links fonts of its own (Dasturi) keeps the two preconnects.
 */
function withoutGoogleFonts(page, body) {
  let out = page
    .replace(/\s*<!-- Fonts: one combined[\s\S]*?-->/, '')
    .replace(/\s*<link rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Manrope[^>]*>/, '')
    .replace(/\s*<noscript><link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Manrope[^>]*><\/noscript>/, '');
  if (!body.includes('fonts.googleapis.com')) {
    out = out.replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, '');
  }
  if (out.includes('family=Manrope')) throw new Error('prerender: the Google Fonts stylesheet was left in');
  return out;
}

function preloadsFor(url) {
  const files = new Set();
  const walk = (key) => {
    const chunk = manifest[key];
    if (!chunk || chunk.isEntry || files.has(chunk.file)) return;
    files.add(chunk.file);
    (chunk.imports ?? []).forEach(walk);
  };
  const source = ROUTE_SOURCE(url);
  if (!manifest[source]) throw new Error(`prerender: ${source} missing from manifest`);
  walk(source);
  // motion's features: main.tsx loads them before hydrating (src/app/App.tsx)
  walk('src/app/motion-features.ts');
  for (const extra of CONTENT_SOURCE(url)) {
    // a module that is also imported statically elsewhere is listed under its
    // shared chunk's name ("_case-studies.<hash>.js") instead of its path
    const base = extra.split('/').pop().replace(/\.tsx?$/, '');
    const key = manifest[extra] ? extra : Object.keys(manifest).find((k) => k.startsWith(`_${base}.`));
    if (!key) throw new Error(`prerender: ${extra} missing from manifest`);
    walk(key);
  }
  return [...files].map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`).join('\n  ');
}

// Client-only shell for paths without static HTML (/tools/pixel)
await fs.writeFile(path.join(dist, 'app.html'), template);

// Every other unknown path: there is no catch-all rewrite (vercel.json), so
// Vercel serves this file with a real 404 status. The browser app renders
// the Not Found page into it, as before.
await fs.writeFile(
  path.join(dist, '404.html'),
  template
    .replace(/<title>[\s\S]*?<\/title>/, '<title>Page not found | Salome Mosiava</title>')
    .replace(/\s*<!--[^>]*canonical[^>]*-->/, '')
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace('</head>', '  <meta name="robots" content="noindex" />\n</head>')
);

// Page tags from <Helmet> that belong in static HTML. Open Graph and Twitter
// tags are handled apart (OG below), and preconnects are already in the template.
const KEEP = (tag) =>
  !/property="og:|name="twitter:|rel="preconnect"|name="color-scheme"/.test(tag);

function headFrom(helmet) {
  if (!helmet) return '';
  const parts = [helmet.title, helmet.meta, helmet.link, helmet.script].map((p) => p.toString());
  const tags =
    parts.join('').match(/<(title|script)\b[^>]*>[\s\S]*?<\/\1>|<(?:meta|link)\b[^>]*>/g) ?? [];
  return tags.filter(KEEP).join('\n  ');
}

/*
 * Link previews: each inner page shares with its own title, description,
 * address and picture (a case study its own cover, the rest the home wall:
 * src/app/components/seo.tsx). Only the values of the template's tags change,
 * so nothing is added or doubled. Every picture is 1200x630, as the
 * template's og:image:width and og:image:height say.
 */
const OWN = ['og:title', 'og:description', 'og:url', 'og:type', 'og:image', 'twitter:title', 'twitter:description', 'twitter:image'];
/** the page's preview picture has to be a file of this build: a link shared with a missing picture shows none */
async function previewPictureOf(page, url) {
  const src = /<meta property="og:image" content="([^"]*)"/.exec(page)?.[1];
  const file = src && /^https:\/\/samole\.ge(\/og\/[a-z0-9-]+\.jpg)$/.exec(src)?.[1];
  if (!file) throw new Error(`prerender: ${url} has no preview picture from /og (${src})`);
  await fs.access(path.join(dist, file)).catch(() => { throw new Error(`prerender: ${url} shares ${file}, which is not in public/og`); });
  if (!page.includes(`<meta name="twitter:image" content="${src}"`)) throw new Error(`prerender: ${url} has two different preview pictures`);
  return file;
}
function ogFrom(helmet) {
  const meta = helmet ? helmet.meta.toString() : '';
  const out = {};
  for (const key of OWN) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    const tag = meta.match(new RegExp(`<meta\\b[^>]*\\b${attr}="${key}"[^>]*>`));
    const content = tag && tag[0].match(/\bcontent="([^"]*)"/);
    if (content) out[key] = content[1];
  }
  return out;
}
function withOwnPreview(page, og, url) {
  for (const [key, value] of Object.entries(og)) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);
    if (!re.test(page)) throw new Error(`prerender: template has no ${key} tag (${url})`);
    page = page.replace(re, (_m, a, b) => `${a}${value}${b}`);
  }
  return page;
}

for (const url of PRERENDER_PATHS) {
  const { html: raw, helmet } = await render(url);
  // The soft previews behind each picture (src/app/media.ts) come inline,
  // once each, so a page shows every picture at once with no extra request
  const lq = new Map();
  const html = raw.replace(/background-image:url\((\/m\/[^)]+\.lq\.webp)\)/g, (_m, u) => {
    if (!lq.has(u)) lq.set(u, lq.size);
    return `background-image:var(--lq${lq.get(u)})`;
  });
  const lqCss = lq.size
    ? `<style>:root{${(await Promise.all([...lq].map(async ([u, i]) =>
        `--lq${i}:url(data:image/webp;base64,${(await fs.readFile(path.join(dist, u))).toString('base64')})`))).join(';')}}</style>`
    : '';
  if (!html.includes('<main')) throw new Error(`prerender: no <main> in ${url}`);
  // Google Fonts only on the pages whose text uses them (src/app/lib/google-fonts.ts)
  const googleFonts = ['/projects/aurum', '/projects/schenker', '/projects/unispace'].includes(url);
  const head = headFrom(helmet);
  let page = template
    .replace(EMPTY_ROOT, `<div id="root">${html}</div>`)
    .replace('</head>', `  ${preloadsFor(url)}\n  ${lqCss}\n</head>`);
  if (!googleFonts) page = withoutGoogleFonts(page, html);
  // the drum draws its pictures with WebGL, which reads them in CORS mode: a connection of that kind, ready early
  if (url === '/') page = page.replace('<link rel="preconnect" href="https://res.cloudinary.com" />', '<link rel="preconnect" href="https://res.cloudinary.com" />\n  <link rel="preconnect" href="https://res.cloudinary.com" crossorigin />');
  // the home page's first screen sets no text in the display font: it loads with the page, without jumping the queue
  if (url === '/') page = page.replace(/\s*<link rel="preload" href="\/fonts\/loos-wide-black[^>]*>/, '');
  // the work pages' largest first-screen picture is a film's poster, which the browser only finds once
  // the page is laid out (a poster is not in its early scan): ask for it with the page
  if (url === '/work' || url === '/work/case-studies') {
    const poster = /<video[^>]*\sposter="([^"]+)"/.exec(html)?.[1];
    if (poster) page = page.replace('</head>', `  <link rel="preload" as="image" href="${poster}" fetchpriority="high" />\n</head>`);
  }
  if (head) {
    page = page
      .replace(/\s*<title>[\s\S]*?<\/title>/, '')
      .replace(/\s*<meta name="description"[^>]*>/, '')
      .replace(/\s*<link rel="canonical"[^>]*>/, '')
      .replace('</head>', `  ${head}\n</head>`);
  }
  // the home page keeps the template's card exactly as it was
  if (url !== '/') page = withOwnPreview(page, ogFrom(helmet), url);
  const picture = await previewPictureOf(page, url);
  // Georgian pages (/ka…): Georgian lang, their own canonical, and both
  // language versions announced to search engines on every bilingual page
  const isKa = url === '/ka' || url.startsWith('/ka/');
  const enPath = isKa ? url.replace(/^\/ka/, '') || '/' : url;
  // Georgian is built but not published yet: flip to true with the /ka routes
  const bilingual = false && !enPath.startsWith('/projects/');
  if (isKa) {
    page = page
      .replace(/<html lang="[^"]*"/, '<html lang="ka"')
      .replace(/(<link rel="canonical" href="https:\/\/samole\.ge)([^"]*)"/, (_m, a, p) => `${a}${p === '/' || p === '' ? '/ka' : '/ka' + p}"`);
  }
  if (bilingual) {
    const enUrl = `https://samole.ge${enPath === '/' ? '/' : enPath}`;
    const kaUrl = `https://samole.ge${enPath === '/' ? '/ka' : '/ka' + enPath}`;
    page = page.replace('</head>', `  <link rel="alternate" hreflang="en" href="${enUrl}" />\n  <link rel="alternate" hreflang="ka" href="${kaUrl}" />\n  <link rel="alternate" hreflang="x-default" href="${enUrl}" />\n</head>`);
  }
  const file = url === '/' ? path.join(dist, 'index.html') : path.join(dist, url, 'index.html');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, page);
  console.log(`prerendered ${url.padEnd(28)} ${(Buffer.byteLength(page) / 1024).toFixed(1).padStart(6)} kB  ${picture}`);
}

/*
 * The sitemap lists every page that has static HTML, so a new case study is
 * in it as soon as it is in PRERENDER_PATHS (src/app/routes.ts).
 */
const priority = (u) => (u === '/' ? '1.0' : u === '/services' || u === '/contact' ? '0.8' : '0.9');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PRERENDER_PATHS.map((u) => `  <url><loc>https://samole.ge${u}</loc><changefreq>monthly</changefreq><priority>${priority(u)}</priority></url>`).join('\n')}
</urlset>
`;
await fs.writeFile(path.join(dist, 'sitemap.xml'), sitemap);
console.log(`sitemap.xml                  ${PRERENDER_PATHS.length} pages`);
