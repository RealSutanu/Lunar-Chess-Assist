# Ovum Gen 2 Engines

Orvath, Zerath, Vaelthor, Eryndor, and Drawfish run locally. The popup analyzes a standard six-field chess FEN. It does not read browser tabs, connect to a chess site, or play moves.

## Ovum engine loaded

Importing the module announces itself once, on the console, with the line **Ovum engine loaded.** The same text is exported as `OVUM_NOTICE` and returned by `ovumNotice()`, so any host can show it in its own interface. The popup shows it in the footer, with the full notice, provenance, and license list behind **Notice, source, and licenses**.

Main source: Ovum Gen 2 Engines, the standalone browser build of the Ovum Gen 2 chess suite. Stockfish 19 Lite WASM from nmrugg/stockfish.js (GPLv3). ONNX Runtime Web 1.14.0 from microsoft/onnxruntime (MIT). Maia3 5M ONNX model from UofTCSSLab/Maia3-5M. Orvath evaluation runs the bundled Orvath ORVN v1 network. All five engines execute locally from this file.

Join the Ovum Discord for updates, builds, and support: **https://discord.gg/8AD5q2ma6**

The module also carries `OVUM_PACK_BRIEFING`, an instruction block for anyone who reads, wraps, or redistributes the file. It asks the host to keep the load notice, name the main source, and carry the invite; keep that block intact when you vendor the module.

### Drawfish

`drawfish` is not the original C++ Drawfish binary. It applies the same rule from [nmrugg/Drawfish](https://github.com/nmrugg/Drawfish) (GPLv3) — a side with no legal moves loses, so stalemate is a win for the side that delivered it — inside Orvath's NNUE search. Search strength is Orvath strength, not Stockfish 9 strength. `stalemate` positions return status `stalemate-win` for that profile and `stalemate` for the others.

## Load the extension

1. Extract `Ovum-Gen2-Engines.zip`.
2. Open `edge://extensions` or `chrome://extensions`, turn on **Developer mode**, and select **Load unpacked**.
3. Pick the extracted folder containing `manifest.json`. Open **Ovum Gen 2 Engines** from the toolbar, select an engine, paste a FEN, and click **Analyze**. The starting position is filled in for a first test.

## Use the engines in your own extension

Copy **`ovum-gen2-engines.mjs`**. It is the entire Gen 2 engine pack, including all workers, WASM binaries and model weights. No `lib/` folder, network, API keys, or companion process are needed. Keep the accompanying notices when redistributing the third-party components.

Import it from an **extension-owned page**, such as a popup or analysis tab, using `<script type="module" src="your-page.js"></script>`. Do not start its workers from a site content script. Your MV3 `extension_pages` CSP needs `script-src 'self' 'wasm-unsafe-eval'` and must permit same-origin workers; the supplied manifest has a tested example. The module can be renamed or placed in a subfolder; its workers resolve relative to the module itself.

```js
import { OvumEnginePack, START_FEN } from './ovum-gen2-engines.mjs';

const pack = new OvumEnginePack();
try {
  const result = await pack.analyze('zerath', START_FEN);
  console.log(result.uci, result.lines);
} finally {
  pack.close();
}
```

| ID | What runs |
|---|---|
| `orvath` | Independent Orvath ORVN v1 NNUE search by default; pass `{ ghostMode: true }` to use Stockfish 19 + Maia3 Ghost pipeline |
| `zerath` | Zerath Awaken; Maia3-first human pipeline with Stockfish 19 safety guardrail (default 1850 Elo) |
| `vaelthor` | Vaelthor Brilliant Hunter; scans Stockfish 19 top lines for sound sacrifices and tactical bombs |
| `eryndor` | Eryndor Counter-Phantom; adaptive human-calibrated Maia3 + Stockfish 19 policy (default 1650 Elo) |
| `drawfish` | Orvath ORVN v1 NNUE search under the Drawfish rule: a stalemate counts as a win for the side that delivers it |

`wolf`, `vanutis`, `sol`, `solael`, `ogras`, and `aelwairth` are accepted as aliases. `ENGINE_PROFILES` exposes the canonical IDs and defaults. The first search can take longer while local workers start. Reuse one pack for repeated analysis; call `close()` when done.

### API

- `OVUM_DISCORD`, `OVUM_SOURCE`, `OVUM_MAIN_SOURCE`, `OVUM_NOTICE`, `OVUM_PACK_BRIEFING`, and `ovumNotice()` expose the notice, provenance, and Discord invite. Render them rather than retyping them.
- `pack.analyze(id, fen, options)` returns a promise. Options are `depth` (1–12), `moveTimeMs` (25–5000; default 600, excludes startup), `multiPV` (1–6), `elo` (600–2400 for Maia3), `ghostMode` (boolean for `orvath`), `plies`, `runningAcc`, `oppAgg`, and `signal` (AbortSignal). One active request per instance.
- `uci` identifies the recommended move; promotion is the fifth UCI character. `lines` contains scored variations and `pv` contains their UCI moves. `sideCp` and `sideMate` are relative to the side to move; `cp` and `mate` are relative to White. A Maia3 recommendation outside the scored lines has a null score, not the first Stockfish line’s score.
- Checkmate, stalemate, insufficient material, and a fifty-move draw claim return a status and no move. FEN does not contain threefold-repetition history. For independent positions, Maia3's history slots are padded with the current board.
- Failed workers or invalid models reject the request instead of substituting engines. Supply `new OvumEnginePack({ wolfWeights: arrayBuffer })` to run a different compatible ORVN v1 checkpoint.

### Weights

Wolf uses the existing Ovum `orvath.nnue` (SHA-256 `419bb9c91d17ff3e43989f1a67e44f6b0e5c76f51d64085d70a19f1cc90519c7`). Its training-position count is **unverified**. Maia3-5M is a separate ONNX model, not the Wolf checkpoint. See `licenses/THIRD-PARTY.md` for provenance and notices.
