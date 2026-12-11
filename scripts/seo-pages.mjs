// Builds static, crawlable pages at build time so Google can index each song
// on pvsmusic.com itself (the React app only renders in the browser):
//   /song/<videoId>   one page per full-length song
//   /hindi-songs, /english-songs, /spanish-songs   language hubs
// plus a complete sitemap.xml and robots.txt.
// Files are written as <name>.html; vercel.json "cleanUrls" serves them
// without the extension.

import fs from "node:fs";
import path from "node:path";

let ROMAN = {};
const rom = (s) => ROMAN[s.title] || "";
const fullTitle = (s) => (rom(s) ? `${s.title} (${rom(s)})` : s.title);

export const SITE = "https://www.pvsmusic.com";
const YT_CHANNEL = "https://www.youtube.com/@pvs4001";
const LANGS = ["hindi", "english", "spanish"];

export const LANG = {
  hindi: {
    code: "hi",
    name: "Hindi",
    slug: "hindi-songs",
    hubTitle: "Original Hindi Songs – PVS Music | New Bollywood-Style Songs",
    hubH1: "Original Hindi Songs",
    hubDesc: (n) =>
      `${n} original Hindi songs by PVS Music – Bollywood soul, romantic melodies and classical Raaga. No covers, no remixes. Listen free on YouTube.`,
    songDesc: (t) =>
      `"${t}" – PVS Music का ओरिजिनल हिंदी गाना। Original Hindi song by PVS Music with Bollywood soul. Watch the full song free on YouTube.`,
    label: "Original Hindi song",
  },
  english: {
    code: "en",
    name: "English",
    slug: "english-songs",
    hubTitle: "Original English Songs – PVS Music",
    hubH1: "Original English Songs",
    hubDesc: (n) =>
      `${n} original English songs by PVS Music – heartfelt pop and ballads. No covers, no remixes. Listen free on YouTube.`,
    songDesc: (t) =>
      `"${t}" is an original English song by PVS Music. Watch the full song free on YouTube.`,
    label: "Original English song",
  },
  spanish: {
    code: "es",
    name: "Spanish",
    slug: "spanish-songs",
    hubTitle: "Canciones Originales en Español – PVS Music",
    hubH1: "Canciones originales en español",
    hubDesc: (n) =>
      `${n} canciones originales en español de PVS Music – pop latino y baladas románticas. Sin covers ni remixes. Escúchalas gratis en YouTube.`,
    songDesc: (t) =>
      `"${t}" – canción original en español de PVS Music. Original Spanish song. Escúchala completa gratis en YouTube.`,
    label: "Canción original en español",
  },
};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ld = (obj) =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const songPath = (id) => `/song/${id}`;
const fmtViews = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}K` : String(n));

const CSS = `
:root{--gold:#c9a84c;--gold-l:#e4c06e;--bg:#0a0a0c;--card:#161619;--border:rgba(201,168,76,.2);--text:#f0ece4;--muted:#7a7570}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'DM Sans',system-ui,-apple-system,'Segoe UI',sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
a{color:inherit;text-decoration:none}
header{border-bottom:1px solid var(--border);padding:18px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.brand{font-weight:700;font-size:20px;color:var(--gold);letter-spacing:.5px}
nav{display:flex;gap:18px;flex-wrap:wrap}nav a{color:var(--muted);font-size:14px}nav a:hover{color:var(--gold)}
main{max-width:960px;margin:0 auto;padding:32px 20px 64px}
.crumbs{font-size:13px;color:var(--muted);margin-bottom:14px}.crumbs a:hover{color:var(--gold)}
h1{font-size:clamp(26px,5vw,40px);line-height:1.2;margin-bottom:8px}
.sub{color:var(--muted);margin-bottom:24px}
.player{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000;border:1px solid var(--border);cursor:pointer}
.player img{width:100%;height:100%;object-fit:cover;opacity:.85}
.player .play{position:absolute;inset:0;margin:auto;width:76px;height:76px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center}
.player .play:after{content:"";border-left:24px solid #0a0a0c;border-top:15px solid transparent;border-bottom:15px solid transparent;margin-left:6px}
.player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.btns{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0 36px}
.btn{padding:11px 20px;border-radius:999px;font-weight:600;font-size:15px}
.btn.primary{background:var(--gold);color:#0a0a0c}.btn.ghost{border:1px solid var(--border);color:var(--gold-l)}
h2{font-size:22px;margin:8px 0 16px;color:var(--gold-l)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px}
.card{background:var(--card);border:1px solid var(--border);border-radius:12px;overflow:hidden;transition:transform .15s}
.card:hover{transform:translateY(-3px)}
.card img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block}
.card span{display:block;padding:10px 12px;font-size:14px}
.card small{display:block;padding:0 12px 10px;color:var(--muted);font-size:12px}
.intro{color:var(--muted);max-width:720px;margin-bottom:28px}
footer{border-top:1px solid var(--border);padding:24px;text-align:center;color:var(--muted);font-size:13px}
footer a{margin:0 10px}footer a:hover{color:var(--gold)}
`;

const PLAYER_JS = `document.querySelectorAll('.player').forEach(function(p){p.addEventListener('click',function(){p.innerHTML='<iframe src="https://www.youtube.com/embed/'+p.dataset.id+'?autoplay=1&rel=0" title="'+p.dataset.title+'" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';},{once:true});});`;

function page({ lang, title, desc, canonical, image, ogType, head = "", body }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<link rel="canonical" href="${canonical}" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<meta property="og:type" content="${ogType}" />
<meta property="og:site_name" content="PVS Music" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${canonical}" />
<meta property="og:image" content="${image}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(desc)}" />
<meta name="twitter:image" content="${image}" />
<style>${CSS}</style>
${head}
</head>
<body>
<header>
  <a class="brand" href="/">PVS Music</a>
  <nav>${LANGS.map((l) => `<a href="/${LANG[l].slug}">${LANG[l].name}</a>`).join("")}<a href="${YT_CHANNEL}" rel="noopener">YouTube</a></nav>
</header>
<main>
${body}
</main>
<footer>
  <p>PVS Music – 100% original songs in Hindi, English &amp; Spanish. No covers, no remixes.</p>
  <p style="margin-top:8px"><a href="/">Home</a>${LANGS.map((l) => `<a href="/${LANG[l].slug}">${LANG[l].name} songs</a>`).join("")}<a href="/privacy">Privacy</a></p>
</footer>
</body>
</html>
`;
}

const card = (s) =>
  `<a class="card" href="${songPath(s.id)}"><img src="${thumb(s.id)}" alt="${esc(s.title)} – PVS Music" loading="lazy" width="480" height="270" /><span>${esc(s.title)}${rom(s) ? `<br><em style="color:var(--muted);font-style:normal;font-size:13px">${esc(rom(s))}</em>` : ""}</span>${s.views ? `<small>${fmtViews(s.views)} views on YouTube</small>` : ""}</a>`;

function songPage(s, lang, list) {
  const L = LANG[lang];
  const url = SITE + songPath(s.id);
  const yt = `https://www.youtube.com/watch?v=${s.id}`;
  const title = `${fullTitle(s)} – PVS Music | ${L.label}`;
  const desc = L.songDesc(fullTitle(s));
  const idx = list.findIndex((x) => x.id === s.id);
  // Neighbours in the catalog first (keeps links spread evenly), then fill.
  const more = [...list.slice(idx + 1), ...list.slice(0, idx)].slice(0, 12);

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "MusicRecording",
      name: s.title,
      ...(rom(s) ? { alternateName: rom(s) } : {}),
      url,
      inLanguage: L.code,
      image: thumb(s.id),
      sameAs: [yt],
      byArtist: { "@type": "MusicGroup", name: "PVS Music", url: SITE + "/", sameAs: [YT_CHANNEL] },
      ...(s.views
        ? {
            interactionStatistic: {
              "@type": "InteractionCounter",
              interactionType: "https://schema.org/WatchAction",
              userInteractionCount: s.views,
            },
          }
        : {}),
    },
    ...(s.date
      ? [
          {
            "@context": "https://schema.org",
            "@type": "VideoObject",
            name: `${fullTitle(s)} – PVS Music`,
            description: desc,
            thumbnailUrl: [thumb(s.id), `https://i.ytimg.com/vi/${s.id}/hq720.jpg`],
            uploadDate: s.date,
            embedUrl: `https://www.youtube.com/embed/${s.id}`,
            url,
            inLanguage: L.code,
            publisher: { "@type": "Organization", name: "PVS Music", url: SITE + "/" },
            ...(s.views
              ? { interactionStatistic: { "@type": "InteractionCounter", interactionType: "https://schema.org/WatchAction", userInteractionCount: s.views } }
              : {}),
          },
        ]
      : []),
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "PVS Music", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: `${L.name} songs`, item: `${SITE}/${L.slug}` },
        { "@type": "ListItem", position: 3, name: s.title, item: url },
      ],
    },
  ];

  const body = `
<div class="crumbs"><a href="/">PVS Music</a> › <a href="/${L.slug}">${L.name} songs</a> › ${esc(s.title)}</div>
<h1>${esc(s.title)}</h1>
${rom(s) ? `<p style="font-size:20px;color:var(--gold-l);margin-bottom:4px">${esc(rom(s))}</p>` : ""}
<p class="sub">${L.label} by PVS Music${s.views ? ` · ${fmtViews(s.views)} views on YouTube` : ""}</p>
<div class="player" data-id="${s.id}" data-title="${esc(s.title)}" role="button" aria-label="Play ${esc(s.title)}">
  <img src="https://i.ytimg.com/vi/${s.id}/hq720.jpg" onerror="this.onerror=null;this.src='${thumb(s.id)}'" alt="${esc(s.title)} – PVS Music" width="1280" height="720" />
  <div class="play"></div>
</div>
<div class="btns">
  <a class="btn primary" href="${yt}" rel="noopener">Watch on YouTube</a>
  <a class="btn ghost" href="${YT_CHANNEL}?sub_confirmation=1" rel="noopener">Subscribe to PVS Music</a>
</div>
<h2>More ${L.name} songs by PVS Music</h2>
<div class="grid">${more.map(card).join("")}</div>
<p style="margin-top:24px"><a class="btn ghost" href="/${L.slug}">See all ${list.length} ${L.name} songs</a></p>`;

  return page({
    lang: L.code,
    title,
    desc,
    canonical: url,
    image: thumb(s.id),
    ogType: "music.song",
    head: ld(schema),
    body: body + `\n<script>${PLAYER_JS}</script>`,
  });
}

function hubPage(lang, list) {
  const L = LANG[lang];
  const url = `${SITE}/${L.slug}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: L.hubTitle,
    url,
    inLanguage: L.code,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: list.length,
      itemListElement: list.map((s, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: SITE + songPath(s.id),
        name: s.title,
      })),
    },
  };
  const body = `
<div class="crumbs"><a href="/">PVS Music</a> › ${L.name} songs</div>
<h1>${esc(L.hubH1)}</h1>
<p class="intro">${esc(L.hubDesc(list.length))}</p>
<div class="grid">${list.map(card).join("")}</div>`;
  return page({
    lang: L.code,
    title: L.hubTitle,
    desc: L.hubDesc(list.length),
    canonical: url,
    image: `${SITE}/og-image.jpg`,
    ogType: "website",
    head: ld(schema),
    body,
  });
}

export function writeSeoPages(songs, outDir) {
  try {
    ROMAN = JSON.parse(fs.readFileSync(new URL("../src/song-romanized.json", import.meta.url), "utf8"));
  } catch {
    ROMAN = {};
  }
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/`, freq: "daily", pri: "1.0" },
    { loc: `${SITE}/privacy`, freq: "yearly", pri: "0.2" },
  ];
  fs.mkdirSync(path.join(outDir, "song"), { recursive: true });
  let count = 0;
  for (const lang of LANGS) {
    const list = songs[lang] || [];
    fs.writeFileSync(path.join(outDir, `${LANG[lang].slug}.html`), hubPage(lang, list));
    urls.push({ loc: `${SITE}/${LANG[lang].slug}`, freq: "weekly", pri: "0.9" });
    for (const s of list) {
      fs.writeFileSync(path.join(outDir, "song", `${s.id}.html`), songPage(s, lang, list));
      urls.push({ loc: SITE + songPath(s.id), freq: "monthly", pri: "0.7" });
      count++;
    }
  }
  const sitemap =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map((u) => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`)
      .join("\n") +
    `\n</urlset>\n`;
  fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemap);
  fs.writeFileSync(
    path.join(outDir, "404.html"),
    page({
      lang: "en",
      title: "Page not found – PVS Music",
      desc: "This page doesn't exist. Browse original Hindi, English and Spanish songs by PVS Music.",
      canonical: `${SITE}/`,
      image: `${SITE}/og-image.jpg`,
      ogType: "website",
      head: '<meta name="robots" content="noindex" />',
      body: `<h1>Page not found</h1><p class="sub">That page doesn't exist, but the music does.</p><div class="btns">${LANGS.map((l) => `<a class="btn ghost" href="/${LANG[l].slug}">${LANG[l].name} songs</a>`).join("")}<a class="btn primary" href="/">Home</a></div>`,
    }).replace('<meta name="robots" content="index, follow, max-image-preview:large" />\n', "")
  );
  fs.writeFileSync(path.join(outDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  return { songPages: count, urls: urls.length };
}
