import { listArticles, pageHead, pageFooter, badgeForType, formatPublished, escapeHtml, htmlResponse, getSiteUrl, SITE_NAME, SITE_TAGLINE } from "./lib.mjs";

export default async (request) => {
  const articles = await listArticles();
  const siteUrl = getSiteUrl(request);
  let html = pageHead({ title: `${SITE_NAME} – Predpoveď počasia`, description: SITE_TAGLINE, siteUrl });

  if (articles.length === 0) {
    html += `<div class="card empty"><h2>Zatiaľ žiadne články</h2>
      <p>Prvý článok pribudne automaticky o 7:00 alebo 16:00 CEST.<br>
      Alebo si ho vygeneruj manuálne v <a href="/admin">admin sekcii</a>.</p></div>`;
  } else {
    for (const a of articles) {
      html += `<article class="card">
        <a class="article-link" href="/clanok/${escapeHtml(a.slug)}">
          <div class="article-meta">${badgeForType(a.type)}<span>${formatPublished(a.publishedAt)}</span></div>
          <h2>${escapeHtml(a.title)}</h2>
          <p class="summary">${escapeHtml(a.summary)}</p>
        </a>
      </article>`;
    }
  }
  html += pageFooter();
  return htmlResponse(html);
};
