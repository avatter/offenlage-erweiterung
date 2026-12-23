// Offenlage – lädt die Daten alle 30 Minuten, die Top-Themen und (wenn eingeschaltet) alle 5 Minuten die Eilmeldungen.
"use strict";

const DATEN_URL = "https://www.offenlage.de/data/erweiterung.json";
const SEITEN = ["https://www.offenlage.de"];      // seit 15.12. nur noch offenlage.de, keine Vorschau mehr

// 13.12.: Themenseiten im neuen Design (/neu/thema/?thema=<slug>) statt /thema/<slug>/ – wie OFFENLAGE.neueSeite
function neueSeite(u) {
  if (!u) return u;
  const m = String(u).match(/^(https?:\/\/[^/]+)?\/thema\/([a-z0-9-]+)\/?(?:[?#].*)?$/i);
  return m ? `${m[1] || ""}/neu/thema/?thema=${m[2]}` : u;
}

async function json(pfad) {
  for (const basis of SEITEN) {
    try {
      const antwort = await fetch(basis + pfad, { cache: "no-cache" });
      if (!antwort.ok || !(antwort.headers.get("content-type") || "").includes("json")) continue;
      return { basis, d: await antwort.json() };
    } catch (e) {
      // nächste Adresse versuchen
    }
  }
  return null;
}

async function laden() {
  let daten = null;
  try {
    const antwort = await fetch(DATEN_URL, { cache: "no-cache" });
    if (antwort.ok) daten = await antwort.json();
  } catch (e) {
    // offenlage.de liefert die Datei noch nicht aus – dann die mitgelieferten Beispieldaten
  }
  if (!daten) {
    try {
      const antwort = await fetch(chrome.runtime.getURL("beispieldaten.json"));
      if (antwort.ok) daten = { ...(await antwort.json()), beispiel: true };
    } catch (e) { /* keine Beispieldaten in den Store-Fassungen */ }
  }
  if (daten && (daten.artikel || daten.v === 2)) await chrome.storage.local.set({ daten, geladen: Date.now() });
  await topLaden();
}

// Top-Themen wie auf der Startseite: themen.json (Rang, Überschrift, Bild, Medien). Gibt es die Datei noch nicht,
// reicht der Suchindex der Seite (gleiche Reihenfolge, Links zur Themenseite, aber ohne Bild und Medien).
async function topLaden() {
  const voll = await json("/data/themen.json");
  if (voll && Array.isArray(voll.d.themen)) {
    const top = voll.d.themen.slice(0, 8).map((t) => ({
      url: neueSeite(t.url), titel: t.titel, eil: !!t.eil, n: t.offene_meldungen, medien: t.medien || [], bild: t.bild || null
    }));
    await chrome.storage.local.set({ top, topStand: voll.d.stand });
    return;
  }
  const suche = await json("/suche.json");
  if (suche && Array.isArray(suche.d)) {
    const top = suche.d.slice(0, 8).map((t) => ({ url: `${suche.basis}/neu/thema/?thema=${t.s}`, titel: t.t, eil: false, n: t.n, medien: [], bild: null }));
    await chrome.storage.local.set({ top, topStand: new Date().toISOString() });
  }
}

// ---- Eilmeldungen (Schalter im Popup, braucht die Erlaubnis „Benachrichtigungen“)
async function eilAn() {
  const { eilmeldungen } = await chrome.storage.sync.get({ eilmeldungen: false });
  return eilmeldungen && (await chrome.permissions.contains({ permissions: ["notifications"] }));
}

async function eilListe() {
  const klein = await json("/data/eil.json");
  if (klein && Array.isArray(klein.d.eil)) return klein.d.eil.map((e) => ({ ...e, url: neueSeite(e.url) }));
  const voll = await json("/data/themen.json");
  if (voll && Array.isArray(voll.d.themen)) return voll.d.themen.filter((t) => t.eil).map((t) => ({ id: t.id, titel: t.titel, url: neueSeite(t.url), n: t.offene_meldungen }));
  return null;
}

// nur melden, was seit dem letzten Blick neu ist; beim Einschalten erst einmal alles Bestehende als gesehen merken
async function eilPruefen(nurMerken) {
  if (!nurMerken && !(await eilAn())) return;
  klickRegistrieren();
  const liste = await eilListe();
  if (!liste) return;
  const { eilGesehen = [] } = await chrome.storage.local.get("eilGesehen");
  const gesehen = new Set(eilGesehen);
  for (const e of liste) {
    if (gesehen.has(e.id)) continue;
    // Beim Einschalten nur Älteres still übernehmen – eine Eilmeldung der letzten Stunde wird noch gemeldet
    // (10.12.: Eisenkot-Eilmeldung kam nicht, weil der Schalter erst danach umgelegt wurde)
    const alterMin = e.seit ? (Date.now() - new Date(e.seit).getTime()) / 60000 : Infinity;
    gesehen.add(e.id);
    if (nurMerken && !(alterMin < 60)) continue;
    chrome.notifications.create("eil:" + e.url, {
      type: "basic", iconUrl: chrome.runtime.getURL("icons/eil256.png"),   // Schloss wie im Logo (icons/eil.svg)
      title: "Eilmeldung", message: e.titel + (e.n ? ` · ${e.n} offen lesbar` : ""), contextMessage: "Offenlage · offen lesbar", priority: 1
    });
  }
  await chrome.storage.local.set({ eilGesehen: [...gesehen].slice(-200) });
}

async function eilWecker() {
  if (await eilAn()) chrome.alarms.create("offenlage-eil", { periodInMinutes: 5 });
  else chrome.alarms.clear("offenlage-eil");
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("offenlage-laden", { periodInMinutes: 30 });
  laden();
  eilWecker();
});
chrome.runtime.onStartup.addListener(() => { laden(); eilWecker(); });
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "offenlage-laden") laden();
  if (a.name === "offenlage-eil") eilPruefen(false);
});
function klickRegistrieren() {
  if (!chrome.notifications || klickRegistrieren.fertig) return;
  klickRegistrieren.fertig = true;
  chrome.notifications.onClicked.addListener((id) => {
    if (id.startsWith("eil:")) chrome.tabs.create({ url: id.slice(4) });
    chrome.notifications.clear(id);
  });
}
klickRegistrieren();
// Erlaubnis erteilt, während das Popup schon zu war: hier einrichten (Bestehendes nicht nachträglich melden)
chrome.permissions.onAdded.addListener(async (p) => {
  if ((p.permissions || []).includes("notifications") && (await eilAn())) { await eilPruefen(true); await eilWecker(); }
});
chrome.permissions.onRemoved.addListener(() => eilWecker());
chrome.runtime.onMessage.addListener((nachricht, _absender, antworten) => {
  if (nachricht === "neu-laden") { laden().then(() => antworten(true)); return true; }
  if (nachricht === "eil-an") { eilPruefen(true).then(eilWecker).then(() => antworten(true)); return true; }
  if (nachricht === "eil-aus") { eilWecker().then(() => antworten(true)); return true; }
  return false;
});
