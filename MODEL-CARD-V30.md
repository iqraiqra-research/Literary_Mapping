# PakLitGeo-AI V30 — model and workflow card

V30 is a hybrid pipeline revision, not a new trained model. It retains V29's
pretrained browser NER, NLI, and V26 weak-label corpus classifier. Optional
OpenAI Responses API or GPT-OSS adds independent annotation and contextual
review. Strict context and database gates apply before geographic markers.

## Intended uses
Literary geographical research, including Pakistani English literature.
Historical places, physical facilities, cities and other features are
supported subject to the actual source snapshots and textual evidence.

## Evaluation
Controlled tests only. The Home Fire test used real extracted text and
supplied NER spans, not measured language model recognitions.
No live-cloud or local GPT-OSS evaluation; no confidence calibration.
See TEST-RESULTS-V30.txt. The existing training corpus data must remain
private; annotation suggestions require review before supervised training.

## Limitations
Ambiguous and missing records can remain unresolved. Full-text discovery
may produce false positives/negatives; model outputs are validated for
surface, occurrence, contextual evidence and geographical source. These
gates cannot guarantee perfect interpretation. Large models may be slow;
cloud analysis may cost money. No new OCR, embeddings, function calling,
gazetteer integrations or model fine-tuning. No production hosting provided.
