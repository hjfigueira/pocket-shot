/*
 * What search engines and link previews need with the site's full address, which only the server knows (PUBLIC_URL).
 * `publicUrl` is an origin without a final slash.
 */

/** The page's tags with a full address. */
export function headTags(publicUrl: string, isHome: boolean): string {
  const image = `<meta property="og:image" content="${publicUrl}/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Pocket Shot" />`;
  // on a room link these would make the preview open the home screen instead of the room
  if (!isHome) return image;
  return `${image}
<meta property="og:url" content="${publicUrl}/" />
<link rel="canonical" href="${publicUrl}/" />`;
}

/** Room links are not listed here: a crawler has to read them to see that they must not be indexed. */
export function robotsTxt(publicUrl?: string): string {
  const rules = 'User-agent: *\nDisallow: /api/\n';
  return publicUrl ? `${rules}\nSitemap: ${publicUrl}/sitemap.xml\n` : rules;
}

export function sitemapXml(publicUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${publicUrl}/</loc></url>
</urlset>
`;
}
