LITERARY MAPPING / LITERARY INTELLIGENCE ATLAS V30
Lahore Garrison University | Iqra Iqbal

QUICK START (FREE LOCAL BROWSER MODE)
Extract this ZIP. Replace your GitHub Pages index.html with this index.html.
The HTML includes the V30 JavaScript modules, inherited GeoNames and OSM/HOT
snapshots, and the existing browser NER, semantic, reader and emotion analysis.
No API key needed. Internet is needed for existing external models, JS and tiles.
New and saved books are processed on splash (selected saved book first).
Identical books reuse cached extraction and completed analysis.

OPENAI ENHANCED / ADVANCED RESEARCH (cloud, optional, paid API)
1. Extract ZIP to your computer. Install Python 3.
2. Set OPENAI_API_KEY in your terminal environment (never in index.html):
   macOS/Linux: export OPENAI_API_KEY='your-key'
   PowerShell: $env:OPENAI_API_KEY='your-key'
3. Run: python serve_local.py
4. Open http://127.0.0.1:8765/index.html
5. Upload your books (local origin has a separate browser library).
6. In Map > OpenAI geographical intelligence select OpenAI API (secure proxy),
   OpenAI enhanced or Advanced research, endpoint
   http://127.0.0.1:8765/api/litgeo and model gpt-5-mini.
7. Tick the consent checkbox, Test connection (synthetic text only), then
   Enable and reanalyse. This reloads and reanalyses all existing books.
   Cloud text can incur API charges; obtain permission to send the books.
   A ChatGPT subscription does not automatically include API credits.
8. Use local AI only to disable. No key is stored in a browser.

The loopback proxy keeps the API key on the server, uses a fixed OpenAI
Responses API URL, strict server-side JSON Schema, an allowlist of models
(configurable using LITGEO_OPENAI_MODELS), store:false, a bounded timeout and
one retry for HTTP 429. No CORS support or public deployment is provided.
To deploy paid cloud mode to a public site, use your own authenticated
HTTPS API backend implementing the documented /api/litgeo contract,
with per-user authentication, limits, CORS, and billing controls.
Do not expose the included loopback proxy or an unrestricted inference server
publicly. The standalone GitHub Pages app remains usable in free local mode.

LOCAL GPT-OSS (optional, suitable memory/hardware required)
Install Ollama and run ollama pull gpt-oss:20b; ensure Ollama is running.
Start python serve_local.py. In the local page, choose Local GPT-OSS and
http://127.0.0.1:8765/v1/chat/completions, model gpt-oss:20b; consent and enable.
You may use gpt-oss:120b on sufficient hardware. Local inference sends passages
to your chosen service; cloud service selection is not free or private by default.
No weights or paid API key are bundled. Model availability depends on the provider.

NEW V30 ARCHITECTURE
Independent full-text discovery sends overlapping paragraph-aware windows
to the selected language model, including passages that primary NER missed.
Every annotation must contain an exact original surface, occurrence index and
quote covering that occurrence. Validated spans preserve UTF-16 offsets and
merge with existing local NER and gazetteer candidates. Detailed labels and
annotation evidence remain in the private local book record. Negative
annotations veto matching exact occurrences. The discovery score is an internal
adapter weight, not a calibrated model confidence. Fictional/person annotations
are excluded; ordinary words remain blocked by grammar and contextual rules.
The V29 hard context gates and source-backed record verification remain.
No OpenAI-generated coordinates are accepted. The new review pathway has
no 96-candidate cap; Advanced research also reviews accepted candidates.
If a response fails, a clearly labelled limited result is available and
incomplete results are not cached as complete. Valid individual discovery
responses and reviewed candidate batches are cached for resumable local use.
API usage counters report returned token counts for new calls; cache hits
are separately counted and not charged again by the application. No fixed
cost estimate is included because provider pricing and tokens vary.
Enhanced and research may be SLOWER than local mode; accuracy and speed
have not been established from live model measurements.
Map popups remain short, with existing Read navigation. Categories remain
independent; verified features are displayed by the existing map renderer.

PRIVATE TRAINING
Use your own private task JSON from V28 or regenerate via prepare_annotations.py.
Optional: with the local cloud proxy running:
  python preannotate_v30.py PRIVATE.json SUGGESTIONS.json --allow-cloud-passage-inference
  Add --limit 3 for a small initial trial.
Open annotation-review.html or Label Studio; review every suggestion and
add missing entities. The CLI converts detailed categories to the six broad
training labels and preserves Unicode character offsets. Existing reviewed
tasks are never overwritten. For optional GLiNER/local GPT-OSS use
preannotate_open_models.py (see README-V29).
Use PakLitGeo_Training.ipynb (GPU optional but recommended) to train on
reviewed data and deploy using deploy_model.py. No new trained weights
were generated in this release. Do not publish copyrighted books/tasks.

TEST AND LIMITATIONS
See TEST-RESULTS-V30.txt and MODEL-CARD-V30.md.
Actual Home Fire excerpt tested with supplied target annotations and
simulated contextual decisions; all 12 requested locations passed mapping
verification in that controlled test. It is not a live AI recall measurement.
OpenAI and GPT-OSS were not executed against real models here. The cloud
proxy was tested against a mocked response; browser launch failed because
Chromium executable was unavailable. Existing source snapshots are retained.
No new Overture/Wikidata/WHG dataset downloads, global coordinate audit,
OCR, embedding integration, function-calling or actual model fine-tuning
were implemented. Window sizing is character-bounded, not model-token-counted.
The existing estimated-work splash progression remains, not elapsed-time
prediction. No full-book cold/warm live timing or accuracy claim is made.
