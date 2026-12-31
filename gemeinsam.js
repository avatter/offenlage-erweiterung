// Offenlage – gemeinsame Hilfen für Hintergrund, Seitenskript und Popup.
"use strict";

const OFFENLAGE = {
  DATEN_URL: "https://www.offenlage.de/data/erweiterung.json",
  // Gespeichert wird nur, was man im Popup wählt. Seit 0.9.44 (12.12.) zwei Modi: normal = Marken und offene
  // Alternativen; hardcore = dazu ein dunkler Schleier über Paywall-Teasern, die Marken bleiben darüber sichtbar.
  // Offene Alternativen gibt es immer. pausiert: Websites, auf denen Offenlage ruht.
  STANDARD: { modus: "normal", ohneSpringer: false, springerHinweis: false, pausiert: [], bibliothek: "" },
  MODI: {
    normal: { paywallArtikel: "zeigen" },
    hardcore: { paywallArtikel: "abdunkeln" }
  },
  // Medien von Axel Springer (Anzeigenamen wie in quellen.tsv) und ihre Websites
  SPRINGER: new Set(["WELT", "BILD", "Business Insider", "Business Insider Deutschland", "Politico"]),
  SPRINGER_SEITEN: { "welt.de": "WELT", "bild.de": "BILD", "businessinsider.de": "Business Insider" },

  // Plus-Zeichen am Teaser: Hier sagt die Übersichtsseite selbst, was hinter der Paywall steht, ohne weiteren Abruf.
  // karte: Teaser-Element, paywall: Merkmal darin, offenOhne: ohne Merkmal gilt der Teaser als offen lesbar.
  // Geprüft am 10.12.2026 auf den Startseiten. offenlage.de kann in den Daten (teaser) weitere Regeln nachliefern.
  TEASER_REGELN: (() => {
    const FUNKE = { karte: "article", paywall: "h1 svg.icon_svg_plus,h2 svg.icon_svg_plus,h3 svg.icon_svg_plus,h4 svg.icon_svg_plus," +
                    "a[data-track-v2-placeholder*='Paid Status\":\"premium']",
                    offen: "a[data-track-v2-placeholder*='Paid Status\":\"free']", offenOhne: false };
    const MADSACK = { karte: "a[href]", paywall: "[data-testid='paid-icon-container'],[data-testid='PaidIcon']", offenOhne: false };
    return {
    "zeit.de": { karte: "article.zon-teaser,article.zon-newsteaser", paywall: "[data-zplus*='zplus']", offenOhne: true },
    "welt.de": { karte: "article.c-teaser", paywall: "[data-external='Teaser.PremiumIcon'],.c-teaser__badge.is-premium", offenOhne: true },
    "faz.net": { karte: "article", paywall: ".multi-color-icon-fplus", offenOhne: true },
    // BILD: der große Aufmacher (stage-teaser) trägt kein BILDplus-Zeichen im Code – dort gelten die Offenlage-Daten
    // (11.12.: „JP Kraemer verkauft seine Auto-Schätze“ stand als offen da, ist BILDplus)
    "bild.de": { karte: "article:not(.stage-teaser)", paywall: ".teaser__premium-icon", offenOhne: true },
    // stern: Bezahl-Teaser tragen data-testid="paid-teaser" (stern+ und „dynamische“ Paywall); freie Artikel haben auf
    // der Artikelseite gar kein isAccessibleForFree – ohne diese Regel blieben sie alle „unklar“
    "stern.de": { karte: "article", paywall: "[data-testid='paid-teaser']", offenOhne: true },
    // SZ und Tagesspiegel kennzeichnen Plus nur über Text (SVG-Titel bzw. Screenreader-Text) – daher text.in/text.ist.
    // Freie SZ-Artikel haben auf der Artikelseite keine Angabe. Bis 0.9.75 galten Teaser ohne Logo als offen (Stichprobe 5 + 5);
    // 21.12. („Wenn das Auto heimlich zum Taxi wird“ ohne Logo, aber Paywall) – ohne Logo jetzt keine Marke,
    // offen nur, was die Offenlage-Daten oder das Nachsehen auf der Artikelseite sagen.
    "sueddeutsche.de": { karte: "article", text: { in: "svg title", ist: "SZ Plus" }, offenOhne: false },
    "tagesspiegel.de": { karte: "article", text: { in: ".visually-hidden", ist: "Tagesspiegel Plus" }, offenOhne: true },
    // Handelsblatt: Bezahl-Teaser haben eine Paid-Marke; Teaser ohne Marke sind aber nicht sicher frei (2 von 4 waren
    // Paywall) – die prüft die Erweiterung weiter selbst
    // Kölner Stadt-Anzeiger (12.12.): Plus-Teaser tragen das DuMont-Icon „plusBackground“ im <article>; freie ohne Zeichen
    // stehen per Daten bzw. Nachsehen (isAccessibleForFree stimmt dort)
    "ksta.de": { karte: "article", paywall: "[class*='i-dumont:plusBackground'],[class*='i-dumont:kPlus']" },
    // Mitteldeutsche Zeitung (12.12.): Plus-Teaser haben .fp-paid-article__article an der Überschrift; Teaser ohne die
    // Klasse sind nicht sicher frei (Stichprobe: 3 von 5 isAccessibleForFree false) – dort Daten bzw. Nachsehen
    "mz.de": { karte: "article", paywall: ".fp-paid-article__article" },
    // Tages-Anzeiger (12.12.): Abo-Teaser tragen <span class="premium">Abo</span> in der Überschrift. Artikelseiten lassen
    // sich nicht abrufen (Failed to fetch) – ohne Zeichen bleibt der Teaser deshalb ohne Marke, solange die Daten nichts sagen
    "tagesanzeiger.ch": { karte: "article", paywall: "span.premium" },
    // WirtschaftsWoche (12.12.): gleicher Baukasten wie das Handelsblatt (app-paid-marker); ohne Zeichen noch nicht geprüft
    "wiwo.de": { karte: "app-default-teaser", paywall: "app-paid-marker,hmg-paid-label,hmg-h-plus-label" },
    "handelsblatt.com": { karte: "app-default-teaser", paywall: "app-paid-marker,hmg-paid-label,hmg-h-plus-label", offenOhne: true },
    // Funke (Morgenpost, WAZ, Abendblatt, TA): Plus-Artikel tragen das Plus-SVG in der Überschrift. Der Status im Link
    // („Article Paid Status“) sagt nur „premium“ sicher – auf waz.de stehen viele Plus-Artikel als „free“ da und melden
    // auf der Artikelseite sogar isAccessibleForFree: true, zeigen aber nur einen Absatz (11.12.: „ganz viele als
    // offen, obwohl Paywall“). Offen ist nur, was „free“ sagt UND kein Plus-SVG trägt.
    // Madsack (RND, LVZ): Bezahl-Teaser tragen ein PaidIcon (data-testid). Offen wird nicht behauptet – die Artikelseiten
    // bauen den Text erst im Browser auf, freie Teaser lassen sich nicht gegenprüfen (11.12.: RND 24 PaidIcons).
    // Der Teaser-Link umschließt dort das ganze <article>, daher ist der Link selbst die „Karte“.
    "rnd.de": MADSACK, "lvz.de": MADSACK,
    "morgenpost.de": FUNKE, "waz.de": FUNKE, "abendblatt.de": FUNKE,
    "thueringer-allgemeine.de": FUNKE,     // Funke-Plattform, Regel ungeprüft – greift nur, wenn der Status im Link steht
    // MOPO: MOPO+-Teaser sind <article class="paywall"> mit .paywallLabel, dazu der automatische Plus-Block
    // (data-k5a-stream-id …mopo-plus…). Die übrigen automatischen Blöcke (k5a-slot: Topmix, Gern gelesen, Sport) mischen
    // ohne Kennzeichen – dort gelten die Offenlage-Daten. Geprüft 11.12.: 11 von 11 Zeichen Paywall, 35 von 36 ohne offen.
    "mopo.de": { karte: "article:not(.k5a-slot),article[data-k5a-stream-id*='mopo-plus']",
                 paywall: "article.paywall,article[data-k5a-stream-id*='mopo-plus'],.paywallLabel", offenOhne: true },
    // Geprüft 12.12.2026 (ohneNachsehen: die Artikelseite verrät ohne Cookies nichts, Abrufe wären vergeblich):
    // Golem: Plus-Teaser tragen .go-plus-sign in der Dachzeile (10 von 88), alles andere ist frei. Artikelseiten liefern
    // ohne Cookies nur die Zustimmungsseite (18 KB, Titel „Golem“) – daher fand die Prüfung dort „keinen Text“.
    "golem.de": { karte: "article.go-teaser", paywall: ".go-plus-sign", offenOhne: true, ohneNachsehen: true },
    // Focus: Bezahl-Teaser haben ein PaidIcon und verlinken auf focusplus.de (siehe PLUS_SEITEN); Artikel auf focus.de
    // sind frei, ihre Seiten tragen kein isAccessibleForFree
    "focus.de": { karte: "article", paywall: "[class*='PaidIcon']", offenOhne: true, ohneNachsehen: true },
    // Sächsische Zeitung: Madsack-Plattform wie RND/LVZ (50 PaidIcons im Teaser-Link); Artikelabrufe ohne Cookies: 403
    "saechsische.de": { ...MADSACK, ohneNachsehen: true },
    // Stuttgarter Zeitung: STZ+-Teaser tragen img.u-pay-plus (24 von 77). Artikelseiten melden IMMER
    // isAccessibleForFree: false, auch freie mit vollem Text – verlässlich ist dort nur .u-paywall (ARTIKEL_REGELN)
    "stuttgarter-zeitung.de": { karte: "a.u-teaser", paywall: "img.u-pay-plus", offenOhne: true }
    };
  })(),

  // Plus-Artikel auf eigener Domain: Links dorthin sind immer Paywall (Plus-Domain → Website, auf der das gilt)
  PLUS_SEITEN: { "focusplus.de": "focus.de" },
  plusLink(a) {
    try {
      const h = new URL(a.href, location.href).hostname.replace(/^www\./, "");
      const auf = OFFENLAGE.PLUS_SEITEN[h];
      const hier = location.hostname.replace(/^www\./, "");
      return !!auf && (hier === auf || hier.endsWith("." + auf));
    } catch (e) { return false; }
  },

  // Merkmale auf der Artikelseite selbst (für das Nachsehen und den Kasten), wo isAccessibleForFree fehlt oder lügt.
  // artikel: woran man eine echte Artikelseite erkennt (sonst bleibt der Status unklar), paywall: Plus-Merkmal darin,
  // iaffFalsch: isAccessibleForFree nicht beachten. Geprüft 12.12.2026.
  ARTIKEL_REGELN: {
    // Weser-Kurier: Piano sperrt erst im Browser, der Text steht immer ganz im HTML; Plus steht im Artikelkopf (5 von 14)
    "weser-kurier.de": { artikel: ".article-header", paywall: ".article-header .premium-content__indicator" },
    // Stuttgarter Zeitung: STZ+-Artikel liefern 0–1 Absatz und .u-paywall, freie den vollen Text ohne .u-paywall
    "stuttgarter-zeitung.de": { artikel: "h1", paywall: ".u-paywall", iaffFalsch: true }
  },
  // Funke (WAZ, TA, Abendblatt, Morgenpost …): isAccessibleForFree steht auch bei Bezahlartikeln oft auf „True“.
  // Verlässlich ist die Seitenkonfiguration: hasPaywall und "show_paywall" (12.12.2026: 66 von 66 Artikeln richtig).
  // "p", "o" oder null, wenn die Angaben fehlen oder sich widersprechen.
  funkeStatus(html) {
    const hat = (html || "").match(/\bhasPaywall:\s*(true|false)\b/);
    const zeige = (html || "").match(/"show_paywall":(true|false)\b/);
    if (!hat || !zeige || hat[1] !== zeige[1]) return null;
    return hat[1] === "true" ? "p" : "o";
  },
  artikelRegel(host) {
    const h = host.toLowerCase().replace(/^www\./, "");
    for (const [d, r] of Object.entries(OFFENLAGE.ARTIKEL_REGELN)) if (h === d || h.endsWith("." + d)) return r;
    return null;
  },
  // Status einer Artikelseite nach ARTIKEL_REGELN: "p", "o" oder null (keine Regel / keine Artikelseite)
  artikelStatus(doc, host) {
    const r = OFFENLAGE.artikelRegel(host);
    if (!r || !doc.querySelector(r.artikel)) return null;
    return doc.querySelector(r.paywall) ? "p" : "o";
  },

  // Hat die Website überhaupt Paywall-Artikel? Ohne Liste (ältere Daten) gilt: ja
  paywallSeite(daten, host) {
    if (!daten || !Array.isArray(daten.pd)) return true;
    const h = host.toLowerCase().replace(/^www\./, "");
    const treffer = (d) => h === d || h.endsWith("." + d);
    return daten.pd.some(treffer) || OFFENLAGE.PAYWALL_MEDIEN.some(treffer) || !!OFFENLAGE.teaserRegel(daten, host);
  },

  // Medien mit Paywall laut quellen.tsv (MEDIEN.md). 12.12.: Medien, die Offenlage (noch) nicht sammelt – Berliner Zeitung,
  // Badische Zeitung, Cicero … –, fehlen in „pd“ und galten deshalb als paywallfrei; die Erweiterung sah dort nie nach.
  PAYWALL_MEDIEN: ["abendblatt.de", "augsburger-allgemeine.de", "badische-zeitung.de", "berliner-zeitung.de", "bild.de",
    "businessinsider.de", "capital.de", "cicero.de", "faz.net", "focus.de", "fr.de", "freitag.de", "ga.de",
    "golem.de", "handelsblatt.com", "heise.de", "hna.de", "kleinezeitung.at", "krautreporter.de", "ksta.de",
    "lvz.de", "manager-magazin.de", "merkur.de", "morgenpost.de", "mopo.de", "mz.de", "nd-aktuell.de",
    "nn.de", "nwzonline.de", "nzz.ch", "riffreporter.de", "rnd.de", "rp-online.de", "ruhrnachrichten.de",
    "saarbruecker-zeitung.de", "saechsische.de", "spektrum.de", "spiegel.de", "stern.de", "stuttgarter-zeitung.de",
    "sueddeutsche.de", "t3n.de", "tagesanzeiger.ch", "tagesspiegel.de", "thueringer-allgemeine.de", "uebermedien.de",
    "volksfreund.de", "waz.de", "welt.de", "weser-kurier.de", "wiwo.de", "zeit.de"],

  teaserRegel(daten, host) {
    const h = host.toLowerCase().replace(/^www\./, "");
    const regeln = { ...OFFENLAGE.TEASER_REGELN, ...((daten && daten.teaser) || {}) };
    for (const [domain, regel] of Object.entries(regeln)) {
      if (h === domain || h.endsWith("." + domain)) return regel;
    }
    return null;
  },

  // Status eines Teasers nach der Regel der Website: "p", "o" oder null (Regel greift nicht)
  // 29.12. (Rückmeldung per Mail): Beim Tagesspiegel stand „offen“ an „Datenschutzerklärung“ in der Fußzeile. Seitenfuß und Pflichtangaben sind keine Artikel
  DIENST: /^\W*(?:Datenschutz(?!beauftragt|behörde|verstoß|verstöße|grundverordnung)[\wäöüß-]*|Impressum|AGB|Allgemeine Geschäftsbedingungen|Nutzungs(?:bedingungen|basierte)|Cookie-?\S*|Privatsphäre\S*|Privacy|Barrierefreiheit|Erklärung zur Barrierefreiheit|Mediadaten|Verträge hier kündigen|Vertrag kündigen|Abo kündigen|Widerruf\S*)(?:\s+(?:der|des|zur|für|und|von|-)?\s*[\wäöüßÄÖÜ-]+){0,4}\W*$/i,
  dienstLink(a) {
    const fuss = a.closest("footer,[role=contentinfo]");
    return !!(fuss && !a.closest("article")) || OFFENLAGE.DIENST.test((a.innerText || "").trim());
  },

  teaserStatus(regel, a) {
    if (!regel) return null;
    const karte = a.closest(regel.karte);
    if (!karte) return null;
    // nur Zeichen dieser Karte, nicht die einer darin verschachtelten (SZ: Themenblock mit zweitem Teaser im <article>)
    const eigen = (e) => e.closest(regel.karte) === karte;
    if (regel.paywall && (karte.matches(regel.paywall) || [...karte.querySelectorAll(regel.paywall)].some(eigen))) return "p";
    if (regel.text && [...karte.querySelectorAll(regel.text.in)].some((e) => eigen(e) && e.textContent.trim() === regel.text.ist)) return "p";
    if (regel.offen && (karte.matches(regel.offen) || [...karte.querySelectorAll(regel.offen)].some(eigen))) return "o";
    return regel.offenOhne ? "o" : null;
  },

  // 13.12.: Themenseiten liegen im neuen Design unter /neu/thema/?thema=<slug>; die Daten verlinken noch
  // /thema/<slug>/ (altes Design). Gleiche Regel steht in background.js für Top-Themen und Eilmeldungen.
  neueSeite(u) {
    if (!u) return u;
    const m = String(u).match(/^(https?:\/\/[^/]+)?\/thema\/([a-z0-9-]+)\/?(?:[?#].*)?$/i);
    return m ? `${m[1] || ""}/neu/thema/?thema=${m[2]}` : u;
  },
  // Thema, über das nur Springer-Medien berichten (alle Links und, falls bekannt, alle Medien von Springer). Bei
  // eingeschaltetem Springer-Filter zeigt die Themenseite dann keine Meldung (13.12.) – kein Link dorthin.
  nurSpringer(t) {
    if (!t) return false;
    const medien = (t.m && t.m.length ? t.m : (t.links || []).map((l) => l.q));
    return medien.length > 0 && medien.every((q) => OFFENLAGE.SPRINGER.has(q));
  },

  // Springer-Website, auf der wir gerade sind (Name), sonst null
  springerSeite(host) {
    const h = host.toLowerCase().replace(/^www\./, "");
    for (const [domain, name] of Object.entries(OFFENLAGE.SPRINGER_SEITEN)) {
      if (h === domain || h.endsWith("." + domain)) return name;
    }
    return null;
  },

  // „In deiner Bibliothek suchen“ (22.12., Wunsch aus der Beta): Link in die Genios-Suche der eigenen Bibliothek, erst beim Klick.
  // Die Erweiterung lädt dort nichts und kennt keine Ausweisdaten. Verschluckt eine Anmeldeseite die Suche (möglich in Berlin,
  // München, Nürnberg), klappt sie beim zweiten Klick. Jede andere Genios-Bibliothek lässt sich mit ihrer Adresse eintragen.
  BIB_KARTE: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="4" width="21" height="16" rx="2.8"/><path fill="currentColor" stroke-width="1" d="M8.7 9.6C7.7 8.7 6.3 8.3 4.7 8.3v6.2c1.6 0 3 .4 4 1.3 1-.9 2.4-1.3 4-1.3V8.3c-1.6 0-3 .4-4 1.3Z"/><path stroke="var(--lime,#d4ff3a)" stroke-width="1.2" d="M8.7 10v5"/><path d="M15.8 9.5h3.5M15.8 13h2.3"/></svg>',      // Bibliotheksausweis (eigene Zeichnung)
  BIBLIOTHEKEN: {
    "bib-aschaffenbg.genios.de": "Aschaffenburg", "bib-bawue.genios.de": "Baden-Württemberg", "bib-bayern.genios.de": "Bayern",
    "bib-voebb.genios.de": "Berlin", "bib-braunschweig.genios.de": "Braunschweig", "bib-chemnitz.genios.de": "Chemnitz",
    "bib-darmstadt.genios.de": "Darmstadt", "sbdresden.genios.de": "Dresden", "bib-erfurt.genios.de": "Erfurt", "bib-essen.genios.de": "Essen",
    "bib-halle.genios.de": "Halle", "buecherhallen.genios.de": "Hamburg", "bib-jena.genios.de": "Jena",
    "stadtbib-leipzig.genios.de": "Leipzig", "bib-luedenscheid.genios.de": "Lüdenscheid", "bib-muenchen.genios.de": "München", "bib-nuernberg.genios.de": "Nürnberg",
    "bib-oberhausen.genios.de": "Oberhausen", "bib-oberlausitz.genios.de": "Oberlausitz", "bib-oranienburg.genios.de": "Oranienburg",
    "bib-ostschweiz.genios.de": "Ostschweiz", "bib-potsdam.genios.de": "Potsdam", "bib-salzgitter.genios.de": "Salzgitter", "bib-stuttgart.genios.de": "Stuttgart"
  },
  // Aus einer eingetippten oder kopierten Adresse der Rechnername, nur *.genios.de (nicht genios.de selbst: dort kosten Artikel Geld), sonst ""
  bibliothekHost(text) {
    const m = String(text || "").trim().toLowerCase().match(/^(?:https?:\/\/)?((?!www\.)[a-z0-9-]+\.genios\.de)(?:[/?#].*)?$/);
    return m ? m[1] : "";
  },
  // Höchstens drei tragende Wörter der Überschrift: Print- und Online-Titel unterscheiden sich oft, die ganze Zeile fände dann nichts
  suchwoerter(titel) {
    const w = (titel || "").split(/\s[|•]\s/)[0].match(/[0-9A-Za-zÄÖÜäöüß]+(?:-[0-9A-Za-zÄÖÜäöüß]+)*/g) || [];
    const nimm = w.filter((x, i) => /^[A-ZÄÖÜ]/.test(x) && x.length >= 3 && !OFFENLAGE.STOPP.has(x.toLowerCase()) &&
      !(i === 0 && /(?:er|e|es|en|lich|ig|isch)$/.test(x)));
    const aus = [...new Set(nimm)].slice(0, 3);
    return (aus.length >= 2 ? aus : w.filter((x) => x.length >= 4 && !OFFENLAGE.STOPP.has(x.toLowerCase())).slice(0, 3)).join(" ");
  },
  // 22.12.: Ein Stück aus dem sichtbaren Artikelanfang findet den gedruckten Text genauer als die Überschrift, die dort oft anders
  // lautet. Acht aufeinanderfolgende Wörter eines Satzes, ohne Zitate und Klammern (die Redaktionen setzen sie verschieden); der Vorspann zählt nicht, er fehlt im
  // Blatt oft. null, wenn nichts Brauchbares zu sehen ist.
  satzstueck(absaetze, vorspann) {
    const glatt = (t) => String(t || "").replace(/[\u00ad\u200b]/g, "").replace(/\s+/g, " ").trim();
    const vor = glatt(vorspann).slice(0, 60);
    for (const roh of absaetze) {
      const p = glatt(roh);
      if (p.length < 80 || (vor && p.startsWith(vor))) continue;
      if (/\b(?:Cookies?|Abo|Abonnement|Newsletter|registrier\w*|anmelden|einloggen|Probemonat|kündbar|Datenschutz\w*|Werbung)\b/i.test(p)) continue;
      for (const satz of p.split(/[.!?:;](?=\s|$)|["„“”»«‚‘’()\[\]–—|]/)) {
        const w = satz.trim().split(" ").map((x) => x.replace(/^[,…]+|[,…]+$/g, "")).filter(Boolean);
        if (w.length >= 8 && w.every((x) => /^[\p{L}\d][\p{L}\d.,%-]*$/u.test(x))) return w.slice(0, 8).join(" ");
      }
    }
    return null;
  },
  // Sichtbare Absätze des Artikels, ohne Teaser, Randspalten und unsere eigenen Kästen
  artikelAbsaetze(doc) {
    const h1 = doc.querySelector("h1"), rahmen = (h1 && h1.closest("article")) || doc.querySelector("article") || doc.querySelector("main") || doc.body;
    return [...rahmen.querySelectorAll("p")].filter((p) => !p.closest("aside,nav,footer,figure,a,[role=dialog]") && p.getClientRects().length > 0)
      .slice(0, 12).map((p) => p.innerText);
  },
  bibliothekSuche(einst, titel, satz) {
    const host = OFFENLAGE.bibliothekHost(einst && einst.bibliothek), worte = satz ? `"${satz}"` : OFFENLAGE.suchwoerter(titel);
    if (!host || !worte) return null;
    return { url: `https://${host}/searchResult/Alle?requestText=${encodeURIComponent(worte)}`, worte, name: OFFENLAGE.BIBLIOTHEKEN[host] || host };
  },

  // Gleiche Regel wie in src/erweiterung_daten.py
  normurl(url) {
    try {
      const u = new URL(url, location.href);
      return u.hostname.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "");
    } catch (e) {
      return "";
    }
  },

  // FNV-1a (32 Bit) über die UTF-8-Bytes, Basis 36 – dieselbe Rechnung wie pruefsumme() in src/erweiterung_daten.py
  pruefsumme(text) {
    let h = 0x811c9dc5;
    for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    return h.toString(36);
  },

  // Status eines Artikels aus den Daten: [Status, Themen-Nr.] oder undefined (unbekannt).
  // Format 2 (Prüfsummen) und das alte Format 1 (Adressliste, Beispieldaten) werden beide gelesen.
  eintrag(daten, url) {
    if (!daten || !url) return undefined;
    if (daten.artikel) return daten.artikel[url];
    if (!daten._o) {
      Object.defineProperty(daten, "_o", { value: new Set((daten.o || "").split(" ")) });
      Object.defineProperty(daten, "_p", { value: new Set((daten.p || "").split(" ")) });
    }
    const h = OFFENLAGE.pruefsumme(url);
    if (daten._p.has(h)) return ["p", (daten.t && daten.t[h] !== undefined) ? daten.t[h] : -1];
    if (daten._o.has(h)) return ["o", (daten.t && daten.t[h] !== undefined) ? daten.t[h] : -1];
    return undefined;
  },

  async einstellungen() {
    const s = await chrome.storage.sync.get({ ...OFFENLAGE.STANDARD, ohneVerlage: [] });
    // kurz in der Entwicklerfassung 0.5.0: Verlagsgruppen-Liste statt Springer-Schalter
    if ((s.ohneVerlage || []).includes("Axel Springer")) s.ohneSpringer = true;
    delete s.ohneVerlage;
    const e = { ...OFFENLAGE.STANDARD, ...s };
    if (!OFFENLAGE.MODI[e.modus]) e.modus = "normal";
    // abgeleitet (ältere Werte wie „leise“ oder „offen“ werden zu normal): markieren, offene Alternativen und weitere Perspektiven
    // immer (12.12.: Perspektiven sind keine Option, sondern gehören dazu)
    return { ...e, ...OFFENLAGE.MODI[e.modus], markieren: true, hinweis: true, perspektiven: true };
  },

  // Ruht Offenlage auf dieser Website? (Liste der Hosts ohne www, Unterdomains zählen mit)
  pausiertAuf(einst, host) {
    const h = host.toLowerCase().replace(/^www\./, "");
    return (einst.pausiert || []).some((d) => h === d || h.endsWith("." + d));
  },

  async daten() {
    const { daten } = await chrome.storage.local.get("daten");
    return daten || null;
  },

  // ---- Wörter wie in src/cluster.py (woerter/stamm), damit Seite und Daten zusammenpassen
  STOPP: new Set(`aber alle allem allen aller alles als also am an ander andere anderem anderen anderer anderes
auch auf aus bei beim bin bis bist da damit dann das dass dein dem den der des dessen die dies
diese diesem diesen dieser dieses doch dort du durch ein eine einem einen einer eines einig er
es etwas euer euch für gegen hab habe haben hat hatte hätte ich ihm ihn ihr ihre ihrem ihren ihrer
im in ins ist jede jedem jeden jeder jedes jener jetzt kann kein keine keinem keinen keiner können
könnte machen man manche mehr mein meine mich mir mit muss musste nach nicht nichts noch nun nur
ob oder ohne sehr sein seine seinem seinen seiner seit sich sie sind so solche soll sollte sondern
sonst über um und uns unser unter vom von vor war waren warum was weg weil weiter welche welchem
welchen welcher wenn wer werde werden wie wieder will wir wird wo wollen wollte würde würden zu zum
zur zwar zwischen neue neuen neuer neues erste ersten mal jahr jahre jahren heute gestern morgen
mehrere viele wegen gibt geht sagt sagen soll sollen kommt kommen steht stehen bleibt sieht
so was wie nun ab bis via plus news live update video fotos bilder kommentar analyse interview
weniger braucht brauchen immer schon ganz besser große großen`.split(/\s+/)),
  ENDUNGEN: ["innen", "ungen", "ung", "ern", "en", "er", "es", "e", "n", "s"],

  stamm(w) {
    for (const e of OFFENLAGE.ENDUNGEN) {
      if (w.endsWith(e) && w.length - e.length >= 4) return w.slice(0, -e.length);
    }
    return w;
  },

  woerter(titel) {
    const aus = new Set();
    // „G 20“, „G-20-Gipfel“ und „G20-Gipfel“ sind dasselbe (wie in src/cluster.py)
    for (const w of (titel || "").replace(/(^|[^0-9A-Za-zÄÖÜäöüß])G[- ](7|8|20)(?![0-9])/g, "$1G$2").match(/[0-9A-Za-zÄÖÜäöüß][0-9A-Za-zÄÖÜäöüß\-.]*/g) || []) {
      const teile = [w].concat(w.includes("-") ? w.split("-") : []);
      for (let t of teile) {
        t = t.replace(/^[.-]+|[.-]+$/g, "").toLowerCase();
        if (t.length < 3 || OFFENLAGE.STOPP.has(t)) continue;
        aus.add(OFFENLAGE.stamm(t));
      }
    }
    return aus;
  },

  // Bestes Thema zu einer Überschrift; null, wenn nichts sicher genug passt.
  // Liegen mehrere Themen fast gleichauf (≥ 80 % des besten Werts), gewinnt das mit eigener Themenseite auf
  // Offenlage – die Überschrift allein trennt verwandte Themen ohnehin kaum, und so gibt es einen Link zum Thema.
  // Mit Vorspann (og:description der Artikelseite) wird über Überschrift + Vorspann gesucht: Überschriften sind oft
  // Zitate oder Wortspiele, der Vorspann nennt Namen und Sache. Ein Treffer, den es nur dank Vorspann gibt, braucht
  // einen etwas höheren Wert (0,30 statt 0,26) – geprüft an je rund 30 Plus-Artikeln von FAZ und WELT.
  themaFinden(daten, titel, vorspann) {
    // Trägt der Vorspann die Zuordnung, muss die Überschrift selbst mitreden: mindestens ein Treffer aus der Überschrift, und zwar kein
    // Allerweltswort der Lage (steht in höchstens drei Themen). 11.12.: „So will die AfD gegen den Bundeshaushalt klagen“
    // landete nur über afd (7 Themen) + „Sachsen-Anhalt“ aus dem Vorspann bei der Haushaltssperre in Sachsen-Anhalt.
    if (!daten._df) {
      daten._df = {};
      for (const t of daten.themen || []) for (const w of Object.keys(t.w || {})) daten._df[w] = (daten._df[w] || 0) + 1;
    }
    const selten = (w) => (daten._df[w] || 0) <= 3;
    const bewerten = (P, schwelle, T) => {
      const kandidaten = [];
      (daten.themen || []).forEach((t, nr) => {
        const W = t.w || {};
        const alle = Object.keys(W);
        if (!alle.length) return;
        const top = alle.sort((a, b) => W[b] - W[a]).slice(0, 3);
        const treffer = alle.filter((w) => P.has(w));
        // 22.12. (Beta): „E-Mail“ zählte doppelt, als „e-mail“ und als „mail“ – eine Zusammensetzung ist neben ihrem Teil kein zweiter Treffer
        const kern = treffer.filter((w) => W[w] >= 0.2);
        const stark = kern.filter((w) => !w.includes("-") || !w.split("-").some((x) => kern.includes(x) || kern.includes(OFFENLAGE.stamm(x))));
        const summe = alle.reduce((s, w) => s + W[w], 0);
        const wert = treffer.reduce((s, w) => s + W[w], 0) / summe;
        // 13.12. (Rückmeldung: SPIEGEL „Warum verheizt Putin seine Soldaten wie einst Stalin?“ landete bei t-online „Putin
        // blamiert sich im Live-TV“): Mindestens ein Treffer muss ein seltenes Wort sein – nur „putin“, „trump“, „afd“
        // und Co. (stehen in vielen Themen) tragen keine Zuordnung.
        if (stark.length >= 2 && treffer.some((w) => top.includes(w)) && wert >= schwelle &&
            treffer.some((w) => selten(w)) &&
            (!T || treffer.some((w) => T.has(w) && selten(w)))) {
          kandidaten.push({ nr, wert, s: !!t.s });
        }
      });
      if (!kandidaten.length) return null;
      kandidaten.sort((x, y) => y.wert - x.wert);
      const best = kandidaten[0];
      const wahl = (best.s ? best : kandidaten.find((k) => k.s && k.wert >= best.wert * 0.8)) || best;
      return { nr: wahl.nr, wert: wahl.wert };
    };
    const nurTitel = bewerten(OFFENLAGE.woerter(titel), 0.26);
    if (!vorspann) return nurTitel;
    // Gegenprobe nur, wenn die Überschrift allein nichts fand (der Vorspann also die Zuordnung trägt) – an 40 F+-Artikeln
    // (11.12.): drei falsche Treffer weg (Bundeshaushalt, Magdeburg-Investoren, Krebs), drei nur lose passende auch
    return bewerten(OFFENLAGE.woerter(titel + " " + vorspann), nurTitel ? 0.26 : 0.30, nurTitel ? null : OFFENLAGE.woerter(titel)) || nurTitel;
  },

  // 15.12. 17:29 (Rückmeldung: ZEIT „Wie viele Soldaten wollen Sie denn noch opfern für diesen Krieg?“, ein Artikel über Merz beim
  // G20-Gipfel, führte zum Gefangenenaustausch): Der Server kennt nur die Überschrift, und die ist oft ein Zitat. Auf der
  // Artikelseite steht auch der Vorspann – passt damit ein anderes Thema deutlich besser, gilt dieses.
  themaPruefen(daten, nr, titel, vorspann) {
    if (!vorspann || !(daten.themen || [])[nr]) return nr;
    const P = OFFENLAGE.woerter(titel + " " + vorspann);
    const wert = (t) => {
      const W = t.w || {}, alle = Object.keys(W);
      if (alle.length) return alle.reduce((s, w) => s + (P.has(w) ? W[w] : 0), 0) / alle.reduce((s, w) => s + W[w], 0);
      const U = [...OFFENLAGE.woerter(t.t)];          // Thema ohne Gewichte (eigene Seite einer großen Lage): Wörter der Überschrift
      return U.length ? U.filter((w) => P.has(w)).length / U.length : 0;
    };
    const jetzt = wert(daten.themen[nr]);
    let best = null;
    daten.themen.forEach((t, i) => {
      const W = t.w || {}, alle = Object.keys(W);
      if (i === nr || !alle.length || !t.s) return;
      const top = alle.sort((a, b) => W[b] - W[a]).slice(0, 3);
      if (top.filter((w) => P.has(w)).length < 2) return;
      const v = wert(t);
      if (!best || v > best.v) best = { i, v };
    });
    return best && best.v >= 0.5 && best.v >= jetzt * 1.4 ? best.i : nr;
  },

  // Paywall auf der geöffneten Seite erkennen – dieselben Merkmale wie sammeln.py
  paywallErkennen(daten) {
    const muster = daten.paywall || {};
    const titel = (document.querySelector('meta[property="og:title"]') || {}).content || document.title || "";
    if (muster.url && new RegExp(muster.url, "i").test(location.href)) return "Plus-Kennzeichen in der Adresse";
    if (muster.titel && new RegExp(muster.titel, "i").test(titel)) return "Plus-Kennzeichen im Titel";
    // Eigene Merkmale der Artikelseite zuerst (STZ: Story-Slider mit STZ+-Zeichen über der Überschrift)
    const eigen = OFFENLAGE.artikelStatus(document, location.hostname);
    if (eigen) return eigen === "p" ? "Plus-Merkmal im Artikelkopf" : null;
    // Plus-Zeichen der Website über der Hauptüberschrift (FAZ: F+ in der Dachzeile – die FAZ meldet ihre F+-Artikel
    // anonym als „isAccessibleForFree: true“, 11.12.). Nur Zeichen VOR der Überschrift im selben Artikel zählen,
    // Teaser weiter unten auf der Seite tragen ihre eigenen.
    const regel = OFFENLAGE.teaserRegel(daten, location.hostname);
    const h1 = document.querySelector("h1");
    if (regel && h1) {
      const rahmen = h1.closest(regel.karte) || document.body;
      // 30.12.: Beim Kölner Stadt-Anzeiger trägt der Menüpunkt „KStA PLUS“ dasselbe Zeichen und steht auf jeder Seite vor der Überschrift. Jeder freie Artikel galt
      // damit als Bezahlartikel. Zeichen in einem Menü zählen nicht
      const imMenue = (e) => { const n = e.closest("nav,[role=navigation],footer"); return !!n && !n.contains(h1); };
      const davor = (e) => !imMenue(e) && e.closest(regel.karte) === h1.closest(regel.karte) &&
                           (h1.contains(e) || (e.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (regel.paywall && [...rahmen.querySelectorAll(regel.paywall)].some(davor)) return "Plus-Zeichen über der Überschrift";
      if (regel.text && [...rahmen.querySelectorAll(regel.text.in)].some((e) => davor(e) && e.textContent.trim() === regel.text.ist)) {
        return "Plus-Zeichen über der Überschrift";
      }
    }
    const html = document.documentElement.innerHTML;
    const funke = OFFENLAGE.funkeStatus(html);
    if (funke) return funke === "p" ? "Funke-Paywall (show_paywall)" : null;
    const verlag = html.match(/"paywall":\{"attributes":\{[^}]*?"is_active":(true|false)/);
    if (verlag) return verlag[1] === "true" ? "Verlagsmerkmal" : null;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      if (/"isAccessibleForFree"\s*:\s*("?)false\1/i.test(s.textContent)) return "isAccessibleForFree = false";
    }
    return null;
  },

  // Vorspann der Artikelseite (Teaser-Text der Redaktion) – hilft, das Thema zu finden
  artikelVorspann() {
    const m = document.querySelector('meta[property="og:description"]') || document.querySelector('meta[name="description"]');
    return ((m && m.content) || "").slice(0, 400);
  },

  artikelTitel() {
    const og = document.querySelector('meta[property="og:title"]');
    const h1 = document.querySelector("h1");
    return (og && og.content) || (h1 && h1.textContent) || document.title || "";
  },

  istArtikel() {
    const og = document.querySelector('meta[property="og:type"]');
    if (og && /article/i.test(og.content)) return true;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      if (/"@type"\s*:\s*"(News)?Article"/.test(s.textContent)) return true;
    }
    return false;
  },

  // Offen lesbare Links eines Themas, ohne die aktuelle Seite und ohne ausgeblendete Medien
  alternativen(daten, nr, einst, ohneUrl) {
    const thema = daten && daten.themen && daten.themen[nr];
    if (!thema) return [];
    // ohne den Artikel selbst und ohne andere Berichte derselben Website (es geht um andere Medien)
    const site = (ohneUrl || "").split("/")[0];
    return thema.links.filter((l) => {
      const u = OFFENLAGE.normurl(l.u);
      return u !== ohneUrl && !(site && u.split("/")[0] === site) && !(einst.ohneSpringer && OFFENLAGE.SPRINGER.has(l.q));
    });
  }
};
