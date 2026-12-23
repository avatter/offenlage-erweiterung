// Offenlage – Popup: Top-Themen und (hinter dem Zahnrad) Einstellungen.
"use strict";

const SCHALTER = ["ohneSpringer", "springerHinweis"];
const uhr = (d) => new Date(d).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

// gross: erstes Thema als Aufmacher (größer, „Lesen bei“ mit Medien); kein Bild mehr (11.12.: Ausschnitt und
// abgeschnittene Bildnachweise passten im schmalen Popup nicht)
function eintrag(titel, url, zahl, medien, gross, eil) {
  const li = document.createElement("li");
  if (gross) li.className = "aufmacher";
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  const t = document.createElement("span");
  t.className = "t";
  if (eil) {
    const e = document.createElement("span");
    e.className = "eil";
    e.textContent = "Eil";
    t.appendChild(e);
  }
  const text = document.createElement("span");
  text.className = "tt";
  text.textContent = titel;
  t.appendChild(text);
  a.appendChild(t);
  const meldungen = `${zahl} ${zahl === 1 ? "Medium" : "Medien"}`;
  if (gross && medien.length) {
    const z = document.createElement("span");
    z.className = "lesen";
    z.append("Lesen bei");
    for (const q of medien.slice(0, 3)) {
      const p = document.createElement("span");
      p.className = "pill";
      p.textContent = q;
      z.appendChild(p);
    }
    const n = document.createElement("span");
    n.className = "zahl";
    n.textContent = meldungen + " →";
    z.appendChild(n);
    a.appendChild(z);
  } else {
    const n = document.createElement("span");
    n.className = "n";
    n.textContent = meldungen + (medien.length ? " · " + medien.slice(0, 3).join(" · ") : "");
    a.appendChild(n);
  }
  li.appendChild(a);
  return li;
}

async function zeigen() {
  const einst = await OFFENLAGE.einstellungen();
  for (const id of SCHALTER) document.getElementById(id).checked = !!einst[id];
  for (const r of document.querySelectorAll("input[name='modus']")) r.checked = r.value === einst.modus;

  const ol = document.getElementById("themen");
  ol.textContent = "";
  const ohne = (medien) => medien.filter((q) => !(einst.ohneSpringer && OFFENLAGE.SPRINGER.has(q)));
  await neueFassung();          // vor den Themen: Der Streifen braucht Platz, einpassen() rechnet ihn mit
  const { top, topStand } = await chrome.storage.local.get(["top", "topStand"]);

  // 1. Top-Themen wie auf der Startseite (das erste groß, Links zur Themenseite)
  if (top && top.length) {
    document.getElementById("stand").textContent = uhr(topStand);
    let erster = true;
    for (const t of top) {
      const medien = ohne(t.medien);
      if (t.medien.length && !medien.length) continue; // nur Springer-Medien
      const zahl = einst.ohneSpringer && t.medien.length ? medien.length : t.n;
      ol.appendChild(eintrag(t.titel, t.url, zahl, medien, erster, t.eil));
      erster = false;
      if (ol.children.length >= 6) break;
    }
    if (ol.children.length) { einpassen(ol); return; }
  }

  // 2. Ersatz: Themen aus den Erweiterungsdaten (ohne Bild, Link zum ersten offenen Bericht)
  const daten = await OFFENLAGE.daten();
  if (!daten || !daten.themen || !daten.themen.length) {
    const li = document.createElement("li");
    li.className = "leer";
    li.textContent = "Noch keine Daten. Oben auf die Uhrzeit klicken, um neu zu laden.";
    ol.appendChild(li);
    return;
  }
  document.getElementById("stand").textContent = (daten.beispiel ? "Bsp. " : "") + uhr(daten.stand);
  daten.themen.slice(0, 6).forEach((t, nr) => {
    const links = OFFENLAGE.alternativen(daten, nr, einst, "");
    if (!links.length) return;
    const zahl = einst.ohneSpringer ? (t.m ? ohne(t.m).length : links.length) : t.n;
    ol.appendChild(eintrag(t.t, links[0].u, zahl, links.slice(0, 3).map((l) => l.q), ol.children.length === 0, false));
  });
  einpassen(ol);
}

// Neue Version (ab 0.9.79): Aus einer ZIP-Datei geladene Fassungen aktualisieren sich nicht, darum ein Streifen im Fenster. Die aktuelle Nummer steht in den Daten.
// Aus dem Chrome Web Store und in Firefox (update_url) erledigt das der Browser, dort bleibt der Streifen weg
const nummer = (v) => String(v || "").split(".").slice(0, 3).map(Number);
const neuer = (a, b) => { const x = nummer(a), y = nummer(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function neueFassung() {
  const m = chrome.runtime.getManifest(), feld = document.getElementById("neueFassung");
  const gecko = (m.browser_specific_settings || {}).gecko || {}, daten = await OFFENLAGE.daten();
  feld.hidden = !!(m.update_url || gecko.update_url) || !daten || !/^\d+(\.\d+){1,3}$/.test(daten.fassung || "") || !neuer(daten.fassung, m.version);
  if (!feld.hidden) document.getElementById("nfText").textContent = `Deine ist ${nummer(m.version).join(".")}, aktuell ist ${nummer(daten.fassung).join(".")}.`;
}

// Nie scrollen (12.12.): Chrome und Firefox zeigen Popups höchstens 600 px hoch. Lange Überschriften machen
// den Aufmacher bis zu vier Zeilen hoch – darum so viele Themen, wie hineinpassen, statt fest sechs.
function einpassen(ol) {
  while (document.body.scrollHeight > 600 && ol.children.length > 2) ol.lastElementChild.remove();
}

function ansicht(einstellungen) {
  document.getElementById("themenansicht").hidden = einstellungen;
  document.getElementById("einstellungen").hidden = !einstellungen;
  document.getElementById("neu").hidden = einstellungen;
  document.getElementById("zuEinstellungen").hidden = einstellungen;
  document.getElementById("zuThemen").hidden = !einstellungen;
  (einstellungen ? document.getElementById("zuThemen") : document.getElementById("zuEinstellungen")).focus();
}

// Eilmeldungen: braucht die Erlaubnis „Benachrichtigungen“, die der Browser beim Einschalten erfragt
const eilSchalter = document.getElementById("eilmeldungen");
(async () => {
  const { eilmeldungen } = await chrome.storage.sync.get({ eilmeldungen: false });
  eilSchalter.checked = eilmeldungen && (await chrome.permissions.contains({ permissions: ["notifications"] }));
})();
// Achtung: Während der Browser nach der Erlaubnis fragt, schließt sich das Popup oft – alles danach läuft dann nicht mehr.
// Darum die Anfrage sofort (noch im Klick) starten, den Wunsch gleich speichern und den Rest dem Hintergrund
// überlassen: der reagiert auf permissions.onAdded und richtet die Abfrage ein.
eilSchalter.addEventListener("change", async () => {
  if (eilSchalter.checked) {
    const anfrage = chrome.permissions.request({ permissions: ["notifications"] });
    chrome.storage.sync.set({ eilmeldungen: true });
    let an = false;
    try { an = await anfrage; } catch (e) { an = false; }
    eilSchalter.checked = an;
    if (!an) await chrome.storage.sync.set({ eilmeldungen: false });
    await chrome.runtime.sendMessage(an ? "eil-an" : "eil-aus");
  } else {
    await chrome.storage.sync.set({ eilmeldungen: false });
    await chrome.runtime.sendMessage("eil-aus");
  }
});

for (const id of SCHALTER) {
  document.getElementById(id).addEventListener("change", async (e) => {
    await chrome.storage.sync.set({ [id]: e.target.checked });
    await chrome.storage.sync.remove("ohneVerlage");
    zeigen();
  });
}
// Meine Bibliothek (22.12.): auf Bezahlartikeln ein Link in die Genios-Suche dieser Bibliothek
(async () => {
  const wahl = document.getElementById("bibliothek"), feld = document.getElementById("bibfeld"), adresse = document.getElementById("bibadresse");
  const hilfe = document.getElementById("bibhilfe");
  document.getElementById("bibkarte").innerHTML = OFFENLAGE.BIB_KARTE;
  for (const [host, name] of Object.entries(OFFENLAGE.BIBLIOTHEKEN)) wahl.add(new Option(name, host));
  wahl.add(new Option("andere …", "andere"));
  const { bibliothek } = await OFFENLAGE.einstellungen();
  const eigene = bibliothek && !OFFENLAGE.BIBLIOTHEKEN[bibliothek];
  wahl.value = eigene ? "andere" : bibliothek || "";
  adresse.value = eigene ? bibliothek : "";
  feld.hidden = !eigene;
  wahl.addEventListener("change", () => {
    feld.hidden = wahl.value !== "andere";
    if (feld.hidden) chrome.storage.sync.set({ bibliothek: wahl.value });
    else { chrome.storage.sync.set({ bibliothek: OFFENLAGE.bibliothekHost(adresse.value) }); adresse.focus(); }
  });
  adresse.addEventListener("input", () => {
    const host = OFFENLAGE.bibliothekHost(adresse.value);
    chrome.storage.sync.set({ bibliothek: host });
    hilfe.hidden = !adresse.value.trim();
    hilfe.textContent = host ? "Gespeichert" : "Die Adresse endet auf .genios.de";
  });
})();
for (const r of document.querySelectorAll("input[name='modus']")) {
  r.addEventListener("change", (e) => chrome.storage.sync.set({ modus: e.target.value }));
}

// Karte „Aktuelle Seite“ (12.12.): die Website im aktiven Tab (activeTab: nur nach Klick aufs Symbol), ihre Marken und der
// Schalter zum Pausieren. Nur auf Websites, auf denen die Erweiterung läuft.
async function seiteZeigen() {
  let tab;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (e) { return; }
  if (!tab || !/^https?:/.test(tab.url || "")) return;
  const host = new URL(tab.url).hostname.toLowerCase().replace(/^www\./, "");
  const domains = chrome.runtime.getManifest().content_scripts[0].matches
    .map((m) => m.split("://")[1].split("/")[0].replace(/^\*\./, ""));
  const domain = domains.find((d) => host === d || host.endsWith("." + d));
  if (!domain) return;
  const karte = document.getElementById("seite");
  document.getElementById("seiteName").textContent = domain;
  karte.hidden = false;
  const pause = document.getElementById("pause");
  const zustand = (ruht) => {
    pause.checked = ruht;
    karte.classList.toggle("ruht", ruht);
    document.getElementById("pauseText").textContent = `Auf ${domain} pausieren`;
  };
  zustand(OFFENLAGE.pausiertAuf(await OFFENLAGE.einstellungen(), host));
  pause.addEventListener("change", async () => {
    const { pausiert = [] } = await chrome.storage.sync.get("pausiert");
    const neu = pause.checked ? [...new Set([...pausiert, domain])] : pausiert.filter((d) => d !== domain);
    await chrome.storage.sync.set({ pausiert: neu });
    zustand(pause.checked);
  });
  try {
    const z = await chrome.tabs.sendMessage(tab.id, "zaehlen");
    if (z && (z.offen || z.paywall)) {
      document.getElementById("zOffen").textContent = `${z.offen} offen`;
      document.getElementById("zOffen").hidden = !z.offen;
      document.getElementById("zPaywall").textContent = `${z.paywall} Paywall`;
      document.getElementById("zPaywall").hidden = !z.paywall;
      document.getElementById("seiteZahlen").hidden = false;
    }
  } catch (e) { /* Seite noch ohne Skript (vor der Installation geöffnet oder pausiert): keine Zahlen */ }
}
seiteZeigen();
document.getElementById("zuEinstellungen").addEventListener("click", () => ansicht(true));
document.getElementById("zuThemen").addEventListener("click", () => ansicht(false));
document.getElementById("neu").addEventListener("click", async (e) => {
  const knopf = e.currentTarget;
  knopf.classList.add("laedt");
  try { await chrome.runtime.sendMessage("neu-laden"); } finally { knopf.classList.remove("laedt"); }
  zeigen();
});
zeigen();
