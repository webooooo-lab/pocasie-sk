import {
  ADMIN_PASSWORD, listArticles, deleteArticle, generateAndSaveArticle,
  getSetting, setSetting, isLoggedIn, makeSessionCookie, clearSessionCookie,
  pageHead, pageFooter, badgeForType, formatPublished, escapeHtml, htmlResponse,
  getSiteUrl, SITE_NAME,
} from "./lib.mjs";

export default async (request) => {
  const url = new URL(request.url);
  const siteUrl = getSiteUrl(request);

  // LOGOUT
  if (url.searchParams.get("logout")) {
    return htmlResponse(loginPage(siteUrl, ""), 200, { "Set-Cookie": clearSessionCookie(), "Location": "/admin", "Refresh": "0;url=/admin" });
  }

  // LOGIN POST
  if (request.method === "POST" && !isLoggedIn(request)) {
    const form = await request.formData();
    const pwd = form.get("password") || "";
    if (pwd === ADMIN_PASSWORD) {
      return new Response("", {
        status: 303,
        headers: { "Set-Cookie": makeSessionCookie(), "Location": "/admin" },
      });
    }
    return htmlResponse(loginPage(siteUrl, "Nesprávne heslo."));
  }

  // Nie je prihlaseny -> login
  if (!isLoggedIn(request)) {
    return htmlResponse(loginPage(siteUrl, ""));
  }

  // ===== Prihlaseny - akcie =====
  let msg = "", msgType = "";

  if (request.method === "POST") {
    const form = await request.formData();
    const action = form.get("action");

    if (action === "save_settings") {
      await setSetting("api_key", form.get("api_key") || "");
      await setSetting("site_tagline", form.get("site_tagline") || "");
      msg = "Nastavenia uložené."; msgType = "success";
    }
    else if (action === "generate") {
      const type = form.get("type") === "evening" ? "evening" : "morning";
      try {
        const r = await generateAndSaveArticle(type);
        if (r.status === "created") {
          msg = `Článok vytvorený: ${r.title}`; msgType = "success";
        } else {
          msg = `Preskočené: ${r.reason} (${r.forecastDate})`; msgType = "info";
        }
      } catch (e) {
        msg = `Chyba: ${e.message}`; msgType = "error";
      }
    }
    else if (action === "delete") {
      await deleteArticle(form.get("slug") || "");
      msg = "Článok vymazaný."; msgType = "success";
    }
  }

  const articles = await listArticles();
  const apiKey  = await getSetting("api_key");
  const tagline = await getSetting("site_tagline");

  let html = pageHead({ title: `Admin · ${SITE_NAME}`, description: "Administrácia obsahu", siteUrl });
  html += `<div class="admin-nav">
    <strong style="align-self:center">Admin</strong>
    <a href="/">← Pozrieť web</a>
    <a href="/admin?logout=1" style="margin-left:auto;color:#dc2626">Odhlásiť</a>
  </div>`;

  if (msg) html += `<div class="alert ${msgType}">${escapeHtml(msg)}</div>`;

  html += `<div class="card">
    <h2 style="margin-top:0">Generovanie článkov</h2>
    <p class="muted">Štandardne sa články vytvárajú automaticky cron jobom (7:00 a 16:00 CEST). Tu môžeš spustiť manuálne.</p>
    <form method="post" style="display:inline-block">
      <input type="hidden" name="action" value="generate">
      <input type="hidden" name="type" value="morning">
      <button class="btn" type="submit">🌅 Vygenerovať ranný (na dnes)</button>
    </form>
    <form method="post" style="display:inline-block">
      <input type="hidden" name="action" value="generate">
      <input type="hidden" name="type" value="evening">
      <button class="btn" type="submit">🌇 Vygenerovať poobedný (na zajtra)</button>
    </form>
  </div>

  <div class="card">
    <h2 style="margin-top:0">Nastavenia</h2>
    <form method="post">
      <input type="hidden" name="action" value="save_settings">
      <label for="api_key">API kľúč</label>
      <input type="text" id="api_key" name="api_key" value="${escapeHtml(apiKey)}" placeholder="(zatiaľ nepoužívaný – Open-Meteo nevyžaduje kľúč)">
      <p class="muted" style="font-size:.85rem;margin:4px 0 0">Pole je pripravené pre prípad prepnutia na inú API službu (OpenWeatherMap, WeatherAPI, atď.).</p>
      <label for="site_tagline">Tagline / popis stránky</label>
      <input type="text" id="site_tagline" name="site_tagline" value="${escapeHtml(tagline)}">
      <div style="margin-top:14px"><button class="btn" type="submit">Uložiť nastavenia</button></div>
    </form>
  </div>

  <div class="card">
    <h2 style="margin-top:0">Automatické publikovanie</h2>
    <p class="muted">Cron beží automaticky cez Netlify Scheduled Functions:</p>
    <ul>
      <li><strong>7:00 CEST</strong> (5:00 UTC v lete, 6:00 UTC v zime) → ranný článok</li>
      <li><strong>16:00 CEST</strong> (14:00 UTC v lete, 15:00 UTC v zime) → poobedný článok</li>
    </ul>
    <p class="muted">Pre istotu cez DST sa funkcia spúšťa o oboch UTC časoch a duplikáty sa preskočia.</p>
  </div>

  <h2>Publikované články (${articles.length})</h2>`;

  if (articles.length === 0) {
    html += `<p class="muted">Žiadne články.</p>`;
  } else {
    html += `<table class="admin-table">
      <thead><tr><th>Dátum</th><th>Typ</th><th>Titulok</th><th>Predpoveď na</th><th></th></tr></thead><tbody>`;
    for (const a of articles) {
      html += `<tr>
        <td>${formatPublished(a.publishedAt)}</td>
        <td>${badgeForType(a.type)}</td>
        <td><a href="/clanok/${escapeHtml(a.slug)}" target="_blank">${escapeHtml(a.title)}</a></td>
        <td>${escapeHtml(a.forecastDate)}</td>
        <td>
          <form method="post" onsubmit="return confirm('Vymazať tento článok?')" style="margin:0">
            <input type="hidden" name="action" value="delete">
            <input type="hidden" name="slug" value="${escapeHtml(a.slug)}">
            <button class="btn danger" type="submit" style="padding:6px 12px;font-size:.85rem">Vymazať</button>
          </form>
        </td>
      </tr>`;
    }
    html += `</tbody></table>`;
  }

  html += pageFooter();
  return htmlResponse(html);
};

function loginPage(siteUrl, error) {
  let h = pageHead({ title: `Prihlásenie · Admin`, description: "Prihlásenie do admin sekcie", siteUrl });
  h += `<form class="admin-form" method="post" autocomplete="off">
    <h2 style="margin:0 0 8px">Admin – Prihlásenie</h2>
    <p class="muted" style="margin:0 0 16px">Zadaj heslo pre prístup do administrácie.</p>`;
  if (error) h += `<div class="alert error">${escapeHtml(error)}</div>`;
  h += `<label for="password">Heslo</label>
    <input type="password" id="password" name="password" autofocus required>
    <div style="margin-top:18px"><button class="btn" type="submit">Prihlásiť</button></div>
  </form>`;
  h += pageFooter();
  return h;
}
