# PakLitGeo-NER — V28 research release

**Status:** Existing V26 context classifier and pretrained browser NER remain deployed. New supervised DistilBERT weights and ONNX files do not exist yet. This is an annotation and training-ready release, not a fine-tuned transformer release.

## Corpus
Seven supplied PDFs: 1,643 pages; 1,594 pages yielded non-empty extracted text. Forty-nine pages yielded no text; these may include blank/image-only pages. No new OCR was performed. The private workflow sampled 18 pages per book distributed across available text, for 126 pages and 520 weak seed spans. These are incomplete pre-annotations and require complete contextual review, including omission of paratext. No human-verified ground truth is claimed.

## Training
The supplied Colab notebook installs pinned Transformer and ONNX tools, accepts explicitly reviewed Label Studio-format JSON, fine-tunes DistilBERT using BIO labels, and exports a candidate ONNX model. Both Shamsie titles are assigned together to the test partition; A Season for Martyrs is validation; the remaining four books are training. This author-level partition prevents direct book/author overlap in the new training run, but the existing V26 classifier already saw all seven books. A genuinely independent book is required for evaluating the full hybrid application.

## Evaluation
The training script reports window-level seqeval metrics on reviewed held-out pages, not whole-book mapping accuracy or coordinate accuracy. Duplicate overlap tokens are masked. New human-reviewed annotations, transformer training, quantization, browser execution, and full-book benchmarks were not completed. No invented performance numbers.

## Runtime
V28 keeps source-backed geography gates and existing geo data. Verified full spans take priority over shorter overlaps; explicit geographical context can overcome a book-wide character-name prior when there is no overlapping PERSON evidence; confident FICTIONAL_PLACE evidence vetoes mapping. These changes may still miss real locations. An optional build script can point the existing browser NER worker at an actually hosted trained ONNX model; that optional model replaces the primary pretrained NER, while the gazetteer, context classifier and verification stages remain. Dual-transformer ensemble is not implemented. The optional model loader is untested with actual trained weights.

## Risks and limits
Seed predictions may mislabel names or miss places; review them. No blanket guarantee of accuracy. Geographical record coverage is inherited from V27, not expanded in this release. Representative coordinates are not exact narrative event positions. The private annotation data contains text from user-supplied books; do not publish it or upload it to public GitHub repositories. Check rights before public model/data distribution.
