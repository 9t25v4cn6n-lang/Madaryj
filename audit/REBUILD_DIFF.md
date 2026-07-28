# Rebuild and Semantic Comparison

## Existing pipeline run

**Not run: no existing pipeline was present.**

The workspace contains no `.py`, `.js`, `.ts`, notebook, shell script, `Makefile`, package manifest, Python dependency manifest, workflow definition or documented executable command. It also lacks required raw AR-Sanad inputs. There was therefore no safe “run only” command to execute in a parallel clean output directory.

Reconstructing a new product generator during the audit would not test reproducibility; it would create a new implementation and risk concealing the absence of the original evidence.

## Independent PowerPoint extraction comparison

As an audit control, the PowerPoint was read independently at OOXML level without modifying it.

| Comparison | Result |
|---|---|
| Slides | 72, matching workbook claims |
| SmartArt data parts | 51, matching workbook claims |
| Current PPT vs v4 `Raw_Nodes` | 599/599 node IDs and values match after v4 line-break cleanup |
| Current PPT vs v4 `Raw_Edges` | 345/345 connections match |
| Current PPT vs older `Nodes` sheets | 589/599 values match; ten values changed |
| Current PPT vs older `Edges` sheets | 345/345 connections match |

The ten changed node values are exactly the ten records listed in v4 `Updated_Changes`. The older two extraction workbooks are therefore stale relative to the current PowerPoint, while v4's raw layer reflects the current content.

## Workbook semantic comparisons

- The eight common data sheets in `Most_Famous_Chains_SmartArt_Extraction.xlsx` and `Most_Famous_Chains_Extraction_v2.xlsx` are identical except for README additions.
- `Pilot_Narrators` and `Pilot_Relationships` are identical between the two pilot workbooks.
- The conservative pilot filter reconciles internally to 241 occurrences and 135 profiles.
- All 105 correct answers reconcile to stored pilot fields/relationships.
- All 135 canonical card core fields reconcile after deterministic display cleanup; 92 match byte-for-byte as strings and 43 differ only by spacing or conversion of `-` to an empty display value.
- All 112 displayed teacher links and 87 displayed student links correspond to pilot relationships after resolving cleaned canonical names.
- All 135 canonical card slide-number lists match the pilot workbook.

## Non-rebuildable content

The following comparisons could not be performed against a fresh build:

- workbook binary hashes;
- workbook table generation/order;
- identity candidate generation and scores;
- AR-Sanad link confirmations;
- the 405 key-fact selections;
- question sampling, distractors and explanations;
- HTML narrator-card target selection;
- v1 output, which is absent.

## Conclusion

The audit validates the mechanical source-extraction layer and several internal joins. It does not validate a clean build. The required acceptance test—delete generated output and reproduce v1/v2 from immutable sources plus code and explicit overrides—cannot be attempted with the supplied files.
