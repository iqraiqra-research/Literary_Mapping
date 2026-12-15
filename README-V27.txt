Literary Mapping V27 — High-Recall Geographical Intelligence

Install: deploy index.html to GitHub Pages over HTTPS. The runtime JavaScript and trained V26 contextual model are embedded; supplementary source files are for development. External model downloads and map tiles still require network access.

Changes: multi-word gazetteer matching across PDF line breaks, expanded descriptive geographical context, additional historical aliases and geographic reference records, recovery and strict eligibility checks. Existing V26 classifier retained, not retrained. See source references in litgeo-adapter.js. Prior version documentation is retained for provenance, not as a claim of new V27 testing.

Validation: run node test-recovery.cjs and node test-validation.cjs from this directory. Both were rerun during packaging. Recovery test: 7/7 selected positive target mentions recovered versus 0/7 for V26; negative controls remained unmapped and Caspatyrus unresolved. Validation: 28/28 controlled examples passed. The validation script retains its older V26 output label even when running the current V27 engine. These tests use supplied NER annotations and simulated semantic responses; they are not full-book precision/recall or neural performance benchmarks.

Limitations: no live browser/model inference, full-book end-to-end evaluation, new model training, automatic OCR, exhaustive worldwide POI coverage, or independent validation of every coordinate. The source records include representative coordinates for some areas, not precise boundaries. Some genuine names may remain unresolved. No literary PDFs or full book texts are included in this package.
