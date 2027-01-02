// Offenlage – markiert Links auf Nachrichtenseiten und zeigt auf Paywall-Artikeln offene Alternativen.
"use strict";

(async () => {
  const daten = await OFFENLAGE.daten();
  // 13.12.: Themenlinks aufs neue Design, reine Springer-Themen merken (auch für zwischengespeicherte Daten)
  for (const t of (daten && daten.themen) || []) { if (t.s) t.s = OFFENLAGE.neueSeite(t.s); t.ns = OFFENLAGE.nurSpringer(t); }
  const ohneSeite = (thema, immer) => (thema && thema.s && thema.ns && (immer || einst.ohneSpringer) ? { ...thema, s: undefined, sn: undefined } : thema);
  if (!daten || !(daten.artikel || daten.v === 2)) return;
  let einst = await OFFENLAGE.einstellungen();
  // Pausiert auf dieser Website (12.12., Schalter „Diese Seite“ im Popup): nichts tun, bis die Pause endet –
  // dann ohne Neuladen ganz normal weiter
  if (OFFENLAGE.pausiertAuf(einst, location.hostname)) {
    await new Promise((weiter) => {
      const hoerer = async (aenderung, bereich) => {
        if (bereich !== "sync" || !aenderung.pausiert) return;
        const neu = await OFFENLAGE.einstellungen();
        if (OFFENLAGE.pausiertAuf(neu, location.hostname)) return;
        chrome.storage.onChanged.removeListener(hoerer);
        einst = neu;
        weiter();
      };
      chrome.storage.onChanged.addListener(hoerer);
    });
  }
  let hier = OFFENLAGE.normurl(location.href);
  // Nach einem Update oder Neuladen der Erweiterung laufen offene Tabs mit dem alten Skript weiter, chrome.* wirft dann
  // „Extension context invalidated“ (11.12. auf abendblatt.de). Dann still aufhören statt Fehler zu melden.
  const lebt = () => { try { return !!chrome.runtime?.id; } catch (e) { return false; } };

  // Thema, das die Erweiterung auf einer Übersichtsseite über die Teaser-Überschrift gefunden hat. SPIEGEL-Artikel haben
  // oft eine andere H1 als ihr Teaser („Schwesig schätzt Heil …“ / „SPD: Spitze des NRW-Landesverbands …“) – ohne dieses
  // Gedächtnis fand die Artikelseite kein Thema und zeigte keinen Kasten (12.12.). Drei Tage gemerkt, je Adresse.
  let teaserThemen = {};      // „2“ seit 22.12.: Die alten Einträge stammen aus einer zu großzügigen Zuordnung
  try { teaserThemen = (await chrome.storage.local.get("teaserThemen2")).teaserThemen2 || {}; } catch (e) { /* neu geladen */ }
  const themaNachTeaser = (url) => {
    const g = teaserThemen[url];
    return g && Date.now() - g[1] < 3 * 864e5 ? daten.themen.findIndex((t) => t.s === g[0]) : -1;
  };

  // 1. Hinweis auf der Artikelseite (als Funktion: Seiten wie die FAZ wechseln den Artikel ohne neuen Seitenaufruf)
  const eintrag = artikelSeite();
  function artikelSeite() {
  let eintrag = OFFENLAGE.eintrag(daten, hier);
  // Offenlage hält den Artikel für frei, die Seite selbst zeigt aber eine Paywall (der SPIEGEL macht Artikel oft
  // erst später zu SPIEGEL+): dann gilt, was die Seite sagt
  if (eintrag && eintrag[0] === "o" && OFFENLAGE.istArtikel() && OFFENLAGE.paywallErkennen(daten)) eintrag = ["p", eintrag[1]];
  let kasten = false;
  if (einst.hinweis) {
    const gemerkt = themaNachTeaser(hier);
    if (eintrag && eintrag[0] === "p" && (eintrag[1] >= 0 || gemerkt >= 0)) {
      // Artikel ist Offenlage bekannt und gehört zu einem Thema (aus den Daten oder vom Teaser gemerkt)
      const nr = OFFENLAGE.themaPruefen(daten, eintrag[1] >= 0 ? eintrag[1] : gemerkt, OFFENLAGE.artikelTitel(), OFFENLAGE.artikelVorspann());
      const alt = OFFENLAGE.alternativen(daten, nr, einst, hier);
      if (alt.length) { hinweisZeigen(alt, daten.themen[nr], ""); kasten = true; }
    } else if (!eintrag && OFFENLAGE.istArtikel()) {
      // Unbekannter Artikel: Paywall auf der Seite selbst erkennen, Thema über die Überschrift suchen – oder das Thema,
      // das der Teaser auf der Übersicht hatte (dort war er schon als Paywall markiert)
      const grund = OFFENLAGE.paywallErkennen(daten);
      const treffer = grund && OFFENLAGE.themaFinden(daten, OFFENLAGE.artikelTitel(), OFFENLAGE.artikelVorspann());
      const nr = treffer ? treffer.nr : gemerkt;
      if (nr >= 0) {
        const alt = OFFENLAGE.alternativen(daten, nr, einst, hier);
        if (alt.length) { hinweisZeigen(alt, daten.themen[nr], treffer ? "Ähnliches Thema, gefunden über Überschrift und Vorspann" : ""); kasten = true; }
      }
    }
    // Bezahlartikel ohne offene Alternative: Wer eine Bibliothek eingestellt hat, bekommt wenigstens den Weg dorthin
    if (!kasten && window.top === window && OFFENLAGE.bibliothekHost(einst.bibliothek) && OFFENLAGE.istArtikel() &&
        ((eintrag && eintrag[0] === "p") || (!eintrag && OFFENLAGE.paywallErkennen(daten)))) hinweisZeigen([], {}, "", "bibliothek");
  }
  // 1a. Frei lesbarer Artikel: weitere Perspektiven anderer Medien, eingeklappt als kleine Leiste
  if (einst.perspektiven && window.top === window && !OFFENLAGE.springerSeite(location.hostname)) {
    let nr = -1, zusatz = "";
    if (eintrag && eintrag[0] === "o") {
      nr = eintrag[1];
      // Offen bekannt, aber ohne Thema in den Daten (die ordnen nur Artikel zu, die selbst in einem Thema stecken):
      // dann wie bei unbekannten Artikeln über Überschrift und Vorspann suchen (12.12.)
      if (nr < 0 && OFFENLAGE.istArtikel()) {
        const treffer = OFFENLAGE.themaFinden(daten, OFFENLAGE.artikelTitel(), OFFENLAGE.artikelVorspann());
        if (treffer) { nr = treffer.nr; zusatz = "Ähnliches Thema, gefunden über Überschrift und Vorspann"; }
      }
    } else if (!eintrag && OFFENLAGE.istArtikel() && !OFFENLAGE.paywallErkennen(daten)) {
      const treffer = OFFENLAGE.themaFinden(daten, OFFENLAGE.artikelTitel(), OFFENLAGE.artikelVorspann());
      if (treffer) { nr = treffer.nr; zusatz = "Ähnliches Thema, gefunden über Überschrift und Vorspann"; }
    }
    if (nr >= 0) {
      const alt = OFFENLAGE.alternativen(daten, nr, einst, hier);
      if (alt.length >= 2) perspektivenZeigen(alt, daten.themen[nr], zusatz);
    }
  }
  return eintrag;
  }

  // Artikelwechsel ohne Neuladen (FAZ u. a. als Single-Page-App, 11.12.): alter Kasten weg, für den neuen Artikel neu
  // prüfen, sobald dessen Seitenkopf (Titel, Vorspann) da ist
  const uhr = setInterval(() => {
    if (!lebt()) { clearInterval(uhr); return; }
    const jetzt = OFFENLAGE.normurl(location.href);
    if (jetzt === hier) return;
    hier = jetzt;
    document.querySelectorAll("[data-offenlage-kasten]").forEach((k) => k.remove());
    setTimeout(() => { if (OFFENLAGE.normurl(location.href) === jetzt) artikelSeite(); }, 1500);
  }, 800);

  // 1b. Auf Springer-Seiten (nur wenn eingeschaltet): erst offene Berichte anderer Medien zeigen, einmal pro Besuch
  const springer = OFFENLAGE.springerSeite(location.hostname);
  if (springer && einst.springerHinweis && window.top === window) {
    let gesehenSchon = false;
    try { gesehenSchon = sessionStorage.getItem("offenlage-springer-weiter") === "1"; } catch (e) { /* ohne Speicher: zeigen */ }
    if (!gesehenSchon) {
      const ohneSpringer = { ...einst, ohneSpringer: true };
      let nr = eintrag && eintrag[1] >= 0 ? eintrag[1] : -1;
      if (nr < 0 && OFFENLAGE.istArtikel()) {
        const treffer = OFFENLAGE.themaFinden(daten, OFFENLAGE.artikelTitel(), OFFENLAGE.artikelVorspann());
        if (treffer) nr = treffer.nr;
      }
      const alt = nr >= 0 ? OFFENLAGE.alternativen(daten, nr, ohneSpringer, hier).slice(0, 4) : [];
      springerHinweis(springer, alt, nr >= 0 ? daten.themen[nr] : null);
    }
  }

  // 2. Links auf Übersichtsseiten markieren
  if (!einst.markieren) return;
  const gesehen = new WeakSet();
  // pro Artikel nur eine Marke, auch wenn Überschrift und Teaser getrennt verlinkt sind. Gemerkt wird der Link selbst:
  // Seiten wie welt.de bauen ihre Teaser nach dem Laden neu auf, dann ist der alte Link weg und der neue braucht die Marke
  const markiert = new Map();
  // Manche Seiten (FAZ, Vue/React) bauen Teaser nach dem Laden neu auf und werfen dabei unsere Marke wieder raus,
  // obwohl der Link bleibt. Darum merken wir uns die Marke je Link und setzen sie neu, wenn sie verschwunden ist.
  const marken = new WeakMap();      // Link -> Marke
  const neuGesetzt = new WeakMap();  // Link -> wie oft schon neu gesetzt (gegen Endlos-Wechsel mit der Seite)
  const erledigt = (url) => { const alt = markiert.get(url); return alt && alt.isConnected; };
  function verloreneMarken() {
    for (const [url, a] of markiert) {
      const m = marken.get(a);
      if (m && !m.isConnected && a.isConnected && (neuGesetzt.get(a) || 0) < 5) {
        neuGesetzt.set(a, (neuGesetzt.get(a) || 0) + 1);
        marken.delete(a);
        markiert.delete(url);
        gesehen.delete(a);
      }
    }
  }
  // Links, die nach der Teaser-Regel als offen markiert wurden: Seiten wie die FAZ setzen ihre Plus-Zeichen erst nach dem
  // Laden per Skript (11.12.: 30 im ausgelieferten HTML, 80 nach dem Aufbau) – solche Marken bei jedem Durchgang nachprüfen
  const regelOffen = new Set();
  function regelOffenNachpruefen(plus) {
    for (const a of [...regelOffen]) {
      if (!a.isConnected) { regelOffen.delete(a); continue; }
      const url = OFFENLAGE.normurl(a.href);
      if (OFFENLAGE.teaserStatus(regel, a) !== "p" && !plus.has(url)) continue;
      regelOffen.delete(a);
      const m = marken.get(a);
      if (m) m.remove();
      marken.delete(a);
      const ueber = (a.innerText || "").trim().length < 20 ? kartenUeberschrift(a) : null;
      setzen(a, false, themaFuer(a, OFFENLAGE.eintrag(daten, url), ueber), ueber);
    }
  }
  const karten = new WeakMap(); // und pro Teaser-Karte nur eine, auch wenn die Links leicht verschiedene Adressen haben
  const KARTE = "article,[data-block-el],[class*='teaser' i],li";
  const SCHLOSS_OFFEN = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.2" fill="currentColor"/><path d="M5.5 7V4.8a2.5 2.5 0 0 1 4.9-.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const SCHLOSS_ZU = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.2" fill="currentColor"/><path d="M5.5 7V4.8a2.5 2.5 0 0 1 5 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  const UEBERSCHRIFT = "h1,h2,h3,h4,h5,[class*='headline' i],[class*='title' i]";
  const regel = OFFENLAGE.teaserRegel(daten, location.hostname); // Plus-Zeichen am Teaser (ZEIT, WELT, FAZ …)
  // Website ganz ohne Paywall (t-online, tagesschau …): dort ist ohnehin alles offen – keine „offen“-Marken
  // (sonst sähe es aus, als wären nur die markierten Artikel frei) und kein Nachsehen auf den Artikelseiten
  const ohnePaywall = !OFFENLAGE.paywallSeite(daten, location.hostname);
  // Adressen, die irgendwo auf der Seite einen Plus-Teaser haben: Steht derselbe Artikel woanders ohne Plus-Zeichen
  // (Handelsblatt zeigt manche Artikel doppelt, einmal ohne Kennzeichen), gilt trotzdem Paywall
  function plusAdressen() {
    const aus = new Set();
    if (!regel) return aus;
    for (const karte of document.querySelectorAll(regel.karte)) {
      const a = karte.querySelector("a[href]");
      if (a && OFFENLAGE.teaserStatus(regel, a) === "p") {
        for (const l of karte.querySelectorAll("a[href]")) {
          if (l.closest(regel.karte) === karte) aus.add(OFFENLAGE.normurl(l.href)); // nicht die verschachtelter Karten
        }
      }
    }
    return aus;
  }
  const markieren = () => {
    verloreneMarken();
    const plus = plusAdressen();
    if (regel) regelOffenNachpruefen(plus);
    const alle = [...document.querySelectorAll("a[href]")].filter((a) => !gesehen.has(a));
    // Links mit Überschrift zuerst, damit die Marke an der Überschrift steht und nicht am Teasertext
    alle.sort((a, b) => (b.querySelector(UEBERSCHRIFT) ? 1 : 0) - (a.querySelector(UEBERSCHRIFT) ? 1 : 0));
    for (const a of alle) {
      gesehen.add(a);
      const url = OFFENLAGE.normurl(a.href);
      if (erledigt(url)) { if (!zweitstelle(a, url)) gesehen.delete(a); continue; } // sonst später nochmal ansehen, falls der markierte Link ersetzt wird
      const e = OFFENLAGE.eintrag(daten, url);
      // nur Überschriften, keine Bild- oder Kurzlinks; innerText zählt nur sichtbaren Text (nicht <noscript>-Bildtexte).
      // Ausnahme: leere Klickflächen über der ganzen Karte (SZ seit 11.12.: <a aria-label="Artikelverlinkung:"> ohne Text,
      // die Überschrift steht daneben) – dann kommt die Marke an die Überschrift der Karte
      let ueber = null;
      if (!a.innerText || a.innerText.trim().length < 20) {
        ueber = regel && eigeneSeite(a) ? kartenUeberschrift(a) : null;
        if (!ueber) { gesehen.delete(a); continue; }
      }
      // unsichtbare Fassungen (z. B. Mobil-Layout neben dem Desktop-Layout) überspringen – sonst landet die Marke dort
      if (!ueber && !a.getClientRects().length) { gesehen.delete(a); continue; }
      // Ersatzlinks für Screenreader-freie Klickflächen (ZEIT: zon-teaser__faux-link) tragen keine sichtbare Überschrift
      if (a.closest("[aria-hidden='true']")) continue;
      if (url === hier) continue;   // Link auf den Artikel, auf dem man gerade ist
      if (OFFENLAGE.dienstLink(a)) continue;   // Datenschutzerklärung, Impressum und alles andere im Seitenfuß
      let nachRegel = eigeneSeite(a) ? OFFENLAGE.teaserStatus(regel, a) : null;
      // auf Artikelseiten ist das ganze <article> eine „Karte“ mit Plus-Zeichen – Autoren- und Textlinks darin sind keine Teaser
      if (nachRegel && regel && hauptartikel(a.closest(regel.karte) || document.body)) nachRegel = null;
      if (nachRegel === "o" && plus.has(url)) nachRegel = "p";
      if (!nachRegel && OFFENLAGE.plusLink(a)) nachRegel = "p"; // Focus: Plus-Artikel liegen auf focusplus.de
      let karte = nachRegel && regel ? a.closest(regel.karte) : a.closest(KARTE);
      if (karte && new Set([...karte.querySelectorAll("a[href]")].map((l) => OFFENLAGE.normurl(l.href))).size > 3) {
        karte = null; // ein Container mit vielen Artikeln ist keine einzelne Karte
      }
      if (karte && karte.isConnected && erledigt(karten.get(karte))) { gesehen.delete(a); continue; }
      if (nachRegel) {
        // die Website kennzeichnet selbst: das gilt vor unseren Daten (die auf dieser Seite älter sein können)
        markiert.set(url, a);
        if (karte) karten.set(karte, url);
        setzen(a, nachRegel === "o", nachRegel === "p" ? themaFuer(a, e, ueber) : null, ueber);
        if (nachRegel === "o") regelOffen.add(a);
        continue;
      }
      if (ohnePaywall && (!e || e[0] !== "p")) continue; // 12.12.: auch keine „offen“ an Links zu anderen freien Medien (tagesschau → sportschau)
      if (!e || e[0] === "u") {
        // Offenlage kennt den Artikel nicht: selbst nachsehen, sobald der Teaser sichtbar wird (nur gleiche Website)
        if (eigeneSeite(a) && !(regel && regel.ohneNachsehen)) { markiert.set(url, a); if (karte) karten.set(karte, url); spaeterPruefen(a, url); }
        continue;
      }
      markiert.set(url, a);
      if (karte) karten.set(karte, url);
      setzen(a, e[0] === "o", e[0] === "p" ? themaFuer(a, e, ueber) : null, ueber);
    }
  };

  // Derselbe Artikel an einer zweiten Stelle der Seite (SPIEGEL 12.12.: oben in „Neueste Nachrichten“ und unten im großen
  // Themenblock – die Marke landete nur in der Leiste). Eine Marke pro Teaser-Karte statt pro Adresse; der Status wird
  // trotzdem nur einmal ermittelt und gilt für alle Stellen. Bild- und Textlink derselben Karte bleiben bei einer Marke.
  const ergebnis = new Map(); // Adresse → [offen, thema] der gesetzten Marke
  const zweit = new Map();    // Adresse → (Karte → Link) weitere Stellen, die auf das Ergebnis warten
  // 31.12. (Übermedien): Die Dachzeile „teaser__kicker“ ist selbst ein Link und galt als eigene Karte. Umschließt die Karte der Regel die allgemeine, gilt sie;
  // wo sie nur der Link selbst ist (RND, Stuttgarter Zeitung), bleibt es bei der allgemeinen
  function einzelKarte(a) {
    const klein = (k) => k && new Set([...k.querySelectorAll("a[href]")].map((l) => OFFENLAGE.normurl(l.href))).size <= 3 ? k : null;
    const eigene = regel ? klein(a.closest(regel.karte)) : null, allgemein = klein(a.closest(KARTE));
    return eigene && (!allgemein || eigene.contains(allgemein)) ? eigene : allgemein;
  }
  function zweitstelle(a, url) {
    const erst = markiert.get(url);
    if (!a.innerText || a.innerText.trim().length < 20 || !a.getClientRects().length || a.closest("[aria-hidden='true']")) return false;
    const k1 = einzelKarte(erst), k2 = einzelKarte(a);
    if (!k1 || !k2 || k1 === k2 || k1.contains(a) || k2.contains(erst)) return false;
    if (k2.querySelector(".offenlage-marke")) return true;
    if (ergebnis.has(url)) { setzen(a, ...ergebnis.get(url)); return true; }
    if (!zweit.has(url)) zweit.set(url, new Map());
    if (!zweit.get(url).has(k2)) zweit.get(url).set(k2, a); // pro Karte nur ein Link (Überschrift vor Anrisstext)
    return true;
  }

  // Der Artikel selbst auf einer Artikelseite ist kein Teaser: Karte mit der <h1> oder mit Fließtext (BILD 12.12.: die <h1>
  // ist unsichtbar und steht außerhalb des <article>, die sichtbare Überschrift bekam „offen“, obwohl BILDplus)
  const artikelSeiteJa = OFFENLAGE.istArtikel();
  function hauptartikel(k) {
    if (!k) return false;
    if (k.querySelector("h1")) return true;
    // 12.12.: BILD hat die Überschrift außerhalb des <article>, der Text hinter der Paywall ist kurz – auf einer
    // Artikelseite ist eine Karte, die höher als anderthalb Bildschirme ist, der Artikel selbst und kein Teaser
    if (artikelSeiteJa && k.getBoundingClientRect().height > innerHeight * 1.5) return true;
    let lang = 0;
    for (const p of k.querySelectorAll("p")) if ((p.textContent || "").trim().length > 80 && ++lang >= 3) return true;
    return false;
  }

  // Überschrift der Teaser-Karte zu einem textlosen Link (nicht die einer verschachtelten Karte, nicht in einem anderen Link)
  function kartenUeberschrift(a) {
    const karte = a.closest(regel.karte);
    if (!karte || hauptartikel(karte)) return null; // 12.12.: im Artikel selbst keine Zwischenüberschrift markieren (BILD)
    return [...karte.querySelectorAll("h1,h2,h3,h4")].find((h) => h.closest(regel.karte) === karte && !h.closest("a[href]") &&
      h.getClientRects().length > 0 && (h.innerText || "").trim().length >= 10) || null;
  }

  // Thema zu einem Paywall-Teaser: aus den Daten, sonst über die Überschrift (wie auf der Artikelseite)
  function themaFuer(a, e, ueber) {
    let nr = e && e[1] >= 0 ? e[1] : -1;
    if (nr < 0) {
      const treffer = OFFENLAGE.themaFinden(daten, ((ueber || a).innerText || "").trim());
      if (treffer) nr = treffer.nr;
    }
    return nr >= 0 ? daten.themen[nr] : null;
  }

  // Marke an die Überschrift setzen
  function setzen(a, offen, thema, ueber) {
    thema = ohneSeite(thema);
    if (a.querySelector(".offenlage-marke") || (ueber && ueber.querySelector(".offenlage-marke"))) return;
    {
      const marke = document.createElement("span");
      marke.className = "offenlage-marke " + (offen ? "offenlage-offen" : "offenlage-paywall");
      marke.innerHTML = (offen ? SCHLOSS_OFFEN : SCHLOSS_ZU) + "<span>" + (offen ? "offen" : "Paywall") + "</span>";
      marke.title = offen ? "Offenlage: offen lesbar" : "Offenlage: hinter der Paywall";
      if (!offen && thema && thema.s) {
        // Paywall, aber Offenlage kennt das Thema: „offen lesen →“ öffnet die Themenseite statt des Artikels
        const mehr = document.createElement("em");
        mehr.className = "offenlage-mehr";
        mehr.textContent = "offen lesen →";
        mehr.title = "Thema auf Offenlage öffnen" + (thema.sn ? ` · offen bei ${thema.sn} ${thema.sn === 1 ? "Medium" : "Medien"}` : "");
        mehr.setAttribute("role", "link");
        mehr.tabIndex = 0;
        const oeffnen = (ev) => {
          ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
          window.open(thema.s, "_blank", "noopener");
        };
        mehr.addEventListener("click", oeffnen, true);
        mehr.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") oeffnen(ev); }, true);
        // manche Seiten reagieren schon auf mousedown/pointerdown (eigene Klicklogik am Teaser)
        for (const typ of ["mousedown", "pointerdown", "mouseup", "pointerup"]) mehr.addEventListener(typ, (ev) => ev.stopPropagation(), true);
        marke.appendChild(mehr);
        marke.classList.add("offenlage-mitlink");
      }
      // in die Überschrift selbst setzen (innerstes Element mit Text), damit Flex-Layouts sie nicht aufziehen;
      // innerText statt textContent: <noscript>-Bildtexte (z. B. Autorenfoto neben dem Titel) zählen nicht
      // nur sichtbare Elemente: SPIEGEL & Co. haben in einem Link oft Mobil- und Desktop-Fassung der Überschrift
      const sicht = (x) => x && x.getClientRects().length > 0;
      let ziel = ueber || [...a.querySelectorAll(UEBERSCHRIFT)].find(sicht) || a;
      // absteigen in das Kind mit dem meisten sichtbaren Text: das ist die Überschrift, nicht Dachzeile oder Autorenzeile
      const laenge = (k) => (k.innerText || "").trim().length;
      // 2.1.2027 (Volksfreund, „Meistgelesen“): Dort steht die Überschrift ohne eigenes Element neben der Dachzeile, und die Marke
      // rutschte in die Dachzeile. Dachzeilen zählen nur, wenn es sonst nichts gibt; eigener Text des Elements hält die Marke fest
      const DACHZEILE = "[data-cy*='kicker' i],[class*='kicker' i],[class*='dachzeile' i],[class*='overline' i]";
      const eigenerText = (k) => [...k.childNodes].reduce((n, x) => n + (x.nodeType === 3 ? x.data.trim().length : 0), 0);
      for (;;) {
        let kinder = [...ziel.children].filter((k) => sicht(k) && laenge(k) >= 10 &&
                                               !/^(svg|img|picture|figure)$/i.test(k.tagName) && !k.classList.contains("offenlage-marke"));
        const ohneDach = kinder.filter((k) => !k.matches(DACHZEILE));
        if (ohneDach.length || eigenerText(ziel) >= 10) kinder = ohneDach;
        if (!kinder.length || eigenerText(ziel) > Math.max(...kinder.map(laenge))) break;
        ziel = kinder.reduce((best, k) => (laenge(k) >= laenge(best) ? k : best));
      }
      if (!ueber && versteckt(ziel, a)) {
        // Überschrift nur für Screenreader (BILD: teaser__title--vh, sonst sr-only): sichtbar steht sie im Bild.
        // Dann kommt die Marke oben rechts aufs Teaserbild (links oben sitzt oft das Plus-Logo der Seite), sonst ans Ende des Links.
        const bild = [...a.querySelectorAll("figure,picture")].find((x) => sicht(x) && !versteckt(x, a));
        if (bild) {
          if (getComputedStyle(bild).position === "static") bild.style.position = "relative";
          marke.classList.add("offenlage-auf-bild");
          bild.appendChild(marke);
        } else {
          a.appendChild(marke);
        }
      } else {
        ziel.appendChild(marke);
        // liegt sie trotzdem auf fremdem Text (Zeile mit fester Höhe), bekommt sie eine eigene Zeile am Ende des Links
        if (!ueber && ziel !== a && verdecktText(marke, a)) { marke.classList.add("offenlage-zeile"); a.appendChild(marke); }
      }
      marken.set(a, marke);
      // Seiten wie die FAZ machen die Überschrift beim Überfahren per opacity blasser – unsere Marke darin verblasste mit.
      // Die Elemente zwischen Marke und Link behalten darum volle Deckkraft (12.12.).
      for (let e = marke.parentElement, n = 0; e && e !== document.body && n < 8; e = e.parentElement, n++) {
        e.classList.add("offenlage-pfad");
        if (e === a) break;
      }
    }
    if (!offen) paywallKarte(a, ueber);
    // dasselbe Ergebnis an die weiteren Stellen desselben Artikels
    const url = OFFENLAGE.normurl(a.href);
    if (!offen && thema && thema.s) themaMerken(url, thema.s);
    ergebnis.set(url, [offen, thema]);
    const weitere = zweit.get(url);
    if (weitere) {
      zweit.delete(url);
      for (const [k, w] of weitere) if (w !== a && w.isConnected && !k.querySelector(".offenlage-marke")) setzen(w, offen, thema);
    }
  }

  // Liegt die Marke auf Text, der nicht zu ihr gehört? (mehr als ein paar Punkte, Zeilen berühren sich oft)
  function verdecktText(marke, in_) {
    const m = marke.getBoundingClientRect();
    const lauf = document.createTreeWalker(in_, NodeFilter.SHOW_TEXT);
    while (lauf.nextNode()) {
      const n = lauf.currentNode;
      if (marke.contains(n) || !n.data.trim()) continue;
      const b = document.createRange();
      b.selectNodeContents(n);
      for (const r of b.getClientRects()) {
        if (Math.min(m.right, r.right) - Math.max(m.left, r.left) > 4 && Math.min(m.bottom, r.bottom) - Math.max(m.top, r.top) > 4) return true;
      }
    }
    return false;
  }

  // Modus (12.12.): im Hardcore-Modus liegt über Paywall-Karten ein dunkler Schleier, die Marke darüber. Jede
  // Paywall-Karte bekommt eine Klasse, Modus und Pause stehen als Klassen an <html> – ein Wechsel im Popup wirkt sofort.
  // Karte = Teaser-Karte der Regel bzw. eine Karte mit höchstens drei Artikeln, sonst nur der Link selbst;
  // nie etwas mit der Hauptüberschrift (Artikelseite).
  function paywallKarte(a, ueber) {
    let k = (regel && a.closest(regel.karte)) || einzelKarte(a);
    if (k && new Set([...k.querySelectorAll("a[href]")].map((l) => OFFENLAGE.normurl(l.href))).size > 3) k = null;
    k = k || (ueber && ueber.closest(KARTE)) || a;
    if (hauptartikel(k) || k.closest("h1")) return;
    k = sichtbareKarte(k);
    k.classList.add("offenlage-pw-karte"); k.dataset.offenlagePw = "karte"; // 12.12.: Attribut, weil Angular (Handelsblatt) Klassen neu setzt
    // Schleier statt opacity (12.12.): opacity an der Karte machte auch unsere Marke blass. Ein Schleier liegt über dem
    // ganzen Teaser, die Marke darüber; Klicks gehen hindurch. Eigenes Element statt ::after (Teaser nutzen ::after oft
    // als Klickfläche). Die Karte wird ein eigener Stapel (isolation), damit der Schleier nie über Kopfleisten der Seite liegt.
    schleierSetzen(k);
    // SPIEGEL: Die Dachzeile eines Themenblocks („Umgang mit der AfD“) steht vor dem Aufmacher-Teaser, nicht darin –
    // ist der Aufmacher Paywall, bekommt die Dachzeile denselben Schleier (12.12.)
    const huelle = k.closest("[data-block-el='articleTeaser']");
    const kopf = huelle && huelle.previousElementSibling;
    if (kopf && kopf.matches("[data-block-el='title']") && !kopf.querySelector(".offenlage-marke")) {
      kopf.classList.add("offenlage-pw-kopf"); kopf.dataset.offenlagePw = "kopf";
      schleierSetzen(kopf);
    }
    // Teile mit eigener Ebene auf dem Weg zur Marke (SPIEGEL: Textspalte z-40, WELT: Überschriften-Link z-index 1) halten die
    // Marke unter dem Schleier fest – im Hardcore-Modus verliert der ganze Weg seine Ebene (z-index: auto), der Rest des
    // Teasers bleibt, wie er ist. Alle Elemente, nicht nur die mit z-index: WELT setzt ihn erst nach dem Markieren.
    for (const m of k.querySelectorAll(".offenlage-marke")) {
      for (let e = m.parentElement; e && e !== k; e = e.parentElement) { e.classList.add("offenlage-ebene-frei"); e.dataset.offenlageFrei = ""; }
    }
  }
  // Die sichtbare Karte ist oft eine Hülle um das <article> (Focus: BlockItem--CardStyle mit Rand, das Bild ragt über das
  // <article> hinaus). Bis zu drei Ebenen hoch, solange die Hülle keinen anderen Artikel enthält und kaum größer ist.
  function sichtbareKarte(k) {
    const artikel = (e) => new Set([...e.querySelectorAll("a[href]")].filter((l) => eigeneSeite(l) || OFFENLAGE.plusLink(l))
      .map((l) => OFFENLAGE.normurl(l.href)));
    // 12.12.: ein Inline-Link als Karte (Sächsische, Newsticker) gibt nur eine Zeilenhöhe her – dann den Block drumherum nehmen
    for (let i = 0; i < 2 && k.parentElement && getComputedStyle(k).display === "inline"; i++) {
      const vorher = artikel(k);
      if ([...artikel(k.parentElement)].some((u) => !vorher.has(u))) break;
      k = k.parentElement;
    }
    const eigen = artikel(k);
    const r0 = k.getBoundingClientRect();
    for (let i = 0; i < 3; i++) {
      const h = k.parentElement;
      if (!h || h === document.body || h === document.documentElement || h.querySelector("h1")) break;
      const r = h.getBoundingClientRect();
      if (r.width > r0.width + 240 || r.height > r0.height * 1.35 + 120) break;
      if ([...artikel(h)].some((u) => !eigen.has(u))) break;
      k = h;
    }
    return k;
  }
  function schleierSetzen(e) {
    if (e.querySelector(":scope > .offenlage-schleier")) return;
    if (getComputedStyle(e).position === "static") { e.classList.add("offenlage-pw-rel"); e.dataset.offenlageRel = ""; }
    // 21.12. (heise.de): Die Teaser-Karte ist ein <a> mit display:inline um Blöcke – daran hängt ein absoluter Schleier
    // mit 0 × 0 Punkten. Im Hardcore-Modus wird sie ein Block (die Seite sieht dabei gleich aus, die Blöcke darin bleiben).
    if (getComputedStyle(e).display === "inline") e.dataset.offenlageBlock = "";
    const schleier = document.createElement("span");
    schleier.className = "offenlage-schleier";
    schleier.setAttribute("aria-hidden", "true");
    e.appendChild(schleier);
  }
  function ansichtSetzen(e) {
    const h = document.documentElement.classList;
    const ruht = OFFENLAGE.pausiertAuf(e, location.hostname);
    h.toggle("offenlage-pausiert", ruht);
    h.toggle("offenlage-pw-abdunkeln", !ruht && e.paywallArtikel === "abdunkeln");
  }
  ansichtSetzen(einst);
  try {
    chrome.storage.onChanged.addListener(async (aenderung, bereich) => {
      if (bereich === "sync" && (aenderung.modus || aenderung.pausiert) && lebt()) ansichtSetzen(await OFFENLAGE.einstellungen());
    });
    // Das Popup zählt die Marken dieser Seite („Diese Seite: 14 offen, 9 Paywall“)
    chrome.runtime.onMessage.addListener((nachricht, absender, antwort) => {
      if (nachricht !== "zaehlen") return;
      antwort({ offen: document.querySelectorAll(".offenlage-marke.offenlage-offen").length,
                paywall: document.querySelectorAll(".offenlage-marke.offenlage-paywall").length });
    });
  } catch (e) { /* Erweiterung neu geladen */ }

  // Nur für Screenreader gedacht (sichtbar steht der Text woanders, etwa im Bild)?
  function versteckt(el, bis) {
    for (let x = el; x && x !== bis.parentElement; x = x.parentElement) {
      if (/(^|[-_ ])(vh|sr-only|visually-hidden|visuallyhidden|screen-reader)/i.test(x.className && x.className.baseVal === undefined ? x.className : "")) return true;
      const cs = getComputedStyle(x);
      if (cs.visibility === "hidden" || cs.opacity === "0") return true;
      if (cs.position === "absolute" && cs.clip && cs.clip !== "auto") return true;
      if (/inset\(50%|polygon\(0(px)? 0(px)?, 0(px)? 0(px)?/.test(cs.clipPath || "")) return true;
      const r = x.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return true;
    }
    return false;
  }

  // ---- Selbst prüfen: Artikelseite derselben Website laden und dieselben Merkmale lesen wie sammeln.py.
  // Ergebnisse bleiben drei Tage im Browser gespeichert; höchstens drei Abrufe gleichzeitig, nur sichtbare Teaser.
  function eigeneSeite(a) {
    try {
      const u = new URL(a.href, location.href);
      // Artikel liegen meist mindestens zwei Ebenen tief; Tagesspiegel hat sie direkt unter / mit Nummer am Ende
      // 12.12.: Badische Zeitung legt Artikel als langen Slug direkt unter / ab (mind. vier Wörter mit Bindestrich)
      const tief = u.pathname.split("/").filter(Boolean).length >= 2 || /-\d{6,}\.html$/.test(u.pathname) ||
                   /^\/[a-z0-9äöüß]+(-[a-z0-9äöüß]+){3,}\/?$/i.test(u.pathname);
      return u.hostname === location.hostname && tief &&
             /[a-z]-[a-z0-9]/i.test(u.pathname) && !/\.(jpg|png|pdf)$/i.test(u.pathname);
    } catch (e) { return false; }
  }
  const SPEICHER = "selbstgeprueft";
  let gespeichert = null;
  async function speicher() {
    if (!gespeichert) {
      let s = {};
      try { if (lebt()) s = await chrome.storage.local.get(SPEICHER); } catch (e) { /* Erweiterung neu geladen */ }
      const jetzt = Date.now();
      gespeichert = Object.fromEntries(Object.entries(s[SPEICHER] || {}).filter(([, v]) => jetzt - v[1] < 3 * 864e5));
    }
    return gespeichert;
  }
  let themaSchreiben = false;
  function themaMerken(url, s) {
    if (teaserThemen[url] && teaserThemen[url][0] === s) return;
    teaserThemen[url] = [s, Date.now()];
    if (themaSchreiben) return;
    themaSchreiben = true;
    setTimeout(() => {
      themaSchreiben = false;
      if (!lebt()) return;
      const jetzt = Date.now();
      for (const [u, g] of Object.entries(teaserThemen)) if (jetzt - g[1] > 3 * 864e5) delete teaserThemen[u];
      try { chrome.storage.local.set({ teaserThemen2: teaserThemen }).catch(() => {}); } catch (e) { /* neu geladen */ }
    }, 2000);
  }
  let schreibenGeplant = false;
  function merken(url, status) {
    gespeichert[url] = [status, Date.now()];
    if (!schreibenGeplant) {
      schreibenGeplant = true;
      setTimeout(() => {
        schreibenGeplant = false;
        if (!lebt()) return;
        try { chrome.storage.local.set({ [SPEICHER]: gespeichert }).catch(() => {}); } catch (e) { /* neu geladen */ }
      }, 2000);
    }
  }
  const warteschlange = [];
  const laeuft = new Set();
  let laufend = 0, abrufe = 0;
  const sichtbar = new IntersectionObserver((eintraege) => {
    for (const x of eintraege) {
      if (!x.isIntersecting) continue;
      sichtbar.unobserve(x.target);
      warteschlange.push(x.target);
    }
    abarbeiten();
  }, { rootMargin: "300px" });
  async function spaeterPruefen(a, url) {
    a.dataset.offenlageUrl = url;
    const s = await speicher();
    if (s[url]) { if (s[url][0] !== "u") { const z = aktuell(a, url); setzen(z, s[url][0] === "o", s[url][0] === "p" ? themaFuer(z) : null); } return; }
    if (laeuft.has(url)) return; // wird schon abgerufen; das Ergebnis landet am dann aktuellen Link
    sichtbar.observe(a);
  }
  async function abarbeiten() {
    while (laufend < 3 && warteschlange.length && abrufe < 80) {
      const a = warteschlange.shift();
      if (!a.isConnected) continue; // inzwischen neu aufgebaut: der Nachfolger kommt selbst in die Schlange
      laeuft.add(a.dataset.offenlageUrl);
      laufend++; abrufe++;
      pruefen(a).finally(() => { laufend--; abarbeiten(); });
    }
  }
  async function pruefen(a) {
    const url = a.dataset.offenlageUrl;
    let status = "u";
    try {
      const r = await fetch(a.href, { credentials: "omit" });
      const html = await r.text();
      const verlag = html.match(/"paywall":\{"attributes":\{[^}]*?"is_active":(true|false)/);
      const aregel = OFFENLAGE.artikelRegel(location.hostname);
      const eigen = aregel ? OFFENLAGE.artikelStatus(new DOMParser().parseFromString(html, "text/html"), location.hostname) : null;
      const funke = OFFENLAGE.funkeStatus(html);
      if (eigen) status = eigen;
      else if (funke) status = funke;
      else if (verlag) status = verlag[1] === "true" ? "p" : "o";
      else if (aregel && aregel.iaffFalsch) status = "u";
      else if (/"isAccessibleForFree"\s*:\s*("?)false\1/i.test(html)) status = "p";
      else if (/"isAccessibleForFree"\s*:\s*("?)true\1/i.test(html)) status = "o";
    } catch (e) { /* Netzfehler: unklar lassen */ }
    (await speicher()); merken(url, status);
    laeuft.delete(url);
    if (status !== "u") { const z = aktuell(a, url); setzen(z, status === "o", status === "p" ? themaFuer(z) : null); }
  }
  // der Link, der jetzt auf der Seite steht: der ursprüngliche oder sein Nachfolger nach einem Neuaufbau
  function aktuell(a, url) {
    if (a.isConnected) return a;
    const neu = [...document.querySelectorAll("a[href]")].find((l) => l.getClientRects().length &&
      (l.innerText || "").trim().length >= 20 && OFFENLAGE.normurl(l.href) === url);
    if (neu) { markiert.set(url, neu); return neu; }
    return a;
  }
  stilEinfuegen();
  markieren();
  let wartet = false;
  const beobachter = new MutationObserver(() => {
    if (!lebt()) { beobachter.disconnect(); return; }
    if (wartet) return;
    wartet = true;
    setTimeout(() => { wartet = false; markieren(); }, 800);
  });
  beobachter.observe(document.body, { childList: true, subtree: true });

  function stilEinfuegen() {
    const s = document.createElement("style");
    s.textContent = `
      /* Marken wie Entwurf 5 (12.12.): kleine runde Etiketten, Mono, Lime nur für „offen“ */
      .offenlage-marke{display:inline-flex!important;align-items:center!important;gap:3px!important;width:auto!important;height:auto!important;
        max-width:max-content!important;flex:none!important;align-self:center!important;position:relative!important;
        margin:0 0 0 .45em!important;padding:2px 6px 2px 5px!important;border:0!important;border-radius:4px!important;clip-path:none!important;
        font:600 10px/1.35 "IBM Plex Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace!important;
        letter-spacing:.03em!important;vertical-align:middle;text-transform:uppercase;text-decoration:none!important;white-space:nowrap!important;
        box-shadow:none!important;-webkit-font-smoothing:antialiased}
      .offenlage-marke svg{width:10px!important;height:10px!important;flex:none!important;display:block!important}
      .offenlage-marke span{all:unset;display:inline!important}
      .offenlage-offen{background:#d4ff3a!important;color:#141414!important;box-shadow:inset 0 0 0 1px rgba(20,20,20,.16)!important}
      .offenlage-paywall{background:#141414!important;color:#fafaf7!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)!important}
      .offenlage-marke.offenlage-auf-bild{position:absolute!important;left:auto!important;right:8px!important;top:8px!important;margin:0!important;z-index:2147483000!important}
      .offenlage-marke.offenlage-zeile{display:flex!important;margin:.35em 0 0!important}
      .offenlage-mitlink{padding-right:2px!important;z-index:2147483000!important}
      .offenlage-mehr{all:unset;display:inline-block!important;margin-left:5px!important;padding:1px 5px!important;border-radius:3px!important;cursor:pointer!important;
        background:#d4ff3a!important;color:#141414!important;font:600 10px/1.35 "IBM Plex Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace!important;
        text-transform:none!important;letter-spacing:0!important;white-space:nowrap!important}
      .offenlage-mehr:hover,.offenlage-mehr:focus-visible{background:#fff!important;color:#41550c!important;outline:none!important}
      /* Hardcore: dunkler Schleier über Paywall-Teasern, Überfahren holt sie zurück */
      .offenlage-schleier{display:none!important}
      /* nur für den Schleier positioniert: schlafende Versätze der Seite (SPIEGEL-Dachzeile: top 80px bei position static)
         dürfen dadurch nicht wirksam werden */
      html.offenlage-pw-abdunkeln [data-offenlage-rel]{position:relative!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;inset:auto!important}
      html.offenlage-pw-abdunkeln [data-offenlage-pw=karte],html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf]{isolation:isolate!important}
      html.offenlage-pw-abdunkeln [data-offenlage-block]{display:block!important}
      html.offenlage-pw-abdunkeln [data-offenlage-frei]{z-index:auto!important}
      html.offenlage-pw-abdunkeln [data-offenlage-pw=karte] > .offenlage-schleier,html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf] > .offenlage-schleier{display:block!important;position:absolute!important;inset:0!important;
        z-index:2147482990!important;pointer-events:none!important;margin:0!important;border-radius:inherit!important;
        background:rgba(20,20,20,.55)!important;-webkit-backdrop-filter:grayscale(1)!important;backdrop-filter:grayscale(1)!important;transition:opacity .15s!important}
      html.offenlage-pw-abdunkeln [data-offenlage-pw=karte]:hover > .offenlage-schleier,
      html.offenlage-pw-abdunkeln [data-offenlage-pw=karte]:focus-within > .offenlage-schleier,
      html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf]:hover > .offenlage-schleier,
      html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf]:has(+ :hover) > .offenlage-schleier,
      html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf]:hover + * [data-offenlage-pw=karte] > .offenlage-schleier,
      html.offenlage-pw-abdunkeln [data-offenlage-pw=kopf]:hover + [data-offenlage-pw=karte] > .offenlage-schleier{opacity:0!important}
      html.offenlage-pw-abdunkeln [data-offenlage-pw=karte] .offenlage-marke{z-index:2147482995!important}
      .offenlage-pfad{opacity:1!important}
      /* Pause: keine Marken und keine Kästen */
      html.offenlage-pausiert .offenlage-marke,html.offenlage-pausiert [data-offenlage-kasten]{display:none!important}`;
    document.head.appendChild(s);
  }

  // Wortmarke wie im Popup (Unbounded 800, als Pfade; Funktion, weil der Kasten schon vor dieser Zeile gebaut wird) – auf fremden Seiten laden wir keine Schrift), Schloss auf der Grundlinie
  function logo() { return '<svg class="lg" viewBox="0 -840 8620 860" role="img" aria-label="Offenlage"><path fill="currentColor" d="M485 17Q350 17 248 -32Q147 -81 90 -169Q34 -257 34 -375Q34 -493 90 -581Q147 -669 248 -718Q350 -767 485 -767Q620 -767 722 -718Q823 -669 880 -581Q936 -493 936 -375Q936 -257 880 -169Q823 -81 722 -32Q620 17 485 17ZM485 -190Q552 -190 600 -212Q649 -235 675 -276Q701 -318 701 -375Q701 -432 675 -474Q649 -515 600 -538Q552 -560 485 -560Q418 -560 370 -538Q321 -515 295 -474Q269 -432 269 -375Q269 -318 295 -276Q321 -235 370 -212Q418 -190 485 -190Z M1138 -450H1685V-255H1138ZM1704 -750V-555H1149L1258 -662V0H1025V-750Z M1909 -450H2456V-255H1909ZM2475 -750V-555H1920L2029 -662V0H1796V-750Z M3222 -457V-293H2665V-457ZM2824 -375 2777 -85 2686 -186H3257V0H2546L2602 -375L2546 -750H3252V-564H2686L2777 -665Z M4055 -166 3988 -152V-750H4214V0H3922L3519 -598L3585 -612V0H3360V-750H3661Z M4566 -750V-103L4461 -207H5020V0H4333V-750Z M5257 -135V-321H5771V-135ZM5672 -750 6008 0H5759L5487 -649H5550L5277 0H5029L5364 -750Z M6836 -324Q6833 -258 6809 -196Q6785 -135 6739 -86Q6693 -38 6623 -10Q6553 17 6459 17Q6371 17 6294 -8Q6217 -34 6158 -84Q6099 -133 6066 -206Q6032 -279 6032 -375Q6032 -471 6066 -544Q6099 -617 6160 -666Q6220 -716 6300 -742Q6379 -767 6471 -767Q6598 -767 6690 -729Q6781 -691 6837 -624Q6893 -557 6909 -470H6675Q6666 -503 6638 -526Q6609 -550 6567 -562Q6525 -575 6473 -575Q6409 -575 6362 -553Q6316 -531 6291 -487Q6266 -443 6266 -375Q6266 -307 6294 -261Q6321 -215 6372 -192Q6424 -169 6494 -169Q6562 -169 6614 -187Q6667 -205 6699 -240Q6731 -275 6737 -327ZM6512 -233V-395H6916V0H6753L6719 -292L6762 -233Z M7677 -457V-293H7120V-457ZM7279 -375 7232 -85 7141 -186H7712V0H7001L7057 -375L7001 -750H7707V-564H7141L7232 -665Z"/><g transform="translate(7850 -820) scale(8.2)"><path d="M20 58 V40 A26 26 0 0 1 69.6 29" fill="none" stroke="currentColor" stroke-width="21"/><rect x="4" y="50" width="84" height="47.5" rx="9" fill="#d4ff3a" stroke="currentColor" stroke-width="5"/><circle cx="46" cy="69" r="6" fill="#111"/><rect x="42.5" y="71" width="7" height="14" rx="2" fill="#111"/></g></svg>'; }

  // Gestaltung der Kästen wie Entwurf 5 der Website und das Popup (12.12.): helles Papier, feine Linien, runde Ecken,
  // Mono-Kicker, Überfahren dunkelgrün, Lime nur als Akzent. Auf fremden Seiten keine Schriften laden: Inter, falls installiert.
  function kastenBasis() { return `
        :host{all:initial;--ink:#141414;--paper:#fafaf7;--white:#fff;--surface:#f0f1eb;--muted:#62645d;--line:#e2e4dc;
          --lime:#d4ff3a;--green:#41550c;--mono:"IBM Plex Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace}
        *{box-sizing:border-box}
        .lg{width:auto;flex:none;display:block;color:var(--ink)}
        .x{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;margin:0;
           background:var(--white);border:1px solid var(--line);border-radius:999px;color:var(--muted);cursor:pointer;
           font:400 17px/1 system-ui,sans-serif}
        .x:hover{border-color:#96a16d;color:var(--ink)}
        :focus-visible{outline:2px solid #728d00;outline-offset:2px}
        ul{list-style:none;margin:0;padding:0}
        li{border-top:1px solid var(--line)}
        li:first-child{border-top:0}
        li a{display:block;padding:8px 0 9px;color:var(--ink);text-decoration:none}
        .qz{display:flex;align-items:baseline;gap:8px}
        li b{font-weight:600;font-size:13px;transition:color .12s}
        .qz span{margin-left:auto;font:11px/1.3 var(--mono);color:var(--muted);white-space:nowrap}
        .bh{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:2px;
            font-size:12.5px;line-height:1.35;color:#3d3f39;transition:color .12s}
        li a:hover b,li a:focus-visible b,li a:hover .bh,li a:focus-visible .bh{color:var(--green)}
        .t,.u{font:13px/1.4 ${schrift()};color:var(--muted);margin:0 0 5px}
        .medien{display:flex;flex-wrap:wrap;align-items:center;gap:5px 6px;margin:11px 0 2px;font-size:12px;color:var(--muted)}
        .medien b{padding:3px 8px;border-radius:5px;background:var(--surface);color:var(--ink);font-weight:600;line-height:1.35}`; }
  function schrift() { return `"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; }

  // Eingeklappte Leiste auf freien Artikeln; Klick öffnet den Kasten (wie bei Paywall, nur andere Überschrift)
  function perspektivenZeigen(alternativen, thema, zusatz) {
    thema = ohneSeite(thema);
    const wirt = document.createElement("div");
    wirt.dataset.offenlageKasten = "1";
    wirt.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483646";
    const schatten = wirt.attachShadow({ mode: "closed" });
    const anzahl = Math.max(alternativen.length, (thema.n || 0) - 1);
    schatten.innerHTML = `
      <style>
${kastenBasis()}
        .l{display:flex;align-items:center;gap:4px;padding:5px 5px 5px 6px;background:var(--paper);color:var(--ink);
           border:1px solid var(--line);border-radius:999px;box-shadow:0 8px 24px rgba(20,20,20,.13),0 1px 3px rgba(20,20,20,.08)}
        .a{display:flex;align-items:center;gap:10px;background:none;border:0;color:inherit;cursor:pointer;padding:4px 6px 4px 10px;
           border-radius:999px;font:600 12.5px/1 ${schrift()}}
        .lg{height:11px}
        .n{padding:4px 7px;border-radius:5px;background:var(--surface);color:var(--ink);transition:background .12s}
        .a:hover .n,.a:focus-visible .n{background:var(--lime)}
        .x{width:26px;height:26px;font-size:16px}
      </style>
      <div class="l" role="complementary" aria-label="Offenlage">
        <button class="a" type="button" aria-expanded="false">${logo()}<span class="n">${esc(thema.sn || anzahl)} offene Meldungen zum Thema ▸</span></button>
        <button class="x" type="button" aria-label="Leiste schließen">${kreuz()}</button>
      </div>`;
    schatten.querySelector(".a").addEventListener("click", () => {
      wirt.remove();
      hinweisZeigen(alternativen, thema, zusatz, "perspektiven");
    });
    schatten.querySelector(".x").addEventListener("click", () => wirt.remove());
    document.documentElement.appendChild(wirt);
  }

  // 23.12. 14:28: gezeichnet, das Schriftzeichen saß je nach Schrift zu tief
  function kreuz() {
    return '<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8"/></svg>';
  }

  function hinweisZeigen(alternativen, thema, zusatz, art = "paywall") {
    const bib = art === "perspektiven" ? null : OFFENLAGE.bibliothekSuche(einst, OFFENLAGE.artikelTitel(),
      OFFENLAGE.satzstueck(OFFENLAGE.artikelAbsaetze(document), OFFENLAGE.artikelVorspann()));
    if (art === "bibliothek" && !bib) return;
    thema = ohneSeite(thema);
    const wirt = document.createElement("div");
    wirt.dataset.offenlageKasten = "1";
    wirt.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483646";
    const schatten = wirt.attachShadow({ mode: "closed" });
    // Seit 12.12.: keine Direktlinks zu einzelnen Meldungen mehr – die passten nicht immer genau zum Thema. Der Kasten
    // führt zur Themenseite auf Offenlage und nennt die Medien nur. Direktlinks bleiben nur, wenn es keine Themenseite gibt.
    const liste = thema.s ? "" : alternativen.slice(0, 5).map((l) => eintragHtml(l, true)).join("");
    schatten.innerHTML = `
      <style>
${kastenBasis()}
        .k{width:330px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;background:var(--paper);color:var(--ink);
           font:14px/1.45 ${schrift()};-webkit-font-smoothing:antialiased;border:1px solid var(--line);border-radius:12px;
           box-shadow:0 14px 36px rgba(20,20,20,.15),0 2px 6px rgba(20,20,20,.07)}
        .o{display:flex;align-items:center;gap:9px;padding:11px 11px 10px 14px;border-bottom:1px solid var(--line);
           font:600 12px/1 ${schrift()};color:var(--muted)}
        .lg{height:12px}
        .o .art{margin-right:auto;padding:4px 7px;border-radius:5px;background:var(--surface);color:var(--ink)}
        .o .art.frei{background:var(--lime)}
        .h .pf i{font-style:normal;font-size:.78em;font-weight:600;vertical-align:.08em}
        .i{padding:13px 14px 14px}
        .h{display:block;margin:0 0 4px;font-weight:700;font-size:17px;line-height:1.22;letter-spacing:-.015em;color:var(--ink)}
        a.h{text-decoration:none}
        /* Lime-Unterstrich wie beim Aufmacher im Popup, Überfahren dunkelgrün */
        .h .tt{background-image:linear-gradient(transparent 73%,var(--lime) 73%,var(--lime) 93%,transparent 93%);
           -webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 2px;margin:0 -2px;transition:color .12s}
        a.h:hover .tt,a.h:focus-visible .tt{color:var(--green)}
        .h .pf{white-space:nowrap}
        .z{font:12.5px/1.4 ${schrift()};color:var(--muted);margin:0 0 6px}
        ul{margin-top:8px}
        a.alle{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;padding:10px 14px;border-radius:999px;
           background:var(--ink);color:#fff;text-decoration:none;font-weight:600;font-size:13px;line-height:1.25;text-align:center}
        a.alle i{font-style:normal;color:var(--lime);font-size:12px}
        a.alle:hover{background:#000}
        /* Bibliothek (22.12.: hervorheben, Ausweis als Zeichen; Link zur Hintergrundseite nur in den Einstellungen) */
        .bk{margin-top:10px;border-radius:12px;border:1px solid var(--line);background:var(--white);overflow:hidden}
        a.bib{display:flex;align-items:center;gap:12px;padding:11px 12px;color:var(--ink);text-decoration:none;font-weight:700;font-size:14px;line-height:1.3}
        .bi{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:10px;background:var(--lime);color:#141414}
        .bi svg{width:27px;height:27px;display:block}
        a.bib small{display:block;margin-top:2px;font:400 12px/1.35 ${schrift()};color:var(--muted)}
        a.bib:hover{color:var(--green)}
      </style>
      <div class="k" role="complementary" aria-label="Offenlage: offen lesbare Meldungen">
        <div class="o">${logo()}<span class="art${art === "perspektiven" ? " frei" : ""}">${art === "perspektiven" ? "Offen" : "Paywall"}</span><button class="x" type="button" aria-label="Hinweis schließen">${kreuz()}</button></div>
        <div class="i">
          <p class="t">${art === "bibliothek" ? "Vielleicht mit deinem Ausweis lesbar" : art === "paywall" ? "Offen lesbar zum selben Thema" : "Weitere Meldungen zum selben Thema"}</p>
          ${thema.s ? `<a class="h" href="${esc(thema.s)}" target="_blank" rel="noopener"><span class="tt">${titelMitPfeil(thema.t)}</span></a>` : thema.t ? `<p class="h"><span class="tt">${esc(thema.t)}</span></p>` : ""}
          ${zusatz ? `<p class="z">${esc(zusatz)}</p>` : ""}
          ${alternativen.length ? medienZeile(alternativen, thema) : ""}
          ${liste ? `<ul>${liste}</ul>` : ""}
          ${thema.s ? `<a class="alle" href="${esc(thema.s)}" target="_blank" rel="noopener">${thema.sn > 1 ? `Alle Meldungen aus ${esc(thema.sn)} Medien` : "Alle offenen Meldungen zum Thema"} <i>→</i></a>` : ""}
          ${bib ? `<div class="bk"><a class="bib" href="${esc(bib.url)}" target="_blank" rel="noopener noreferrer"><span class="bi">${OFFENLAGE.BIB_KARTE}</span><span>In deiner Bibliothek suchen →<small>${esc(bib.name)}: ${esc(bib.worte.replace(/^"(.*)"$/, "„$1“"))}</small></span></a></div>` : ""}
        </div>
      </div>`;
    schatten.querySelector(".x").addEventListener("click", () => wirt.remove());
    document.documentElement.appendChild(wirt);
  }

  function springerHinweis(name, alt, thema) {
    thema = ohneSeite(thema, true);
    const wirt = document.createElement("div");
    wirt.dataset.offenlageKasten = "1";
    wirt.style.cssText = "position:fixed;inset:0;z-index:2147483647";
    const schatten = wirt.attachShadow({ mode: "closed" });
    let liste = "", ueber = "";
    if (alt.length) {
      if (!(thema && thema.s)) liste = alt.map((l) => eintragHtml(l, false)).join("");
      ueber = `<div class="g"><p class="u">Offen lesbar zum selben Thema</p>` +
        `<div class="c">${thema && thema.t ? `<p class="h">${esc(thema.t)}</p>` : ""}${medienZeile(alt, thema || {})}</div>` +
        `${liste ? `<ul>${liste}</ul>` : ""}</div>`;
    }
    schatten.innerHTML = `
      <style>
${kastenBasis()}
        .f{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;
           background:rgba(250,250,247,.84);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);
           font:15px/1.45 ${schrift()};-webkit-font-smoothing:antialiased;color:var(--ink)}
        /* 12.12. abends: grüner Kasten außen, das Thema als weißer Kasten darin */
        .k{width:460px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;background:var(--paper);
           border:1px solid var(--line);border-radius:16px;box-shadow:0 24px 60px rgba(20,20,20,.18),0 2px 8px rgba(20,20,20,.07)}
        .o{display:flex;align-items:center;padding:15px 20px 13px;border-bottom:1px solid var(--line)}
        .lg{height:15px}
        .i{padding:20px 20px 16px}
        h2{font:800 24px/1.15 ${schrift()};letter-spacing:-.025em;margin:0 0 8px}
        .e{margin:0 0 16px;color:var(--muted);font-size:14.5px}
        /* 12.12. abends: Thema als weiße Karte mit zartgrünem Kopfstreifen (Kicker), Headline im weißen Teil */
        .g{background:var(--white);border:1px solid #dfe6c8;border-radius:14px;overflow:hidden;margin:0 0 16px}
        .g .u{background:#eef3dc;color:var(--green);margin:0;padding:9px 14px 8px;border-bottom:1px solid #dfe6c8}
        .c{padding:13px 14px 14px}
        .c .medien{margin:10px 0 0}
        .g ul{margin:0 14px 12px;border-bottom:0}
        .h{font-weight:700;font-size:15px;line-height:1.3;letter-spacing:-.01em;margin:0}
        ul{margin:0 0 16px;border-bottom:1px solid var(--line)}
        li:first-child{border-top:1px solid var(--ink)}
        .k:focus{outline:none}
        a.l{display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:10px 16px;border-radius:999px;
           background:var(--ink);color:#fff;text-decoration:none;font:600 14px/1.25 ${schrift()};text-align:center}
        a.l:hover{background:#000}
        a.l i{font-style:normal;color:var(--lime);font-size:13px}
        .w{display:flex;justify-content:center;margin-top:6px}
        .w button.weiter{background:none;border:0;padding:8px 10px;cursor:pointer;color:var(--muted);
           font:600 13.5px/1 ${schrift()};text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:4px}
        .w button.weiter:hover{color:var(--ink);text-decoration-color:var(--ink)}
        .s{margin:10px 0 0;font:11px/1.45 var(--mono);color:var(--muted)}
      </style>
      <div class="f" role="dialog" aria-modal="true" aria-labelledby="ol-t">
        <div class="k" tabindex="-1">
          <div class="o">${logo()}</div>
          <div class="i">
            <h2 id="ol-t">Du bist auf ${esc(name)}</h2>
            <p class="e">Du hast eingestellt, dass Offenlage dich auf Seiten von Axel Springer kurz anhält.</p>
            ${ueber}
            <div class="hk">
              ${thema && thema.s && alt.length
                ? `<a class="l" href="${esc(thema.s)}" target="_blank" rel="noopener">${thema.sn > 1 ? `Alle Meldungen aus ${esc(thema.sn)} Medien` : "Alle offenen Meldungen zum Thema"} <i>→</i></a>`
                : `<a class="l" href="https://www.offenlage.de/" target="_blank" rel="noopener">Zu offenlage.de <i>→</i></a>`}
            </div>
            <div class="w"><button type="button" class="weiter">Weiter zu ${esc(name)} ›</button></div>
            <p class="s">Abschalten: Offenlage-Symbol in der Browserleiste → „Hinweis auf Springer-Seiten“</p>
          </div>
        </div>
      </div>`;
    const weiter = () => {
      try { sessionStorage.setItem("offenlage-springer-weiter", "1"); } catch (e) { /* egal */ }
      wirt.remove();
      document.removeEventListener("keydown", taste, true);
    };
    const taste = (ev) => { if (ev.key === "Escape") weiter(); };
    schatten.querySelector(".weiter").addEventListener("click", weiter);
    document.addEventListener("keydown", taste, true);
    document.documentElement.appendChild(wirt);
    schatten.querySelector(".k").focus({ preventScroll: true }); // Fokus in den Hinweis, ohne Rahmen um einen Knopf
  }

  // Wann der Bericht erschienen ist: relativ („vor 3 Std.“), ältere mit Datum – eine nackte Uhrzeit ohne Tag war missverständlich
  function zeitText(l) {
    if (l.zi) {
      const d = new Date(l.zi);
      const min = (Date.now() - d.getTime()) / 60000;
      if (!isNaN(min)) {
        if (min < 1) return "gerade eben";
        if (min < 60) return `vor ${Math.round(min)} Min.`;
        if (min < 24 * 60) return `vor ${Math.round(min / 60)} Std.`;
        return d.toLocaleDateString("de-DE", { day: "numeric", month: "numeric" }) + ", " +
               d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      }
    }
    return l.z || "";
  }

  // Pfeil nie allein in die nächste Zeile: letztes Wort und Pfeil bleiben zusammen
  // „Offen bei“ mit bis zu vier Medien als Etiketten und „+ N weitere“ (Zahl der offenen Medien im Thema)
  function medienZeile(alternativen, thema) {
    const namen = [...new Set(alternativen.map((l) => l.q))];
    if (!namen.length) return "";
    const gezeigt = namen.slice(0, 4);
    // 21.12. (Rückmeldung: „Offen bei ntv“, Knopf „Alle Meldungen aus 2 Medien“): dieselbe Zahl wie der Knopf (sn = Medien der Themenseite)
    // 23.12. 14:29 („+ 21 weitere“ über „aus 21 Medien“): dieselbe Zahl wie im Knopf darunter, also die Medien auf der Themenseite
    const weitere = Math.max(0, (thema.s && thema.sn > 1 ? thema.sn : Math.max(thema.n || 0, namen.length)) - gezeigt.length);
    return `<div class="medien">Offen bei ${gezeigt.map((q) => `<b>${esc(q)}</b>`).join("")}` +
      (weitere ? `<span>+ ${weitere} weitere</span>` : "") + "</div>";
  }

  // Eine Meldung in den Kästen (nur noch, wenn es keine Themenseite gibt): Medium und Zeit, darunter seine Überschrift („h“ in den Daten, falls vorhanden)
  function eintragHtml(l, neuerTab) {
    const ziel = neuerTab ? ' target="_blank" rel="noopener"' : "";
    return `<li><a href="${esc(l.u)}"${ziel}><span class="qz"><b>${esc(l.q)}</b>${zeitText(l) ? `<span>${esc(zeitText(l))}</span>` : ""}</span>` +
      (l.h ? `<span class="bh">${esc(l.h)}</span>` : "") + "</a></li>";
  }

  function titelMitPfeil(t) {
    const w = String(t).trim().split(/\s+/);
    const letztes = w.pop();
    return (w.length ? esc(w.join(" ")) + " " : "") + `<span class="pf">${esc(letztes)}\u00a0<i>→</i></span>`;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));
  }
})();
