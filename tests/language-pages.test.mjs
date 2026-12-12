import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const site = 'https://wal-n.github.io/hkid-web/';
const libraryRepo = 'https://github.com/Wal-N/hkid';
const webRepo = 'https://github.com/Wal-N/hkid-web';
const pages = [
  { lang: 'en', ogLocale: 'en_HK', path: '', title: 'HKID Generator & Validator', description: /sample Hong Kong ID card.+check digit.+browser/i },
  { lang: 'zh-HK', ogLocale: 'zh_HK', path: 'zh-hk/', title: '香港身份證號碼產生器及驗證工具', description: /HKID.+測試資料.+校驗碼.+毋須上傳/ },
];

function attributes(source) {
  const values = source.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g);
  return Object.fromEntries(Array.from(values, ([, key, double, single, bare]) => [key, double ?? single ?? bare ?? '']));
}

function tags(html) {
  return Array.from(html.matchAll(/<([\w-]+)\b([^>]*)>/g), ([, tagName, source]) => ({ tagName, ...attributes(source) }));
}

test('language entry pages are discoverable and expose the same fields', async () => {
  const structures = [];
  for (const page of pages) {
    const html = await readFile(new URL('../' + page.path + 'index.html', import.meta.url), 'utf8');
    const elements = tags(html);
    const headSource = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)[1];
    const head = tags(headSource);
    const links = head.filter(tag => tag.tagName === 'link');
    const analytics = head[0];
    assert.deepEqual(analytics, {
      tagName: 'script', type: 'module', src: '/hkid-web/analytics.js',
      'data-google-tag-src': 'https://www.googletagmanager.com/gtm.js?id=GTM-MTSLZZ7V',
    });
    const loaders = elements.filter(tag => tag.tagName === 'script' && (
      tag.src === analytics.src || 'data-google-tag-src' in tag || tag.src?.includes('googletagmanager.com/')
    ));
    assert.equal(loaders.length, 1);
    assert.equal(elements.find(tag => tag.tagName === 'html').lang, page.lang);
    assert.equal(
      head.find(tag => tag.tagName === 'meta' && tag.name === 'google-site-verification')?.content,
      'ezjS1GVEq8dstPbXy7s4DkCRuq6BC5PqHJA57ugJ7FI',
    );
    assert.equal(html.match(/<title\b[^>]*>(.*?)<\/title>/s)[1].trim().replaceAll('&amp;', '&'), page.title);
    const description = head.find(tag => tag.tagName === 'meta' && tag.name === 'description')?.content ?? '';
    assert.match(description, page.description);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:type')?.content, 'website');
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:site_name')?.content, 'HKID Web');
    assert.equal(
      head.find(tag => tag.tagName === 'meta' && tag.property === 'og:title')?.content?.replaceAll('&amp;', '&'),
      page.title,
    );
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:description')?.content, description);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:url')?.content, site + page.path);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:image')?.content, site + 'og-card.png');
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:image:width')?.content, '1200');
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:image:height')?.content, '630');
    assert.ok(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:image:alt')?.content?.length > 10);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.property === 'og:locale')?.content, page.ogLocale);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.name === 'twitter:card')?.content, 'summary_large_image');
    assert.equal(
      head.find(tag => tag.tagName === 'meta' && tag.name === 'twitter:title')?.content?.replaceAll('&amp;', '&'),
      page.title,
    );
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.name === 'twitter:description')?.content, description);
    assert.equal(head.find(tag => tag.tagName === 'meta' && tag.name === 'twitter:image')?.content, site + 'og-card.png');
    assert.deepEqual(links.filter(link => link.rel === 'canonical').map(link => link.href), [site + page.path]);
    assert.deepEqual(
      links.filter(link => link.rel === 'icon').map(({ href, type, sizes }) => ({ href, type, sizes })),
      [
        { href: '/hkid-web/icon.png', type: 'image/png', sizes: '96x96' },
        { href: '/hkid-web/icon.svg', type: 'image/svg+xml', sizes: 'any' },
      ],
    );
    for (const version of pages) {
      assert.deepEqual(links.filter(link => link.rel === 'alternate' && link.hreflang === version.lang)
        .map(link => link.href), [site + version.path]);
    }
    const structuredData = JSON.parse(
      headSource.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i)[1],
    );
    assert.equal(structuredData['@type'], 'WebApplication');
    assert.equal(structuredData.name, page.title);
    assert.equal(structuredData.description, description);
    assert.equal(structuredData.url, site + page.path);
    assert.equal(structuredData.image, site + 'og-card.png');
    assert.equal(structuredData.inLanguage, page.lang);
    assert.equal(structuredData.isBasedOn, libraryRepo);
    assert.deepEqual(structuredData.sameAs, [webRepo, libraryRepo]);

    const other = pages.find(version => version.lang !== page.lang);
    assert.equal(structuredData.alternateName, other.title);
    const switcher = elements.find(tag => tag.id === 'locale-switch');
    assert.equal(switcher.tagName, 'a');
    assert.equal(new URL(switcher.href, site + page.path).href, site + other.path);
    assert.equal(switcher.hreflang, other.lang);
    const visibleLanguage = html.match(/<span data-i18n="language">([^<]+)<\/span>/)[1];
    assert.ok(switcher['aria-label'].includes(visibleLanguage));
    assert.deepEqual(elements.filter(tag => tag.tagName === 'a' && tag.class === 'library-link').map(tag => tag.href), [libraryRepo]);
    assert.deepEqual(elements.filter(tag => tag.tagName === 'a' && tag.class === 'github-link').map(tag => tag.href), [webRepo]);

    const about = html.match(/<details id="about">([\s\S]*?)<\/details>/)[1];
    assert.match(about, /<summary>\s*<span data-i18n="about">[^<]+<\/span>\s*<\/summary>/);
    assert.deepEqual(tags(about).filter(tag => tag.tagName === 'a').map(tag => tag.href), [
      'https://central.sonatype.com/artifact/io.github.wal-n/hkid-utils',
      'https://crates.io/crates/hkid-utils',
      'https://pypi.org/project/hkid-utils/',
      libraryRepo,
    ]);

    const privacy = html.match(/<details id="privacy">([\s\S]*?)<\/details>/)[1];
    assert.match(privacy, /<summary>\s*<span data-i18n="privacy">[^<]+<\/span>\s*<\/summary>/);
    assert.match(privacy, /Google Analytics 4/);
    assert.match(privacy, /https:\/\/policies\.google\.com\/technologies\/partner-sites/);

    const fields = [];
    for (const [, source, content] of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const field = attributes(source)['data-copy'];
      if (!field) continue;
      fields.push(field);
      const children = tags(content);
      const values = children.filter(tag => 'data-value' in tag);
      assert.equal(values.length, 1, field);
      assert.ok(['span', 'div', 'section'].includes(values[0].tagName) && 'data-nosnippet' in values[0], field);
      // renderCard writes textContent here, so field labels must live outside this element.
      assert.match(content, /<(span|div|section)\b[^>]*\sdata-value\b[^>]*>(?:<span data-locale-text><\/span>|[^<]*)<\/\1>/, field);
      assert.ok(children.some(tag => tag['data-i18n'] === field && !('data-nosnippet' in tag)), field);
    }
    assert.ok(fields.includes('number') && fields.includes('summary'));
    assert.equal(elements.filter(tag => 'data-nosnippet' in tag).length, fields.length);
    structures.push({ fields: fields.sort(), labels: elements.map(tag => tag['data-i18n']).filter(Boolean).sort() });
  }
  assert.deepEqual(structures[0], structures[1]);
});

test('localized sitemap lists every entry page with matching hreflang alternates', async () => {
  const sitemap = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
  const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, loc]) => loc);
  assert.deepEqual(locs, pages.map(page => site + page.path));
  for (const [, block] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const alternates = Object.fromEntries(
      Array.from(block.matchAll(/<xhtml:link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\/>/g),
        ([, lang, href]) => [lang, href]),
    );
    assert.deepEqual(alternates, {
      en: site,
      'zh-HK': site + 'zh-hk/',
      'x-default': site,
    });
  }
});
