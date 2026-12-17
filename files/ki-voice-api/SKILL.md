---
name: ki-voice-api
description: >-
  Richtet eine stabile, browserübergreifende Echtzeit-Sprach-API-Anbindung
  (OpenAI Realtime oder Gemini Live für Chrome, Safari, Edge und Firefox) ein.
  Ermittelt verfügbare Modelle dynamisch, empfiehlt zuerst die Mittelklasse und
  vermeidet typische Audio-, Mikrofon- und WebSocket-Bugs.
---

# KI-Sprachmodus Universal-Skill

Nutze diesen Skill, wenn eine neue Web-App einen direkten Sprachaustausch (Mikrofon rein, KI-Stimme raus) in **Chrome, Safari, Edge und Firefox** erhalten soll. Destilliert aus *CareSimAI*, *Backstuben-Assistent*, *Bäckersimulation* und Praxistests.

## 1. Modell-Discovery & „Mittelklasse zuerst“

Erfinde oder hardcode niemals blind veraltete oder `preview`-Modell-IDs. Prüfe vor dem Code-Schreiben die tatsächlich verfügbaren Modelle:

- **Mit API-Key:** Live abfragen via `GET https://api.openai.com/v1/models` (Bearer-Auth) bzw. `GET https://generativelanguage.googleapis.com/v1beta/models?key=...`. Filtere `preview`, `whisper`, `translate` heraus und bilde eine Fallback-Liste.
- **Ohne API-Key:** Aktuelle Modellnamen und Preise beim Anbieter per Websuche/Doku prüfen.

Ordne für die jeweilige App-Idee jede benötigte Rolle in **Günstig**, **Mittelklasse (immer zuerst empfehlen!)** und **Premium** ein:

| Rolle in der App | Günstig (Lite/Mini) | Mittelklasse (Standard-Empfehlung) | Premium (Flagship) |
| :--- | :--- | :--- | :--- |
| **Live-Sprache (Echtzeit-Audio)** | `gpt-realtime-mini` / Lite-Live | Ausgewogenes Echtzeit-Modell (`gpt-realtime-mini` für einfache Dialoge, `gpt-realtime` bei komplexen Tools/Rollen) | Vollmodell mit maximaler Ausdruckskraft |
| **Transkription (STT)** | `gpt-4o-mini-transcribe` | `gpt-4o-transcribe` (robust bei Deutsch & Fachbegriffen) | Nativ im Live-Modell / dediziertes Top-STT |
| **Text / Logik / Auswertung** | Mini-/Lite-Tier (`gpt-4.1-nano`, `flash-lite`) | `gpt-4.1-mini` / `flash`-Tier | Flagship (`gpt-4.1`, `pro`) |

**Vorgehen:** Schlage dem User zuerst eine kompakte Tabelle mit der **Mittelklasse-Auswahl** (1 Satz Begründung + Fallback-Kette) vor. Wenn der User ausdrücklich automatischen Aufbau verlangt, starte direkt mit dieser Mittelklasse und mache alle Modelle über Env/Config überschreibbar.

## 2. Architekturwahl: Server-Proxy vs. Browser-Direkt (BYOK)

- **Server-Proxy (Produktion, Workshops, öffentliche Apps):** API-Key liegt nur auf dem Server (`Authorization: Bearer ...`). Backend-WebSocket (`/ws/live`) prüft `Origin`, Rate-Limits, Session-Dauer, Heartbeat (`ping/pong`) und wechselt bei `404` automatisch auf das nächste Fallback-Modell.
- **Browser-Direkt / BYOK (Prototypen, GitHub Pages, Static Hosting):** Key aus `sessionStorage`/`localStorage` (nie im Repo). **Pflicht:** Key vorab per `sanitizeApiKey()` bereinigen und mit `/^[A-Za-z0-9._-]{10,}$/` prüfen, sonst werfen Safari (`DOMException 12`) und Chrome/Firefox einen Subprotocol-Fehler. OpenAI-Handshake über `['realtime', 'openai-insecure-api-key.' + apiKey]`, Gemini Live über `wss://.../BidiGenerateContent?key=...`.

## 3. Fehlerfreie Sprachmodus-Checkliste (alle Browser)

1. **AudioContext-Unlock & Mikrofon-Guard (Chrome, Safari, Edge, Firefox):** Im synchronen Click/Tap-Handler *vor jedem `await`* **zuerst den Konstruktor prüfen** (`const Ctor = ...; if (!Ctor)` — niemals `if (!audioCtx)` auf die noch leere Instanz!), dann `new Ctor()` anlegen, `resume()` anstoßen und einen stillen 1-Sample-Buffer abspielen. Vor `getUserMedia` zwingend `if (!navigator.mediaDevices?.getUserMedia)` abfangen (alle Browser verlangen `https://` oder `http://localhost`, bei `file://` blockiert Chrome das Mikrofon).
2. **Sample-Rates & PCM16-Streaming:** OpenAI Realtime nutzt **24 kHz** PCM16 mono (Input & Output), Gemini Live **16 kHz** Input / **24 kHz** Output. Mikrofon von 48/44,1 kHz per **Box-Mittelung** downsamplen (kein Aliasing). Beim Empfangen von Base64-PCM-Chunks unbedingt **Odd-Byte-Carry** (übriges Einzelbyte in den nächsten Chunk mitnehmen) und `nextPlayTime`-Scheduling nutzen, sonst entstehen Knackser und Rauschen.
3. **Mikrofon, Echo-Gate & Barge-In:** `AudioWorklet` (mit `ScriptProcessorNode`-Fallback) nutzen. Während KI spricht **plus 220 ms Cooldown** danach Mikrofon-Chunks blocken (Echo-Gate), Barge-In erst bei anhaltend lautem Signal (z. B. 3 Frames RMS ≥ 0.085). Bei `input_audio_buffer.speech_started` (OpenAI) bzw. `serverContent.interrupted` (Gemini) sofort alle Audio-Sources stoppen.
4. **Turn- & Tool-State-Machine:** Nie mehrere `response.create`-Aufrufe parallel senden (`turns.busy`-Sperre). Bei Function Calls erst alle `function_call_output`-Items senden und danach genau einmal `response.create` auslösen.
5. **Fehlerklassifizierung & Cleanup:** `401` (Key ungültig), `403` (fehlende Freigabe), `404` (Modell fehlt → nächstes Fallback testen), `429` (Rate-Limit vs. Billing/Guthaben). 8 s Handshake-Timeout setzen und beim Beenden WebSocket, Mikrofon-Tracks, Timer und Audio-Nodes vollständig schließen.

## 4. Kompaktes Code-Beispiel (TypeScript-Blueprint)

```ts
// 1) API-Key bereinigen & prüfen (verhindert Code-12/Subprotocol-Fehler in Safari, Chrome & Firefox)
export function sanitizeApiKey(raw: string | null | undefined): string {
  const clean = String(raw || '').replace(/^Bearer\s+/i, '').replace(/[\s\r\n"']+/g, '').trim();
  if (!/^[A-Za-z0-9._-]{10,}$/.test(clean)) throw new Error('API-Key ungültig (nur reiner sk-... Key).');
  return clean;
}

// 2) Synchron im Button-Click vor jedem `await` aufrufen (Konstruktor prüfen, dann Unlock!)
export function unlockAudioSync(ctxRef: { current: AudioContext | null }): AudioContext {
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error('Web Audio API wird von diesem Browser nicht unterstützt.');
  if (!ctxRef.current || ctxRef.current.state === 'closed') ctxRef.current = new Ctor();
  if (ctxRef.current.state !== 'running') void ctxRef.current.resume().catch(() => {});
  const buf = ctxRef.current.createBuffer(1, 1, 24000);
  const src = ctxRef.current.createBufferSource();
  src.buffer = buf; src.connect(ctxRef.current.destination); src.start(0);
  return ctxRef.current;
}

// 3) Dynamische Modell-Discovery (OpenAI): keine Preview-/TTS-Leichen, Mittelklasse zuerst
export async function discoverVoiceModels(rawKey: string): Promise<string[]> {
  const apiKey = sanitizeApiKey(rawKey);
  const res = await fetch('https://api.openai.com/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { data = [] } = (await res.json()) as { data?: Array<{ id?: string }> };
  const live = data.map((m) => m.id ?? '').filter((id) => id.includes('realtime') && !/preview|transcribe|tts|whisper/.test(id));
  live.sort((a, b) => Number(a !== 'gpt-realtime-mini') - Number(b !== 'gpt-realtime-mini'));
  return live.length ? live : ['gpt-realtime-mini', 'gpt-realtime'];
}

// 4) Realtime-Verbindung mit 24 kHz PCM, Server-VAD & deutscher Transkription
export function openRealtimeVoice(rawKey: string, model: string, instructions: string, player: ProgressivePcmPlayer) {
  const apiKey = sanitizeApiKey(rawKey);
  const ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, [
    'realtime', `openai-insecure-api-key.${apiKey}`,
  ]);
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
    if (msg.type === 'session.created') {
      ws.send(JSON.stringify({
        type: 'session.update',
        session: {
          type: 'realtime', output_modalities: ['audio'], instructions,
          audio: {
            input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: { model: 'gpt-4o-transcribe', language: 'de' }, turn_detection: { type: 'server_vad', silence_duration_ms: 700 } },
            output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'alloy' },
          },
        },
      }));
    } else if (msg.type === 'input_audio_buffer.speech_started') player.stop();
    else if (msg.type === 'response.output_audio.delta' && typeof msg.delta === 'string') player.push(msg.delta);
  };
  return ws;
}

// 5) Knackfreier Streaming-PCM-Player (Odd-Byte-Carry + nextPlayTime-Scheduling)
export class ProgressivePcmPlayer {
  private nextTime = 0; private carry: number | null = null; private sources: AudioBufferSourceNode[] = [];
  constructor(private ctx: AudioContext, private rate = 24000) {}
  push(b64: string) {
    const bin = atob(b64.replace(/[\s\r\n]+/g, ''));
    const raw = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    let bytes = this.carry !== null ? new Uint8Array([this.carry, ...raw]) : raw;
    this.carry = bytes.length % 2 === 1 ? bytes[bytes.length - 1]! : null;
    if (this.carry !== null) bytes = bytes.subarray(0, -1);
    const frames = Math.floor(bytes.length / 2); if (!frames) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, frames * 2);
    const pcm = Float32Array.from({ length: frames }, (_, i) => view.getInt16(i * 2, true) / 32768);
    const buf = this.ctx.createBuffer(1, frames, this.rate); buf.getChannelData(0).set(pcm);
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.connect(this.ctx.destination);
    const now = this.ctx.currentTime;
    this.nextTime = this.nextTime < now + 0.012 ? now + 0.04 : this.nextTime;
    src.start(this.nextTime); this.nextTime += buf.duration; this.sources.push(src);
  }
  stop() { this.sources.forEach((s) => { try { s.stop(); } catch {} }); this.sources = []; this.nextTime = 0; this.carry = null; }
}
```

## 5. Abnahme-Checkliste (vor Abschluss prüfen)

- [ ] Typecheck/Build fehlerfrei; keine hartcodierten `preview`-Modelle; Start mit der Mittelklasse.
- [ ] `sanitizeApiKey()` wird vor `fetch` und `WebSocket` genutzt (verhindert Subprotocol-Syntaxfehler in Chrome, Safari, Edge, Firefox).
- [ ] `if (!Ctor)` für `AudioContext`-Unlock synchron vor erstem `await` sowie `if (!navigator.mediaDevices?.getUserMedia)` Guard vorhanden.
- [ ] `401`, `403`, `404` (Fallback) und `429` sauber unterschieden; beim Beenden werden Socket und Mikrofon gestoppt.
