#!/usr/bin/env python3
"""Offenlage-Erweiterung für die Stores packen.

    python3 packen.py

Schreibt nach dist/:
  offenlage-chrome-<Version>.zip   für den Chrome Web Store (auch Edge, Brave, Opera)
  offenlage-firefox-<Version>.zip  für addons.mozilla.org
  offenlage-safari-<Version>.zip   für Safari auf Mac, iPhone und iPad

Alle Fassungen haben denselben Code. Unterschiede stehen nur im Manifest:
Chrome startet den Hintergrund als Service Worker, Firefox als Hintergrundskript und
verlangt eine Add-on-ID sowie die Angabe, dass keine Daten gesammelt werden.
Nicht in die Pakete kommen README, Lizenz und dieses Skript.
"""
import json
import zipfile
from pathlib import Path

ORDNER = Path(__file__).resolve().parent
DIST = ORDNER / "dist"
# Safari: derselbe Code, drei Unterschiede nur im Paket –
# Hintergrundskript statt Service Worker (der schläft auf dem iPhone ein), kein Schalter für Eilmeldungen (Safari kennt keine
# Benachrichtigungen aus Erweiterungen) und auf iPhone und iPad ein Fenster in voller Breite.
SAFARI_CSS = """
/* Safari auf iPhone und iPad: Das Fenster kommt als Blatt von unten, so breit wie der Bildschirm */
@supports (-webkit-touch-callout:none){body{width:auto;min-width:320px;font-size:16px}}
"""
EIL_SCHALTER = '<label class="schalter"><input type="checkbox" id="eilmeldungen">'


def safari_manifest(manifest):
    m = {k: v for k, v in manifest.items() if k not in ("browser_specific_settings", "optional_permissions")}
    m["background"] = {"scripts": ["background.js"], "persistent": False}
    return m


def safari_datei(name, text):
    if name == "popup.html":
        assert text.count(EIL_SCHALTER) == 1
        return text.replace(EIL_SCHALTER, EIL_SCHALTER.replace('class="schalter"', 'class="schalter" style="display:none"'))
    return text + SAFARI_CSS if name == "popup.css" else text


DATEIEN = ["background.js", "content.js", "gemeinsam.js", "popup.html", "popup.css", "popup.js"]


def ausgabe(ziel):
    print(f"{ziel.relative_to(ORDNER)}  ({ziel.stat().st_size // 1024} KB)")


def main():
    manifest = json.loads((ORDNER / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    icons = sorted(p.relative_to(ORDNER).as_posix() for p in (ORDNER / "icons").glob("*.png"))
    icons += sorted(p.relative_to(ORDNER).as_posix() for p in (ORDNER / "fonts").glob("*.woff2"))

    # die Vorschau-Seite ist nur für die Entwicklung da: in den Store-Fassungen nur offenlage.de
    manifest["host_permissions"] = [h for h in manifest["host_permissions"] if "vorschau." not in h]
    chrome = {k: v for k, v in manifest.items() if k != "browser_specific_settings"}
    chrome["background"] = {"service_worker": "background.js"}

    firefox = dict(manifest)
    firefox["background"] = {"scripts": ["background.js"]}
    firefox["browser_specific_settings"] = {"gecko": {
        "id": "erweiterung@offenlage.de",
        "strict_min_version": "140.0",
        "data_collection_permissions": {"required": ["none"]},
    }, "gecko_android": {
        # Firefox für Android kennt die Angabe zur Datenerhebung erst ab 142 (sonst Warnung im AMO-Prüfer)
        "strict_min_version": "142.0",
    }}

    DIST.mkdir(exist_ok=True)
    for name, m in (("chrome", chrome), ("firefox", firefox), ("safari", safari_manifest(manifest))):
        ziel = DIST / f"offenlage-{name}-{version}.zip"
        with zipfile.ZipFile(ziel, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(m, ensure_ascii=False, indent=2))
            for datei in DATEIEN + icons:
                if datei == "background.js":
                    # Vorschau-Adresse nur in der Entwicklerfassung
                    code = (ORDNER / datei).read_text(encoding="utf-8")
                    code = code.replace(', "https://vorschau.offenlage.pages.dev"]', "]")
                    assert "vorschau." not in code.split("const SEITEN")[1].split(";")[0]
                    z.writestr(datei, code)
                    continue
                if name == "safari" and datei.startswith("popup."):
                    z.writestr(datei, safari_datei(datei, (ORDNER / datei).read_text(encoding="utf-8")))
                    continue
                z.write(ORDNER / datei, datei)
        ausgabe(ziel)


if __name__ == "__main__":
    main()
