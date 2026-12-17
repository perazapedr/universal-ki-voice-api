---
name: ki-voice-api
description: >-
  Richtet eine stabile, browserübergreifende Echtzeit-Sprach-API-Anbindung mit
  Dual-Provider-Unterstützung ein: Nutzer können sowohl einen OpenAI-API-Schlüssel
  (OpenAI Realtime) als auch einen Google-API-Schlüssel (Gemini Live) eingeben und
  zwischen beiden Anbietern wechseln. Ermittelt verfügbare Modelle dynamisch für
  beide Anbieter, empfiehlt zuerst die Mittelklasse und vermeidet typische Audio-,
  Mikrofon- und WebSocket-Bugs in Chrome, Safari, Edge und Firefox.
---

# KI-Sprachmodus Universal-Skill (OpenAI & Google Gemini)

Nutze diesen Skill, wenn eine neue oder bestehende Web-App einen direkten Sprachaustausch (Mikrofon rein, KI-Stimme raus) in **Chrome, Safari, Edge und Firefox** erhalten soll und **sowohl OpenAI- als auch Google-API-Schlüssel** unterstützen muss. Destilliert aus *CareSimAI*, *Backstuben-Assistent*, *Bäckersimulation* und Praxistests.

## 1. Dual-Provider-Pflicht & Modell-Discovery („Mittelklasse zuerst“)

Jede App, die mit diesem Skill erstellt wird, muss **beide Anbieter (OpenAI und Google Gemini)** gleichwertig unterstützen:

- **Dual-Key-Eingabe in der UI:** Biete eine klare Möglichkeit, **einen OpenAI-API-Key (`sk-...`) und/oder einen Google-API-Key (`AIza...`)** einzugeben (entweder zwei getrennte Eingabefelder mit Anbieter-Auswahl *oder* ein Anbieter-Schalter + automatische Erkennung anhand des Key-Präfixes). Beide Keys werden **getrennt** gespeichert (z. B. `voice_key_openai`, `voice_key_google`), sodass Nutzer jederzeit ohne erneute Eingabe zwischen OpenAI und Google wechseln können.
- **Keine hartcodierten veralteten IDs:** Erfinde oder hardcode niemals blind veraltete oder `preview`-Modell-IDs. Prüfe vor dem Code-Schreiben bzw. beim Verbinden die tatsächlich verfügbaren Modelle:
  - **OpenAI (mit Key):** `GET https://api.openai.com/v1/models` (`Authorization: Bearer ...`) → filtere auf `realtime` und schließe `preview`, `transcribe`, `tts`, `whisper` aus.
  - **Google Gemini (mit Key):** `GET https://generativelanguage.googleapis.com/v1beta/models?key=...` → filtere für Live-Sprache gezielt auf Modelle, deren `supportedGenerationMethods` den Eintrag `bidiGenerateContent` enthält (für Text/Logik: `generateContent`).
  - **Ohne API-Key:** Aktuelle Modellnamen und Preise beider Anbieter per Websuche/Doku prüfen.

Ordne für die jeweilige App-Idee jede benötigte Rolle für **beide Anbieter** in **Günstig**, **Mittelklasse (immer zuerst empfehlen!)** und **Premium** ein:

| Rolle in der App | Günstig (Lite/Mini) | Mittelklasse (Standard-Empfehlung) | Premium (Flagship) |
| :--- | :--- | :--- | :--- |
| **Live-Sprache (OpenAI)** | `gpt-realtime-mini` | `gpt-realtime-mini` (einfache Dialoge) / `gpt-realtime` (komplexe Tools & Rollen) | `gpt-realtime` (Vollmodell) |
| **Live-Sprache (Google Gemini)** | Live-Flash-Lite (via `bidiGenerateContent`) | Aktuelles stabiles Gemini-Live-Flash-Modell (dynamisch via `bidiGenerateContent`) | Gemini-Live-Flagship (falls verfügbar) |
| **Transkription (STT)** | `gpt-4o-mini-transcribe` / Gemini Flash-Lite | `gpt-4o-transcribe` (OpenAI) / Gemini Flash (Google) | Nativ im Live-Modell / dediziertes Top-STT |
| **Text / Logik / Auswertung** | `gpt-4.1-nano` / Gemini Flash-Lite | `gpt-4.1-mini` / Gemini Flash | `gpt-4.1` / Gemini Pro |

**Vorgehen:** Schlage dem User zuerst eine kompakte Tabelle mit der **Mittelklasse-Auswahl** für den gewählten Anbieter (1 Satz Begründung + Fallback-Kette) vor. Wenn der User ausdrücklich automatischen Aufbau verlangt, starte direkt mit dieser Mittelklasse und mache Anbieter sowie Modell über UI/Config/Env überschreibbar.

## 2. Dual-Key-Eingabe & Architekturwahl: Server-Proxy vs. Browser-Direkt (BYOK)

- **Key-Eingabe-UI (Pflicht bei BYOK):**
  - Eingabefelder mit `type="password"` (inkl. Anzeigen/Verbergen-Button), klarer Beschriftung (**OpenAI API-Key** `sk-...` und **Google Gemini API-Key** `AIza...`) sowie Statusanzeige („Key hinterlegt“ / „Verbindung testen“).
  - Speicherung ausschließlich lokal im Browser (`sessionStorage` als sicherer Standard, optional `localStorage` auf Wunsch — **niemals** im Repo oder in URL-Parametern).
  - **Pflicht vor jedem Request/WebSocket:** Key über `sanitizeApiKey(raw, provider)` bereinigen (entfernt `Bearer `, Leerzeichen, Zeilenumbrüche, Anführungszeichen) und prüfen (`detectProvider()` erkennt `sk-...` vs. `AIza...` automatisch). Ohne Bereinigung werfen Safari (`DOMException 12`) und Chrome/Firefox bei OpenAI einen Subprotocol-Fehler und bei Google `400/403`.
- **Server-Proxy (Produktion, Workshops, öffentliche Apps):** API-Keys (`OPENAI_API_KEY` und/oder `GEMINI_API_KEY`) liegen nur auf dem Server. Backend-WebSocket (`/ws/live?provider=openai|google`) prüft `Origin`, Rate-Limits, Session-Dauer, Heartbeat (`ping/pong`) und wechselt bei `404`/nicht unterstütztem Modell automatisch auf das nächste Fallback-Modell.
- **Browser-Direkt / BYOK (Prototypen, GitHub Pages, Static Hosting):**
  - **OpenAI Realtime:** `wss://api.openai.com/v1/realtime?model=...` mit Subprotocols `['realtime', 'openai-insecure-api-key.' + apiKey]`. Session-Start nach `session.created` via `session.update`.
  - **Google Gemini Live:** `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=...`. Erste Nachricht direkt bei `onopen` ist `setup` (`model: 'models/' + model`, `generationConfig: { responseModalities: ['AUDIO'] }`, `systemInstruction`). **Wichtig:** Eingehende WebSocket-Frames von Gemini Live können im Browser als `Blob` ankommen — immer `ev.data instanceof Blob ? await ev.data.text() : String(ev.data)` nutzen!

## 3. Fehlerfreie Sprachmodus-Checkliste (alle Browser)

1. **AudioContext-Unlock & Mikrofon-Guard (Chrome, Safari, Edge, Firefox):** Im synchronen Click/Tap-Handler *vor jedem `await`* **zuerst den Konstruktor prüfen** (`const Ctor = ...; if (!Ctor)` — niemals `if (!audioCtx)` auf die noch leere Instanz!), dann `new Ctor()` anlegen, `resume()` anstoßen und einen stillen 1-Sample-Buffer abspielen. Vor `getUserMedia` zwingend `if (!navigator.mediaDevices?.getUserMedia)` abfangen (alle Browser verlangen `https://` oder `http://localhost`, bei `file://` blockiert Chrome das Mikrofon).
2. **Sample-Rates & PCM16-Streaming (Anbieter-abhängig!):**
   - **OpenAI Realtime:** **24 kHz** PCM16 mono Input **und** **24 kHz** Output.
   - **Google Gemini Live:** **16 kHz** PCM16 mono Input (`mimeType: 'audio/pcm;rate=16000'`) **und** **24 kHz** Output.
   - Mikrofon von 48/44,1 kHz per **Box-Mittelung** auf die jeweilige Ziel-Input-Rate (24 kHz bzw. 16 kHz) downsamplen (kein Aliasing). Beim Empfangen von Base64-PCM-Chunks unbedingt **Odd-Byte-Carry** (übriges Einzelbyte in den nächsten Chunk mitnehmen) und `nextPlayTime`-Scheduling nutzen, sonst entstehen Knackser und Rauschen.
3. **Mikrofon, Echo-Gate & Barge-In:** `AudioWorklet` (mit `ScriptProcessorNode`-Fallback) nutzen. Während KI spricht **plus 220 ms Cooldown** danach Mikrofon-Chunks blocken (Echo-Gate), Barge-In erst bei anhaltend lautem Signal (z. B. 3 Frames RMS ≥ 0.085). Bei `input_audio_buffer.speech_started` (OpenAI) bzw. `serverContent.interrupted` (Google Gemini) sofort alle Audio-Sources stoppen.
4. **Turn- & Tool-State-Machine:** Nie mehrere `response.create`-Aufrufe parallel senden (`turns.busy`-Sperre). Bei Function Calls erst alle Tool-Ergebnisse (`function_call_output` bei OpenAI bzw. `toolResponse` bei Gemini) senden und erst danach die nächste Antwort auslösen.
5. **Fehlerklassifizierung & Cleanup:** `400/401` (Key ungültig oder falscher Anbieter-Key eingegeben), `403` (fehlende Freigabe / API im Google-Projekt nicht aktiv), `404` / WS-Close `1008` (Modell fehlt oder unterstützt kein Live-Audio → nächstes Fallback testen), `429` (Rate-Limit vs. Billing/Guthaben). 8 s Handshake-Timeout setzen und beim Beenden WebSocket, Mikrofon-Tracks, Timer und Audio-Nodes vollständig schließen.

## 4. Kompaktes Code-Beispiel (Dual-Provider TypeScript-Blueprint)

```ts
export type VoiceProvider = 'openai' | 'google';
export const INPUT_SAMPLE_RATE: Record<VoiceProvider, number> = { openai: 24000, google: 16000 };

// 1) Anbieter erkennen, API-Key bereinigen & getrennt lokal speichern (OpenAI sk-... & Google AIza...)
export function detectProvider(raw: string | null | undefined): VoiceProvider | null {
  const s = String(raw || '').replace(/^Bearer\s+/i, '').replace(/[\s\r\n"']+/g, '');
  if (s.startsWith('AIza')) return 'google';
  if (s.startsWith('sk-')) return 'openai';
  return null;
}

export function sanitizeApiKey(raw: string | null | undefined, provider?: VoiceProvider): string {
  const clean = String(raw || '').replace(/^Bearer\s+/i, '').replace(/[\s\r\n"']+/g, '').trim();
  if (!/^[A-Za-z0-9._-]{10,}$/.test(clean)) throw new Error('API-Key ungültig (unerlaubte Zeichen oder zu kurz).');
  if (provider === 'openai' && clean.startsWith('AIza')) throw new Error('Das ist ein Google-Key (AIza...), kein OpenAI-Key.');
  if (provider === 'google' && clean.startsWith('sk-')) throw new Error('Das ist ein OpenAI-Key (sk-...), kein Google-Key.');
  return clean;
}

export const keyStore = {
  get: (p: VoiceProvider) => sessionStorage.getItem(`voice_api_key_${p}`) ?? '',
  set: (p: VoiceProvider, raw: string) => {
    const clean = raw.trim() ? sanitizeApiKey(raw, p) : '';
    clean ? sessionStorage.setItem(`voice_api_key_${p}`, clean) : sessionStorage.removeItem(`voice_api_key_${p}`);
  },
};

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

// 3) Dynamische Modell-Discovery für OpenAI & Google Gemini (Mittelklasse zuerst)
export async function discoverVoiceModels(provider: VoiceProvider, rawKey: string): Promise<string[]> {
  const apiKey = sanitizeApiKey(rawKey, provider);
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const { data = [] } = (await res.json()) as { data?: Array<{ id?: string }> };
    const live = data.map((m) => m.id ?? '').filter((id) => id.includes('realtime') && !/preview|transcribe|tts|whisper/.test(id));
    live.sort((a, b) => Number(a !== 'gpt-realtime-mini') - Number(b !== 'gpt-realtime-mini'));
    return live.length ? live : ['gpt-realtime-mini', 'gpt-realtime'];
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
  const { models = [] } = (await res.json()) as { models?: Array<{ name?: string; supportedGenerationMethods?: string[] }> };
  const live = models
    .filter((m) => m.supportedGenerationMethods?.includes('bidiGenerateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, ''))
    .filter(Boolean);
  live.sort((a, b) => Number(!a.includes('flash')) - Number(!b.includes('flash')));
  if (!live.length) throw new Error('Kein Gemini-Live-Modell (bidiGenerateContent) für diesen Google-Key freigeschaltet.');
  return live;
}

// 4) Einheitlicher Echtzeit-Voice-Client (OpenAI 24 kHz In/Out · Google Gemini 16 kHz In / 24 kHz Out)
export function openRealtimeVoice(opts: {
  provider: VoiceProvider; rawKey: string; model: string; instructions: string; player: ProgressivePcmPlayer;
}) {
  const apiKey = sanitizeApiKey(opts.rawKey, opts.provider);
  const ws = opts.provider === 'openai'
    ? new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(opts.model)}`, ['realtime', `openai-insecure-api-key.${apiKey}`])
    : new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`);

  if (opts.provider === 'google') {
    ws.onopen = () => ws.send(JSON.stringify({
      setup: {
        model: `models/${opts.model.replace(/^models\//, '')}`,
        generationConfig: { responseModalities: ['AUDIO'] },
        systemInstruction: { parts: [{ text: opts.instructions }] },
      },
    }));
  }

  ws.onmessage = async (ev) => {
    const rawText = ev.data instanceof Blob ? await ev.data.text() : String(ev.data);
    const msg = JSON.parse(rawText) as Record<string, any>;
    if (opts.provider === 'openai') {
      if (msg.type === 'session.created') {
        ws.send(JSON.stringify({
          type: 'session.update',
          session: {
            type: 'realtime', output_modalities: ['audio'], instructions: opts.instructions,
            audio: {
              input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: { model: 'gpt-4o-transcribe', language: 'de' }, turn_detection: { type: 'server_vad', silence_duration_ms: 700 } },
              output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'alloy' },
            },
          },
        }));
      } else if (msg.type === 'input_audio_buffer.speech_started') opts.player.stop();
      else if (msg.type === 'response.output_audio.delta' && typeof msg.delta === 'string') opts.player.push(msg.delta);
    } else {
      if (msg.serverContent?.interrupted) opts.player.stop();
      for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
        if (part?.inlineData?.data && String(part.inlineData.mimeType ?? '').startsWith('audio/pcm')) {
          opts.player.push(part.inlineData.data);
        }
      }
    }
  };

  const sendPcmBase64 = (b64: string) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(
      opts.provider === 'openai'
        ? { type: 'input_audio_buffer.append', audio: b64 }
        : { realtimeInput: { mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: b64 }] } },
    ));
  };

  return { ws, inputSampleRate: INPUT_SAMPLE_RATE[opts.provider], sendPcmBase64 };
}

// 5) Knackfreier Streaming-PCM-Player (Odd-Byte-Carry + nextPlayTime-Scheduling, 24 kHz Output für beide Anbieter)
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

- [ ] **Dual-Key-UI:** Nutzer können sowohl einen **OpenAI-API-Key (`sk-...`)** als auch einen **Google-API-Key (`AIza...`)** eingeben, getrennt lokal speichern und zwischen beiden Anbietern wechseln.
- [ ] **Dynamische Discovery & Mittelklasse:** `discoverVoiceModels()` läuft für OpenAI (`/v1/models`) und Google (`bidiGenerateContent`); keine hartcodierten `preview`-Modelle; Start mit der Mittelklasse.
- [ ] **Key-Bereinigung & Verwechslungsschutz:** `sanitizeApiKey(raw, provider)` wird vor `fetch` und `WebSocket` genutzt und erkennt falsche Key-Zuordnungen (`sk-` vs. `AIza`).
- [ ] **Audio-Raten & Browser-Guards:** Input-Resampling nutzt `24 kHz` für OpenAI und `16 kHz` für Google Gemini; Gemini-`Blob`-Frames werden dekodiert; `if (!Ctor)` für synchronen `AudioContext`-Unlock sowie `if (!navigator.mediaDevices?.getUserMedia)` sind vorhanden.
- [ ] **Fehler & Cleanup:** `400/401`, `403`, `404`/Close `1008` (Fallback) und `429` sauber unterschieden; beim Beenden werden WebSocket, Mikrofon-Tracks und Audio-Nodes vollständig gestoppt.
