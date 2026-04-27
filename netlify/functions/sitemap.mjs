import { listArticles, getSiteUrl } from "./lib.mjs";

export default async (request) => {
  const articles = await listArticles();
  const siteUrl = getSiteUrl(request);
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  xml += `  <url><loc>${siteUrl}/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>\n`;
  for (const a of articles) {
    xml += `  <url><loc>${siteUrl}/clanok/${a.slug}</loc><lastmod>${a.publishedAt}</lastmod><priority>0.8</priority></url>\n`;
  }
  xml += `</urlset>\n`;
  return new Response(xml, { status: 200, headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
