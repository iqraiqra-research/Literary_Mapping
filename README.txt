LITERARY MAPPING – LITERARY INTELLIGENCE ATLAS V21
Selected-book analysis, splash screen and persistent cache optimization

DEPLOYMENT
1. Extract this ZIP.
2. Replace index.html in the existing GitHub Pages repository with the included index.html.
3. Commit the replacement and open the deployed HTTPS website. Refresh once if the browser is serving an old page.
4. The JavaScript modules in this archive are embedded in index.html, so uploading the separate JS files is optional. They are supplied for inspection and future development. Do not add additional script tags for them.
5. Keep using the same website origin and browser profile to retain the existing book library and caches. Private browsing, storage eviction, clearing site data or moving to a different origin can remove or isolate cached results.

WORKFLOW
- The last successfully opened book (or first saved book on the first visit) is selected at startup. Only that book is analysed when necessary.
- A new or outdated book is analysed on the existing LGU-branded splash screen. For multiple uploaded files, the final uploaded book is selected; the others are saved and analysed when selected.
- Progress is calculated from seven completed workflow stages and actual processed work within stages, not a predicted elapsed-time percentage. Model loading shows a descriptive stage until the worker reports readiness.
- Completed cached results open without repeating NER. Compatible completed V20 results are retained because the model identities and geographical data version are unchanged. New cache entries use SHA-256 of the extracted text plus the geographical engine version. The cache stores final mentions, verified/source-backed records, unresolved locations and audit information.
- The geographical trie/index is cached in IndexedDB. NER checkpoints are saved after groups of 32 original windows and after full extraction. Successful exact-context NLI classifications are also cached per book; a retry can resume saved work.
- Downloaded model files use Transformers.js browser caching (Cache API where supported), not a custom IndexedDB model-binary store. Storage availability and browser eviction are outside the application's control.
- The original BERT NER and MobileBERT NLI models and q8 quantization are retained. NER attempts WebGPU where available, falls back to WASM if unsupported, and requests up to four windows together; sequential inference is used when batching is unsupported. Oversized windows are checked with the model tokenizer and recursively split with overlap rather than silently truncated. Secondary NLI remains on its original WASM backend and is restricted to the existing uncertain-candidate logic, with exact-context duplicate elimination.
- Cancel stops an active worker request; cancellation during indexing or deterministic processing takes effect at the next cancellation check. Retry resumes valid checkpoints where available. Failure or unreadable PDF pages produces a clearly labelled limited-analysis state, not full success. Continue opens the available reader and results. OCR is not included; scanned PDF pages may need an OCR text layer.
- Workspace rendering occurs while the splash is visible. The dedicated Map tab retains its original lazy Leaflet initialization and builds its layers from already completed results when opened. No new geographical inference is required on tab opening.
- Existing geographical ranking, coordinate source data, thresholds, categories, city/town filters, literary tools, branding and attribution were deliberately retained. No independent geocoding verification, new gazetteer coverage or guaranteed accuracy improvement is claimed.

TIMING DIAGNOSTICS
The browser console logs "LitGeo timing (milliseconds)" after a completed or limited run. The book record stores available index, NER including load, first model readiness, post-ready NER, context, resolution, analysis and rendering durations up to the storage write. Console totals include the storage wait. On a result-cache hit, inference timings are not re-reported as new work. Timing measurements depend on device, network, book and browser cache state.

TESTING AND LIMITATIONS
See TEST-RESULTS.txt. The available environment could not reach the JavaScript/model CDN (DNS resolution failed), and Chromium navigation was blocked by administrator policy. Therefore full application/browser execution, actual model download/inference, live GPU speed, map interactions, and comparative book accuracy and performance benchmarks could not be tested. Controlled Node.js tests used the actual deterministic resolver, workflow and content hashing, with simulated DOM, IndexedDB and model responses. These are functional regression checks, not an empirical geographical accuracy or performance benchmark. No percentage speedup or accuracy score is asserted. The first uncached long-book analysis can still take substantial time; the main gains are reduced repeated work and an explicit waiting/error workflow.

PACKAGED FILES
index.html — complete application, with embedded modules and existing geographical datasets
litgeo-engine.js — deterministic extraction/resolution engine with progress hooks
litgeo-adapter.js — geographical index construction and map rendering adapter (overridden workflow functions are retained for source compatibility)
litgeo-ner-worker.js — embedded neural worker source
litgeo-performance.js — selected-book splash, progress and cache workflow
TEST-RESULTS.txt — controlled test results
README.txt — this file
