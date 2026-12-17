# Universal KI Voice API — QR-Download-Hub

GitHub Pages Seite zum Teilen von Dateien via **QR-Code** und **Direkt-Download**.

Live-Seite: https://perazapedr.github.io/universal-ki-voice-api/

## Enthaltene Dateien

- `files/ki-voice-api/SKILL.md` — KI-Sprachmodus Universal-Skill (OpenAI Realtime & Gemini Live)

## Wie funktioniert der QR-Download?

- Jeder Eintrag auf der Seite besitzt einen **Download-QR-Code** (`?dl=<id>`): Beim Scannen mit dem Smartphone öffnet sich die kompakte Download-Ansicht und startet bzw. bietet den direkten Download der Datei (z. B. `SKILL.md`) an.
- Alternativ lässt sich auf jeder Karte auf **Rohdatei-QR** umschalten, um direkt auf die Datei-URL (z. B. `files/ki-voice-api/SKILL.md`) zu verlinken.
- Per Klick auf den QR-Code öffnet sich eine große **Beamer-/Vollbildansicht**, und der QR-Code kann auch als `.svg` heruntergeladen werden.

## Weitere Dateien später hinzufügen

1. Lege neue Dateien oder Unterordner einfach im Ordner [`files/`](files/) ab (z. B. `files/mein-neuer-skill/SKILL.md` oder `files/handout.pdf`).
2. *(Optional)* Ergänze Titel, Kategorie, Tags oder Reihenfolge in [`files/metadata.json`](files/metadata.json). Bei Markdown-Dateien mit YAML-Frontmatter (`name:`, `description:`) werden Titel und Beschreibung auch ohne Eintrag in `metadata.json` automatisch übernommen.
3. Committe und pushe auf `main` (oder lade die Datei direkt über GitHub.com in `files/` hoch).
4. Der GitHub-Actions-Workflow (`.github/workflows/pages.yml`) aktualisiert `catalog.json` und veröffentlicht die GitHub Page automatisch neu.

### Lokal testen

```bash
python3 scripts/build_catalog.py
python3 -m http.server 8080
```

Dann im Browser `http://localhost:8080/` öffnen.
