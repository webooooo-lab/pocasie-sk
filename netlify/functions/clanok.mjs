import { getArticle, pageHead, pageFooter, badgeForType, formatPublished, escapeHtml, htmlResponse, getSiteUrl, SITE_NAME } from "./lib.mjs";

export default async (request) => {
  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") || "").replace(/\/$/, "");
  const siteUrl = getSiteUrl(request);
  if (!slug) {
    return htmlResponse(notFound(siteUrl), 404);
  }
  const article = await getArticle(slug);
  if (!article) {
    return htmlResponse(notFound(siteUrl), 404);
  }
  let html = pageHead({
    title: `${article.title} · ${SITE_NAME}`,
    description: article.summary,
    article, siteUrl,
  });
  html += `<p class="back"><a href="/">← Späť na všetky články</a></p>
    <article class="full card">
      <div class="article-meta">${badgeForType(article.type)}<span>Publikované: ${formatPublished(article.publishedAt)}</span></div>
      <h1>${escapeHtml(article.title)}</h1>
      ${article.content}
    </article>
    <p class="back" style="margin-top:24px"><a href="/">← Všetky články</a></p>`;
  html += pageFooter();
  return htmlResponse(html);
};

function notFound(siteUrl) {
  return pageHead({ title: `Článok nenájdený · ${SITE_NAME}`, description: "Požadovaný článok neexistuje.", siteUrl })
    + `<div class="card empty"><h2>Článok nenájdený</h2><p><a href="/">← Späť na hlavnú stránku</a></p></div>`
    + pageFooter();
}
