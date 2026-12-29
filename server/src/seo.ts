/*
 * What search engines and link previews need with the site's full address, which only the server knows (PUBLIC_URL).
 * `publicUrl` is an origin without a final slash.
 */

export interface PublicPage {
  path: string;
  /** The built file, in the static folder. */
  file: string;
  /** Only for pages that exist once per language. */
  lang?: string;
}

/** The pages search engines may index. The service worker (client/public/sw.js) also names the rules pages. */
export const PUBLIC_PAGES: PublicPage[] = [
  { path: '/', file: 'index.html' },
  { path: '/regras', file: 'regras.html', lang: 'pt' },
  { path: '/rules', file: 'rules.html', lang: 'en' },
];

/** The page's tags with a full address. Without `page` it is a room link or an unknown address. */
export function headTags(publicUrl: string, page?: PublicPage): string {
  const tags = [
    `<meta property="og:image" content="${publicUrl}/og-image.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="Pocket Shot" />',
  ];
  // on a room link an address would make the preview open that page instead of the room
  if (page) {
    tags.push(
      `<meta property="og:url" content="${publicUrl}${page.path}" />`,
      `<link rel="canonical" href="${publicUrl}${page.path}" />`,
    );
  }
  // each language version names all of them, itself included
  if (page?.lang) {
    for (const { path, lang } of PUBLIC_PAGES)
      if (lang) tags.push(`<link rel="alternate" hreflang="${lang}" href="${publicUrl}${path}" />`);
  }
  return tags.join('\n');
}

/** Room links are not listed here: a crawler has to read them to see that they must not be indexed. */
export function robotsTxt(publicUrl?: string): string {
  const rules = 'User-agent: *\nDisallow: /api/\n';
  return publicUrl ? `${rules}\nSitemap: ${publicUrl}/sitemap.xml\n` : rules;
}

export function sitemapXml(publicUrl: string): string {
  const urls = PUBLIC_PAGES.map((page) => `  <url><loc>${publicUrl}${page.path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}
