# Počasie SK – nasadenie na Netlify (pre začiatočníkov)

Web na Netlify, automaticky publikuje 2 články denne s predpoveďou počasia pre Slovensko.

**Žiadna databáza, žiadny PHP server, žiadny cron na hostingu** – všetko rieši Netlify zadarmo.

---

## Najjednoduchšie nasadenie (3 minúty)

### 1. Sprav si konto na GitHub a Netlify
- https://github.com/signup (zadarmo)
- https://app.netlify.com/signup (klikni „Sign up with GitHub" – jedno prihlasovanie)

### 2. Nahraj kód na GitHub
1. Na GitHub klikni **+ → New repository**
2. Meno napr. `pocasie-sk`, daj **Private** (alebo Public), klikni **Create repository**
3. Klikni „uploading an existing file" a **drag & drop celý priečinok `pocasie-netlify`** (alebo všetky súbory z neho)
4. Klikni **Commit changes**

### 3. Pripoj na Netlify
1. V Netlify klikni **Add new site → Import an existing project**
2. Vyber **GitHub** a svoj repozitár `pocasie-sk`
3. Netlify si prečíta `netlify.toml` a všetko nastaví automaticky. Klikni **Deploy**
4. Po ~1 minúte máš web na adrese `nazov-niecoho-12345.netlify.app`

### 4. Nastav heslo (voliteľné, ale odporúčané)
V Netlify dashboarde svojho webu:
- **Site configuration → Environment variables → Add variable**
- Key: `ADMIN_PASSWORD`, Value: `pluska` (alebo čokoľvek silnejšie)
- Klikni **Trigger deploy → Deploy site** v Deploys, aby sa premenná načítala

> Bez tohto kroku má admin defaultné heslo `pluska` (zo zdrojáku).

### 5. Hotovo!
- Otvor `https://tvoj-web.netlify.app/admin`
- Zadaj heslo `pluska` (alebo to čo si nastavil)
- Klikni „🌅 Vygenerovať ranný" – uvidíš prvý článok
- Vráť sa na hlavnú stránku – článok je tam

---

## Ako fungujú automatické články

Netlify má vstavané **Scheduled Functions** (cron). Sú už nakonfigurované:

- **5:00 a 6:00 UTC** (= 7:00 v lete aj v zime) → ranný článok (predpoveď na dnes)
- **14:00 a 15:00 UTC** (= 16:00 v lete aj v zime) → poobedný článok (predpoveď na zajtra)

Funkcia sa spustí v oboch UTC časoch (kvôli prechodu medzi letným a zimným časom), ale druhé spustenie nájde, že článok pre daný deň už existuje, a preskočí ho. **Vždy vznikne presne jeden článok denne pre každý čas, presne o 7:00 a 16:00 SK času.**

---

## Ako fungujú články

- **Ranný (7:00)**: Predpoveď na **dnes** – priebeh dňa, podľa miest.
- **Poobedný (16:00)**: Predpoveď na **zajtrajší deň**.
- Dáta sa berú z **Open-Meteo** (zadarmo, bez API kľúča) pre 8 najväčších miest SR.
- Titulok je vyladený pre **Google Discover**: emotívne slová (Pozor, búrky! / Slnečný deň! / Vytiahnite dáždniky!) + dátum + teplota.
- Každý článok má **Schema.org NewsArticle JSON-LD**, OG/Twitter tagy, canonical URL, sitemap.xml.

---

## Štruktúra projektu

```
pocasie-netlify/
├── netlify.toml              # Konfigurácia Netlify (routing, build)
├── package.json              # NPM balíky (@netlify/blobs)
├── README.md                 # Tento súbor
├── public/                   # Statické súbory (root webu)
│   ├── _redirects            # Backup routing pravidlá
│   └── robots.txt
└── netlify/
    └── functions/
        ├── lib.mjs           # Spoločná knižnica (storage, weather, HTML)
        ├── index.mjs         # HP – zoznam článkov
        ├── clanok.mjs        # Detail článku (/clanok/<slug>)
        ├── admin.mjs         # Admin sekcia (/admin)
        ├── sitemap.mjs       # /sitemap.xml
        ├── cron-morning.mjs  # 5:00+6:00 UTC scheduled
        └── cron-evening.mjs  # 14:00+15:00 UTC scheduled
```

---

## Vlastná doména (voliteľné)

V Netlify dashboarde:
1. **Domain management → Add a domain**
2. Zadaj svoju doménu (napr. `pocasie.sk`)
3. Postupuj podľa pokynov – buď zmeň DNS u svojho registrátora, alebo prenes doménu

Netlify automaticky vybaví HTTPS certifikát zadarmo (Let's Encrypt).

---

## Časté otázky

**Q: Kde sú uložené články?**
A: V **Netlify Blobs** – vstavanom úložisku Netlify. Žiadnu databázu netreba spravovať.

**Q: Koľko to stojí?**
A: Free tier Netlify pokryje malý/stredný projekt:
- 100 GB bandwidth/mesiac
- 125 000 function spustení/mesiac
- 100 GB-hodín function runtime
- Scheduled functions (zadarmo)
- Netlify Blobs do 1 GB zadarmo

**Q: Ako zmením názov stránky alebo zoznam miest?**
A: Uprav `netlify/functions/lib.mjs` (premenné `SITE_NAME`, `SITE_TAGLINE`, `LOCATIONS`), commitni na GitHub, Netlify automaticky preloží.

**Q: Funguje to lokálne?**
A: Áno, ale potrebuješ Netlify CLI:
```bash
npm install -g netlify-cli
cd pocasie-netlify
npm install
netlify dev
```
Otvor `http://localhost:8888`.

**Q: Ako zmením heslo do adminu?**
A: V Netlify dashboarde: **Site configuration → Environment variables → ADMIN_PASSWORD**.

**Q: Ako vyzerá API kľúč v admine?**
A: Pole je pripravené v admine (uloží sa do Netlify Blobs settings). Open-Meteo ho nepotrebuje, ale ak si chceš v budúcnosti pridať OpenWeatherMap alebo iný zdroj, kľúč je už na svojom mieste.
