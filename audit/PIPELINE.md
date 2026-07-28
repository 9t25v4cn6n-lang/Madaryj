# Actual Pipeline and Dependency Graph

## Key finding

There is no runnable product pipeline in the supplied workspace. The graph below separates relationships proven by direct comparison from relationships asserted only by workbook documentation.

```text
Most Famous Chains v1.pptx                         [present; immutable source candidate]
    |
    | direct OOXML extraction                      [independently verified]
    v
Raw nodes / raw edges / slide text
    |-- older extraction workbooks                 [present; 10 stale node texts]
    |   ├── Most_Famous_Chains_SmartArt_Extraction.xlsx
    |   └── Most_Famous_Chains_Extraction_v2.xlsx
    |
    `-- v4 Raw_Nodes / Raw_Edges                    [present; matches current PPT]
            |
            | semantic section interpretation      [stored output; generator missing]
            v
      537 Working_Relationships
            |
            | occurrence matching                  [generator + raw data missing]
            |<-- AR-Sanad Narrators data.csv       [missing]
            |<-- AR-Sanad teacher/student graph    [missing]
            |<-- Source_Corrections                [present as stored decisions]
            v
      Occurrence_Match_Audit / Canonical_Narrators / Mapped_Relationships
            |
            | conservative pilot filtering         [stored output; rule internally reconciled]
            v
      Rijal_Pilot_High_Confidence_v1.xlsx
            |
            | key-fact selection + labels          [generator missing]
            v
      Rijal_Pilot_135_With_Key_Facts_v1.xlsx
            |
            | question/card generation             [generator missing]
            v
      Rijal_Quiz_v2_With_Narrator_Cards.html        [compiled output only]
```

## Proven dependencies

| Output | Evidence |
|---|---|
| v4 `Raw_Nodes` | 599/599 node IDs and cleaned text values agree with an independent read of the current PowerPoint. |
| v4 `Raw_Edges` | 345/345 source/destination node-ID pairs agree with the current PowerPoint. |
| Older extraction common sheets | All common data sheets in the SmartArt and v2 extraction workbooks are semantically identical except their README content. |
| Pilot base tables | `Pilot_Narrators` and `Pilot_Relationships` are semantically identical in both pilot workbooks. |
| Canonical HTML cards | All 135 reconcile to the key-fact workbook after whitespace and missing-value display cleanup. |
| Correct answers | All 105 reconcile internally to pilot narrator or relationship fields. |

## Claimed but not reproducible dependencies

| Claimed transformation | Missing evidence |
|---|---|
| AR-Sanad candidate generation and scoring | Raw CSV, normalisation/scoring code, environment and command. |
| Relationship-network confirmation | Raw graph and confirmation code. |
| Correction application | Stored Saaid snapshot, acquisition hash and generator. |
| Key-fact field selection and abridgement | Selection code/configuration and review log. |
| Question sampling and distractors | Structured question bank, seed and generator. |
| Question-to-card mapping | Mapping function or explicit reviewed mapping file. |
| HTML rendering | Template/generator and build command. |

## Producing scripts and commands

No producing script or build command was found for any `.xlsx` or `.html` output. Workbook package metadata identifies `openpyxl` as creator, which is evidence of programmatic workbook generation, but the program itself is absent.
