// ==========================================================
//  ZDIELANA KNIZNICA - storage, API, HTML
// ==========================================================
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

// ---- KONFIGURACIA -----------------------------------------
export const SITE_NAME    = "Počasie SK";
export const SITE_TAGLINE = "Aktuálne počasie a predpovede pre Slovensko";
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "pluska";

export const LOCATIONS = [
  { name: "Bratislava",      lat: 48.1486, lon: 17.1077 },
  { name: "Košice",          lat: 48.7164, lon: 21.2611 },
  { name: "Žilina",          lat: 49.2237, lon: 18.7398 },
  { name: "Banská Bystrica", lat: 48.7395, lon: 19.1535 },
  { name: "Poprad",          lat: 49.0594, lon: 20.2982 },
  { name: "Nitra",           lat: 48.3061, lon: 18.0867 },
  { name: "Prešov",          lat: 48.9966, lon: 21.2393 },
  { name: "Trnava",          lat: 48.3774, lon: 17.5882 },
];

// ---- STORAGE (Netlify Blobs) ------------------------------
const articlesStore = () => getStore({ name: "articles", consistency: "strong" });
const settingsStore = () => getStore({ name: "settings", consistency: "strong" });

export async function listArticles() {
  const idx = await settingsStore().get("index", { type: "json" });
  return Array.isArray(idx) ? idx : [];
}

export async function getArticle(slug) {
  return await articlesStore().get(slug, { type: "json" });
}

export async function saveArticle(article) {
  await articlesStore().setJSON(article.slug, article);
  const idx = await listArticles();
  // pridaj na zaciatok ak neexistuje
  const filtered = idx.filter(a => a.slug !== article.slug);
  filtered.unshift({
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    type: article.type,
    forecastDate: article.forecastDate,
    publishedAt: article.publishedAt,
  });
  await settingsStore().setJSON("index", filtered.slice(0, 500));
}

export async function deleteArticle(slug) {
  await articlesStore().delete(slug);
  const idx = await listArticles();
  await settingsStore().setJSON("index", idx.filter(a => a.slug !== slug));
}

export async function getSetting(key, def = "") {
  const v = await settingsStore().get(`s_${key}`);
  return v === null || v === undefined ? def : v;
}

export async function setSetting(key, value) {
  await settingsStore().set(`s_${key}`, String(value ?? ""));
}

// ---- AUTH (cookie session) --------------------------------
function sign(payload) {
  return crypto.createHmac("sha256", ADMIN_PASSWORD).update(payload).digest("hex");
}

export function makeSessionCookie() {
  const payload = "admin." + Date.now();
  const sig = sign(payload);
  const value = `${payload}.${sig}`;
  // 7 dni
  return `admin_session=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${60 * 60 * 24 * 7}`;
}

export function clearSessionCookie() {
  return `admin_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export function isLoggedIn(request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const m = cookieHeader.match(/admin_session=([^;]+)/);
  if (!m) return false;
  const value = m[1];
  const lastDot = value.lastIndexOf(".");
  if (lastDot < 0) return false;
  const payload = value.slice(0, lastDot);
  const sig = value.slice(lastDot + 1);
  if (!payload.startsWith("admin.")) return false;
  const expected = sign(payload);
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"));
  } catch { return false; }
}

// ---- OPEN-METEO API ---------------------------------------
export async function fetchWeather(lat, lon) {
  const url = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${lat}&longitude=${lon}`
    + "&hourly=temperature_2m,precipitation_probability,weathercode,windspeed_10m"
    + "&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,windspeed_10m_max"
    + "&timezone=Europe%2FBratislava&forecast_days=2";
  const r = await fetch(url, { headers: { "User-Agent": "PocasieSK/1.0" } });
  if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`);
  return await r.json();
}

export async function fetchAllLocations() {
  const results = await Promise.all(LOCATIONS.map(async (loc) => {
    try {
      const data = await fetchWeather(loc.lat, loc.lon);
      return { location: loc, data };
    } catch (e) {
      console.warn(`Skipping ${loc.name}: ${e.message}`);
      return null;
    }
  }));
  return results.filter(Boolean);
}

// ---- WEATHER CODE -> SLOVENSKY -----------------------------
const WCODE_TEXT = {
  0:"jasno",1:"prevažne jasno",2:"polooblačno",3:"zamračené",
  45:"hmla",48:"mrznúca hmla",
  51:"slabé mrholenie",53:"mrholenie",55:"silné mrholenie",
  56:"mrznúce mrholenie",57:"silné mrznúce mrholenie",
  61:"slabý dážď",63:"dážď",65:"silný dážď",
  66:"mrznúci dážď",67:"silný mrznúci dážď",
  71:"slabé sneženie",73:"sneženie",75:"husté sneženie",77:"snehové zrná",
  80:"dažďové prehánky",81:"silné prehánky",82:"prudké prehánky",
  85:"snehové prehánky",86:"silné snehové prehánky",
  95:"búrka",96:"búrka s krupobitím",99:"silná búrka s krupobitím",
};

export function codeText(c) { return WCODE_TEXT[c] || "premenlivé počasie"; }

export function codeEmoji(c) {
  if (c === 0) return "☀️";
  if (c <= 2) return "🌤️";
  if (c === 3) return "☁️";
  if ([45,48].includes(c)) return "🌫️";
  if (c >= 51 && c <= 57) return "🌦️";
  if (c >= 61 && c <= 67) return "🌧️";
  if (c >= 71 && c <= 77) return "🌨️";
  if (c >= 80 && c <= 82) return "🌧️";
  if (c >= 85 && c <= 86) return "🌨️";
  if (c >= 95) return "⛈️";
  return "🌥️";
}

// ---- HELPERS -----------------------------------------------
export function slugify(s) {
  return s.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const MONTHS = ["januára","februára","marca","apríla","mája","júna","júla","augusta","septembra","októbra","novembra","decembra"];
const DAYS = ["nedeľa","pondelok","utorok","streda","štvrtok","piatok","sobota"];

export function formatSlovakDate(iso) {
  const d = new Date(iso + "T12:00:00+02:00");
  return `${DAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatPublished(iso) {
  const d = new Date(iso);
  const opts = { day:"numeric", month:"numeric", year:"numeric", hour:"2-digit", minute:"2-digit", timeZone: "Europe/Bratislava" };
  return new Intl.DateTimeFormat("sk-SK", opts).format(d).replace(",", " ·");
}

export function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#39;");
}

// ---- DNES / ZAJTRA (v Europe/Bratislava) -------------------
export function todayInBratislava() {
  return new Intl.DateTimeFormat("en-CA", { timeZone:"Europe/Bratislava" }).format(new Date()); // YYYY-MM-DD
}
export function tomorrowInBratislava() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return new Intl.DateTimeFormat("en-CA", { timeZone:"Europe/Bratislava" }).format(d);
}

// ---- AGREGACIA --------------------------------------------
function aggregateForDay(allLoc, dayIndex) {
  const maxT = [], minT = [], pp = [], wind = [], codes = [];
  const cities = [];
  for (const e of allLoc) {
    const d = e.data?.daily;
    if (!d) continue;
    const mx = d.temperature_2m_max?.[dayIndex];
    const mn = d.temperature_2m_min?.[dayIndex];
    const p  = d.precipitation_probability_max?.[dayIndex];
    const w  = d.windspeed_10m_max?.[dayIndex];
    const c  = d.weathercode?.[dayIndex];
    if (mx != null) maxT.push(mx);
    if (mn != null) minT.push(mn);
    if (p  != null) pp.push(p);
    if (w  != null) wind.push(w);
    if (c  != null) codes.push(c);
    cities.push({
      name: e.location.name, min: mn, max: mx, code: c, pp: p, wind: w,
      sunrise: d.sunrise?.[dayIndex], sunset: d.sunset?.[dayIndex],
    });
  }
  let dominant = null;
  if (codes.length) {
    const counts = {};
    for (const c of codes) counts[c] = (counts[c] || 0) + 1;
    dominant = Number(Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0]);
  }
  return {
    minTemp: minT.length ? Math.min(...minT) : null,
    maxTemp: maxT.length ? Math.max(...maxT) : null,
    avgMax:  maxT.length ? maxT.reduce((a,b)=>a+b,0)/maxT.length : null,
    precipMax: pp.length ? Math.max(...pp) : null,
    windMax:   wind.length ? Math.max(...wind) : null,
    dominantCode: dominant,
    cities,
  };
}

// ---- TITULOK (Google Discover optimalizovany) -------------
function makeHeadline(type, forecastDate, agg) {
  const code = agg.dominantCode ?? 0;
  const maxT = agg.maxTemp != null ? Math.round(agg.maxTemp) : null;
  const minT = agg.minTemp != null ? Math.round(agg.minTemp) : null;
  const pp   = agg.precipMax ?? 0;
  const wind = agg.windMax ?? 0;
  const emoji = codeEmoji(code);
  const den = formatSlovakDate(forecastDate);
  const kedy = type === "morning" ? "Dnes" : "Zajtra";

  const isStorm = code >= 95;
  const isRain  = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const isSnow  = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);
  const isSunny = code <= 1;
  const isFog   = [45,48].includes(code);
  const isHot   = maxT != null && maxT >= 28;
  const isCold  = maxT != null && maxT <= 5;
  const isWindy = wind >= 50;

  if (isStorm)              return `${emoji} Pozor, búrky! ${kedy} (${den}) udrú prehánky aj vietor, teploty do ${maxT} °C`;
  if (isHot)                return `${emoji} ${kedy} bude horúco: Teploty na Slovensku vystúpia až na ${maxT} °C`;
  if (isSnow)               return `${emoji} ${kedy} prichádza sneh: Predpoveď počasia na ${den}`;
  if (isRain && pp >= 70)   return `${emoji} Vytiahnite dáždniky! ${kedy} bude pršať takmer všade, max. ${maxT} °C`;
  if (isRain)               return `${emoji} ${kedy} (${den}): Premenlivé počasie s prehánkami, teploty do ${maxT} °C`;
  if (isFog)                return `${emoji} ${kedy} ráno hmly, popoludní lepšie. Predpoveď počasia na ${den}`;
  if (isCold)               return `${emoji} Studený deň pred nami: ${kedy} teploty len do ${maxT} °C`;
  if (isWindy)              return `${emoji} Veterno! ${kedy} bude fúkať až ${wind} km/h, teploty do ${maxT} °C`;
  if (isSunny)              return `${emoji} Slnečný deň! ${kedy} (${den}) si užijeme až ${maxT} °C`;
  const opis = codeText(code);
  return `${emoji} Predpoveď počasia na ${den}: ${opis.charAt(0).toUpperCase() + opis.slice(1)}, teploty ${minT}–${maxT} °C`;
}

function makeSummary(type, forecastDate, agg) {
  const kedy = type === "morning" ? "Dnes" : "Zajtra";
  const code = agg.dominantCode ?? 0;
  const opis = codeText(code);
  const maxT = agg.maxTemp != null ? Math.round(agg.maxTemp) : "?";
  const minT = agg.minTemp != null ? Math.round(agg.minTemp) : "?";
  const pp   = agg.precipMax != null ? Math.round(agg.precipMax) : 0;
  const den  = formatSlovakDate(forecastDate);
  let s = `${kedy} (${den}) bude na Slovensku ${opis}. Teploty ${minT} až ${maxT} °C`;
  if (pp >= 50) s += `, pravdepodobnosť zrážok až ${pp} %`;
  s += `. Detailná predpoveď podľa miest v článku.`;
  return s.slice(0, 280);
}

function makeContent(type, forecastDate, agg, allLoc) {
  const den = formatSlovakDate(forecastDate);
  const kedy = type === "morning" ? "Dnes" : "Zajtra";
  const code = agg.dominantCode ?? 0;
  const opis = codeText(code);
  const maxT = agg.maxTemp != null ? Math.round(agg.maxTemp) : null;
  const minT = agg.minTemp != null ? Math.round(agg.minTemp) : null;
  const avgMax = agg.avgMax != null ? Math.round(agg.avgMax) : null;
  const pp   = agg.precipMax != null ? Math.round(agg.precipMax) : 0;
  const wind = agg.windMax != null ? Math.round(agg.windMax) : 0;

  let lead = `<p class="lead"><strong>${kedy}</strong>, ${den}, prinesie na Slovensku ${opis}. `
    + `Najvyššie denné teploty sa budú pohybovať okolo <strong>${avgMax} °C</strong>, `
    + `pričom najteplejšie bude až <strong>${maxT} °C</strong>. `;
  if (pp >= 50)      lead += `Pravdepodobnosť zrážok dosahuje na niektorých miestach <strong>${pp} %</strong>, preto sa oplatí vziať si dáždnik. `;
  else if (pp >= 20) lead += `Miestami nemožno vylúčiť slabé prehánky (do ${pp} %). `;
  else               lead += `Zrážky sa nateraz neočakávajú. `;
  lead += `Vietor bude dosahovať v nárazoch až <strong>${wind} km/h</strong>.</p>`;

  // Casti dna
  let parts = "";
  const first = allLoc[0];
  if (first?.data?.hourly) {
    const h = first.data.hourly;
    const findIdx = (hour) => h.time.findIndex(t => t.startsWith(forecastDate) && parseInt(t.slice(11,13),10) === hour);
    const part = (idx, label) => {
      if (idx < 0) return "";
      const t = Math.round(h.temperature_2m[idx]);
      const c = h.weathercode[idx];
      return `<li><strong>${label}:</strong> ${codeEmoji(c)} ${codeText(c)}, okolo ${t} °C</li>`;
    };
    parts = `<h2>Priebeh dňa</h2><ul class="day-parts">`
      + part(findIdx(7),  "Ráno (7:00)")
      + part(findIdx(13), "Popoludnie (13:00)")
      + part(findIdx(19), "Večer (19:00)")
      + `</ul>`;
  }

  // Tabulka miest
  let cities = `<h2>Predpoveď podľa miest</h2><div class="table-wrap"><table class="cities">`
    + `<thead><tr><th>Mesto</th><th>Počasie</th><th>Min</th><th>Max</th><th>Zrážky</th></tr></thead><tbody>`;
  for (const c of agg.cities) {
    const mn = c.min != null ? `${Math.round(c.min)} °C` : "–";
    const mx = c.max != null ? `${Math.round(c.max)} °C` : "–";
    const ppS = c.pp != null ? `${Math.round(c.pp)} %` : "–";
    const cd = c.code ?? 0;
    cities += `<tr><td><strong>${escapeHtml(c.name)}</strong></td>`
      + `<td>${codeEmoji(cd)} ${codeText(cd)}</td>`
      + `<td>${mn}</td><td>${mx}</td><td>${ppS}</td></tr>`;
  }
  cities += `</tbody></table></div>`;

  // Slnko
  let sun = "";
  if (agg.cities[0]?.sunrise && agg.cities[0]?.sunset) {
    const fmt = iso => new Intl.DateTimeFormat("sk-SK", {hour:"2-digit",minute:"2-digit",timeZone:"Europe/Bratislava"}).format(new Date(iso));
    sun = `<h2>Slnko</h2><p>🌅 Východ slnka: <strong>${fmt(agg.cities[0].sunrise)}</strong> &nbsp;·&nbsp; 🌇 Západ slnka: <strong>${fmt(agg.cities[0].sunset)}</strong> (Bratislava)</p>`;
  }

  let zaver = `<h2>Zhrnutie</h2><p>${kedy} (${den}) prinesie na Slovensku ${opis} s teplotami od <strong>${minT} °C</strong> do <strong>${maxT} °C</strong>. `;
  if (pp >= 50)   zaver += "Počítajte so zrážkami a vezmite si dáždnik. ";
  if (wind >= 50) zaver += "Pozor na silnejší vietor. ";
  zaver += "Sledujte naše ranné a popoludňajšie aktualizácie predpovede počasia.</p>";

  return lead + parts + cities + sun + zaver;
}

// ---- HLAVNA: vytvor a uloz clanok -------------------------
export async function generateAndSaveArticle(type) {
  if (type !== "morning" && type !== "evening") throw new Error("type musi byt morning alebo evening");
  const forecastDate = type === "morning" ? todayInBratislava() : tomorrowInBratislava();
  const dayIndex = type === "morning" ? 0 : 1;

  // Anti-duplikat: pozri index
  const idx = await listArticles();
  if (idx.some(a => a.type === type && a.forecastDate === forecastDate)) {
    return { status: "skipped", reason: "Clanok pre tento den uz existuje", forecastDate };
  }

  const allLoc = await fetchAllLocations();
  if (allLoc.length === 0) throw new Error("Nepodarilo sa stiahnut weather data");

  const agg = aggregateForDay(allLoc, dayIndex);
  const title   = makeHeadline(type, forecastDate, agg);
  const summary = makeSummary(type, forecastDate, agg);
  const content = makeContent(type, forecastDate, agg, allLoc);

  const baseSlug = slugify((type === "morning" ? "pocasie-dnes-" : "pocasie-zajtra-") + forecastDate);
  let slug = baseSlug, n = 2;
  while (await getArticle(slug)) slug = `${baseSlug}-${n++}`;

  const article = {
    slug, type, forecastDate, title, summary, content,
    publishedAt: new Date().toISOString(),
  };
  await saveArticle(article);
  return { status: "created", slug, title };
}

// ==========================================================
//  HTML SABLONY
// ==========================================================
export function pageHead({ title, description, article = null, siteUrl }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const canonical = article ? `${siteUrl}/clanok/${article.slug}` : `${siteUrl}/`;
  const ogType = article ? "article" : "website";
  let jsonLd = "";
  if (article) {
    const data = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: article.title,
      description: article.summary,
      datePublished: article.publishedAt,
      dateModified: article.publishedAt,
      author: { "@type": "Organization", name: SITE_NAME },
      publisher: {
        "@type": "Organization", name: SITE_NAME,
        logo: { "@type": "ImageObject", url: `${siteUrl}/logo.png` },
      },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      articleSection: "Počasie",
      keywords: `počasie, predpoveď, Slovensko, ${article.type}`,
    };
    jsonLd = `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
  }
  return `<!DOCTYPE html>
<html lang="sk">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${t}</title>
<meta name="description" content="${d}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">
<meta property="og:locale" content="sk_SK">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="theme-color" content="#0a84ff">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E%E2%98%80%EF%B8%8F%3C/text%3E%3C/svg%3E">
${jsonLd}
<style>
:root{--bg:#f6f8fb;--card:#fff;--text:#0f172a;--muted:#64748b;--accent:#0a84ff;--border:#e2e8f0}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
header.site{background:linear-gradient(135deg,#0a84ff,#0066cc);color:#fff;padding:24px 16px;box-shadow:0 2px 12px rgba(0,0,0,.08)}
header.site .wrap{max-width:980px;margin:0 auto}
header.site h1{margin:0;font-size:1.5rem}
header.site h1 a{color:#fff}
header.site .tagline{margin:4px 0 0;font-size:.9rem;opacity:.85}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}
footer.site{max-width:980px;margin:0 auto;padding:32px 16px;color:var(--muted);font-size:.85rem;text-align:center;border-top:1px solid var(--border);margin-top:32px}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px;margin-bottom:16px;transition:.15s}
.card:hover{transform:translateY(-2px);box-shadow:0 6px 20px rgba(15,23,42,.06)}
.article-link{display:block;color:inherit;text-decoration:none}
.article-link h2{margin:0 0 8px;font-size:1.35rem;line-height:1.25}
.article-meta{color:var(--muted);font-size:.85rem;margin-bottom:8px;display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.75rem;font-weight:600}
.badge.morning{background:#fff4d6;color:#7a5800}
.badge.evening{background:#dde7ff;color:#0a3d91}
.summary{color:var(--muted);margin:0}
article.full h1{font-size:2rem;line-height:1.2;margin:8px 0 12px}
article.full .lead{font-size:1.1rem;color:#1f2937}
article.full h2{font-size:1.25rem;margin-top:32px;border-bottom:1px solid var(--border);padding-bottom:6px}
article.full ul.day-parts{list-style:none;padding:0;margin:0}
article.full ul.day-parts li{padding:10px 14px;background:#f9fafb;border-radius:10px;margin-bottom:8px}
.table-wrap{overflow-x:auto}
table.cities{width:100%;border-collapse:collapse;margin-top:8px;font-size:.95rem}
table.cities th,table.cities td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--border)}
table.cities th{background:#f1f5f9;font-weight:600;font-size:.85rem;text-transform:uppercase;letter-spacing:.03em;color:var(--muted)}
.empty{padding:40px;text-align:center;color:var(--muted)}
.btn{display:inline-block;padding:10px 18px;background:var(--accent);color:#fff;border-radius:10px;font-weight:600;border:none;cursor:pointer;font-size:.95rem;text-decoration:none}
.btn:hover{background:#0066cc;text-decoration:none}
.btn.danger{background:#ef4444}
.back{color:var(--muted);font-size:.9rem}
.admin-form{background:#fff;border:1px solid var(--border);border-radius:14px;padding:24px;max-width:480px;margin:48px auto}
.admin-form label{display:block;font-weight:600;margin:14px 0 6px}
.admin-form input{width:100%;padding:11px 14px;border:1px solid var(--border);border-radius:10px;font-size:1rem;font-family:inherit}
.alert{padding:12px 16px;border-radius:10px;margin-bottom:16px;font-size:.95rem}
.alert.error{background:#fee2e2;color:#991b1b}
.alert.success{background:#d1fae5;color:#065f46}
.alert.info{background:#e0f2fe;color:#075985}
.admin-table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--border);border-radius:14px;overflow:hidden}
.admin-table th,.admin-table td{padding:12px 14px;text-align:left;border-bottom:1px solid var(--border)}
.admin-table th{background:#f8fafc;font-size:.8rem;text-transform:uppercase;color:var(--muted)}
.admin-nav{display:flex;gap:12px;flex-wrap:wrap;margin:0 0 24px;padding:12px;background:#fff;border:1px solid var(--border);border-radius:12px}
.muted{color:var(--muted)}
@media(max-width:640px){header.site h1{font-size:1.2rem}article.full h1{font-size:1.5rem}}
</style>
</head>
<body>
<header class="site"><div class="wrap">
<h1><a href="/">☀️ ${escapeHtml(SITE_NAME)}</a></h1>
<div class="tagline">${escapeHtml(SITE_TAGLINE)}</div>
</div></header>
<main>`;
}

export function pageFooter() {
  return `</main>
<footer class="site">
&copy; ${new Date().getFullYear()} ${escapeHtml(SITE_NAME)} · Dáta: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a>
&nbsp;·&nbsp; <a href="/admin">Admin</a>
</footer>
</body></html>`;
}

export function badgeForType(type) {
  return type === "morning"
    ? '<span class="badge morning">Ráno</span>'
    : '<span class="badge evening">Poobede</span>';
}

export function htmlResponse(html, statusCode = 200, extraHeaders = {}) {
  return new Response(html, {
    status: statusCode,
    headers: { "Content-Type": "text/html; charset=utf-8", ...extraHeaders },
  });
}

export function getSiteUrl(request) {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}
