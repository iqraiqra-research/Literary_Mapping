Literary Mapping V28 — PakLitGeo-NER annotation-ready research release

DEPLOY CURRENT WEBSITE:
1. Extract public ZIP and replace your existing index.html. Existing browser pretrained NER, corpus context model, gazetteers and strict verification remain. V28 invalidates old geographical results but retains compatible base NER checkpoints.
2. No Python installation is needed for normal website use. External pretrained models and map tiles still need connectivity.

PRIVATE ANNOTATION:
- Download the separate private JSON; never put it in a public repository.
- Open annotation-review.html locally, load the JSON, select each complete entity and assign its label; remove incorrect suggestions and add omitted entities. Mark fully reviewed narrative pages as reviewed, and omit non-narrative pages. Export the review JSON before closing. A page marked reviewed is only a reviewer assertion, not an independently validated gold label.
- Alternatively import tasks into a local Label Studio project using label-studio.xml; review every page and export ordinary JSON with completed annotations. Adjudicate multiple labels/annotators before training. The trainer validates spans.
- To reproduce: pip install pymupdf; python prepare_annotations.py /path/to/books /private/output
- annotation-schema.json documents planned geographic linking fields. Coordinate linking remains in the runtime engine; the reviewer edits primary NER spans only.

TRAIN:
- Open PakLitGeo_Training.ipynb in Google Colab, select GPU runtime, upload public ZIP and reviewed JSON privately. Execute notebook cells. It trains only completed annotations, not seed predictions. Colab dependencies/ONNX export have not been executed here.
- Keep model evaluation.json and check actual held-out performance. Window-level NER metrics are not verified map coverage.
- If ONNX export succeeds, host ONNX and tokenizer/config files under models/paklitgeo/ on a static HTTPS host that supports large files. Unquantized weights may exceed GitHub file limits; use appropriate model hosting or evaluate quantization first.
- Run python deploy_model.py https://YOUR_HOST/path/to/models/ unique_run_id to generate index-custom-model.html. This optional build replaces the primary NER model, not a dual-transformer ensemble. Check network access/CORS, model loading, label outputs and offsets in a real browser before replacing the current index. No trained weights are bundled.

TESTS:
node test-v28.cjs; node test-validation.cjs; node test-recovery.cjs
Existing test scripts print historical version labels but the current engine is loaded from this package. TEST-RESULTS-V28.txt is the current run summary. Supplied NER spans and simulated contextual replies were used; not live inference.

GeoNames preparation helper: python prepare_geonames.py PK.zip pk-records.jsonl. It transforms real GeoNames rows to a source-linked JSONL; no new dataset is bundled or automatically integrated. Existing geographic data remains unchanged.

See MODEL-CARD-V28.md for limits. No full books or private annotation text are included in the public ZIP.
