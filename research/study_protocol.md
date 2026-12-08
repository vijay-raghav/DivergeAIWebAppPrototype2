# DivergeAI: iterative evaluation and comparative pilot

## Research questions and evaluation tracks

RQ1 — Comparator: How accurately and consistently does the comparator identify and substantiate consequential differences between model answers?

RQ2 — User experience: Compared with baseline and V1, does V2 help users make better-supported decisions and recognize misleading comparator output?

Evaluate these separately. Track A is an offline benchmark of the comparator. Track B is a user study of the interfaces using frozen answers AND frozen comparator output. A reliable comparator does not establish useful interaction, and a usable interface does not establish correct analysis.

Higher confidence is not the objective. Confidence should be interpreted alongside correctness, evidence use, and unresolved uncertainty.

## From interview feedback to design and evaluation

The following are formative findings from the two interview records, not population-level estimates or verified judgments of the underlying technical answers. Sources: internal V1 interview records (not distributed with the code). The earlier first-session duplicate is not an additional participant.

| Interview finding | Design response or proposed work | Evaluation evidence |
| --- | --- | --- |
| Both participants questioned whether some disputes were genuine contradictions | V2 uses a less categorical heading and optional claim assessments; finer comparator categories remain proposed | Track A: human-reviewed relation labels; Track B: recognition of misleading labels |
| The second participant initially interpreted suggested verification as completed verification | V2 foregrounds unverified status and explains the comparator's role | Ask what the system actually checked; separately observe source/test use |
| Both accounts report confidence rising, but only the first describes external checking | Keep confidence separate from supported decision quality | Primary decision-quality rubric; secondary confidence and observed evidence use |
| The first participant identified risky single-model assertions and a shared omission | Extend the offline reference inventory beyond disagreements; automatic detection remains proposed | Report consequential-claim coverage, including unique assertions and shared omissions |
| The first participant questioned whether shared-claim excerpts supported summaries | Preserve excerpt access; semantic support checking remains proposed | Human excerpt-support scoring, separate from literal quote matching |
| The second participant was unsure how to turn comparison into a decision and why judgments were recorded | V2 makes claim assessments optional and adds overall next-check/change-of-mind prompts | Overall decision quality, workflow comprehension, and task completion |

## Track A: offline comparator evaluation

### Reference set and review

Start with a feasible, explicitly exploratory set of 6–10 bounded tasks. This is a project planning range, not a validated benchmark size. Include actual examples from both interview domains only after resolving scope and checking authoritative sources. Keep a separate development set for prompt tuning; freeze the evaluation set before reporting results.

For each task, retain a fixed question, relevant context, dated source pack, original answers with stable response IDs, and a human-created inventory of consequential claims. Two reviewers independently annotate the inventory BEFORE seeing comparator output, then review emitted summaries separately for excerpt support. Record their original labels, agreement, adjudication, and any remaining ambiguity. Having reviewers see only emitted conflicts would prevent measuring omissions.

Use separate annotation dimensions rather than forcing everything into one category:

- Relationship: shared assertion, contradiction under the same conditions, different conditions/assumptions, additional compatible detail, different recommendation, or no determinate relationship.
- Coverage: which answer IDs state the claim, including single-answer assertions; separately mark important constraints absent from every answer.
- Source status: supported, contradicted, mixed/context-dependent, or insufficient evidence as of a stated date. Relationship labels do not determine factual truth.
- Excerpt support: fully supports the comparator summary, partially supports it, does not support it, or cannot determine.
- Consequence: task-specific impact on the decision, defined before evaluating model output.

Resolve broad formulations into comparable atomic claims. Keep ambiguous reference cases visible and report their count; do not silently score them as definitively right or wrong.

### Perturbation procedure

For each fixed task and each of two supported comparators, run all six answer-order permutations three times: 36 calls per three-answer task. If budget is limited, reduce repetitions in advance and label the result exploratory. Keep prompt, temperature and other inference settings fixed where supported; record the exact settings and any API defaults. Do not assume fixed settings make inference deterministic.

Shuffle list order while preserving stable source IDs. If an adapter must relabel displayed A/B/C positions, save the inverse mapping and normalize back to stable IDs before scoring. Never score order effects using unnormalized letters.

Record comparator model/inference profile ID, prompt version and prompt text/hash, input fixture/hash, permutation, repetition, timestamp, output, latency, usage where available, validation failures, retries, and final status. Evaluate the existing retry policy as deployed and retain failed attempts; do not report only successful outputs.

Compare each run against the human inventory and against other runs after semantic claim matching. Do not require identical wording. Predefine matching rules and have reviewers adjudicate ambiguous matches without seeing comparator identity where feasible.

### Report distinct outcomes

- Stability: how often the same normalized claims, relation labels, and source memberships recur on identical inputs and reordered inputs. Agreement between comparators is diagnostic, not ground truth.
- Correctness: precision and recall for relevant emitted relations, plus a relation-label confusion table against determinate human references. Report ambiguous cases separately.
- Support: exact-quote membership and semantic excerpt support as distinct checks. A verbatim quote can still fail to entail a summary.
- Coverage: consequential reference claims surfaced, unique assertions missed, and shared omissions missed. Report these separately from contradiction detection because the existing comparator was not designed to detect every class.
- Operational outcomes: validation failure/retry rates, latency, and usage/cost where available. Technical failures are not participant uncertainty.

Do not collapse these into a single reliability score or infer factual correctness from inter-comparator agreement. Group analysis by task; repetitions of one task are not independent tasks.

### Handoff to Track B

Select and freeze task fixtures using a documented rule rather than choosing the comparator's best run. For example, retain the first completed run under a prespecified model, order, and retry policy, preserving failures in the benchmark report. Keep both accurate and misleading analyses represented in the user study, with identical task content across interfaces. Record any deliberately constructed error as such and debrief it; do not present constructed errors as naturally observed model error rates.

## Conditions implemented

- Baseline: the same original model answers, without shared claims, disagreement cards, or comparator labels. This is a multi-model baseline, not a single-chatbot baseline.
- V1: the live interface used in the initial interviews, preserved in `src/components/LiveComparisonV1.tsx`. The only additions are the common final-response measurement form and a clarification about replay forms.
- V2: explicit comparator-role explanation, clearer unverified status, a less categorical differences heading, optional individual-claim assessments, clearer example labels, and an overall decision workflow with next-check and change-of-mind prompts.
- All conditions include the same final judgment, confidence, rationale, verification self-report, and evidence-notes fields. V2 adds decision-planning prompts.

V2 is an interface revision. It does not yet implement source retrieval, single-model assertion detection, shared-omission detection, new comparator categories, or semantic validation of quoted evidence. Existing generated labels can still be wrong. The optional V2 assessment can record an existing false-conflict/context response; it does not retrain or correct the comparator automatically.

The same backend pipeline runs in every condition, including baseline; baseline hides analysis rather than skipping its generation. Do not interpret latency or model-call cost differences as interface effects.

## Opening versions

- `/?version=baseline`
- `/?version=v1` (also the default)
- `/?version=v2`
- Add `&study=1` to hide the app navigation during a facilitated session.

The query parameter hides navigation; it is not access control or condition randomization. Reload when changing assigned conditions. Use the facilitator's assignment sheet; the app does not enforce assignment, model selection, task order, or timing.

## Phase 1: formative iteration

Report the two existing interviews as formative V1 sessions. They used different tasks and participant backgrounds and are not a controlled baseline comparison. Their repeated findings motivated V2: mislabeled differences, uncertainty about verification, and difficulty moving from comparison to a decision.

Pilot V2 with approximately 4–6 new participants to identify comprehension and workflow problems. This is a pragmatic planning range, not a statistical sample-size calculation. Include people able to inspect technical evidence and people less familiar with the task domain. Revise confusing language, then freeze the study build and fixtures before the comparative phase.

If returning participants help evaluate changes, identify them as returning; do not pool their results with first-exposure participants without accounting for prior exposure.

## Track B: comparative user-study pilot

For a small project, plan 12–18 participants as an exploratory repeated-measures pilot. A confirmatory sample requires a power analysis based on a prespecified primary outcome, meaningful effect size, variability, and analysis model; this range does not establish adequate power.

Each person uses all three conditions on three different, approximately matched tasks. Never reuse the same question for the same person across conditions. Rotate both condition order and task assignment. Start with these six condition orders and balance task mappings independently:

| Order group | First | Second | Third |
| --- | --- | --- | --- |
| 1 | Baseline | V1 | V2 |
| 2 | Baseline | V2 | V1 |
| 3 | V1 | Baseline | V2 |
| 4 | V1 | V2 | Baseline |
| 5 | V2 | Baseline | V1 |
| 6 | V2 | V1 | Baseline |

Randomly assign participants to the balanced schedule. With more participants/resources, between-subject assignment avoids cross-interface carryover but needs a separate sample-size plan. Counterbalancing reduces systematic order effects; it cannot eliminate learning.

## Control the AI output and evidence access

Generate a dated run for each task before the study. Review and freeze its answers and comparator output. Load the same task's run in every condition using saved-run replay; no new inference during measured trials. Thus interface assignment does not also assign different model answers. Retain the actual errors rather than improving only V2's content.

Use the same answer models, comparator, prompt, versions, and full source access for every condition. If studying model identity, treat that as a separate manipulation. Do not change the comparator only for V2 in this interface experiment.

Prepare a short source pack available identically in all conditions. Include primary documentation with dates and relevant passages. Participants may choose whether to inspect it. Record source access directly with consent or a facilitator observation sheet; opening a source is not proof of reading or using it.

Choose bounded, checkable tasks with an expert-reviewed answer rubric. For example, evaluate a specific performance claim under stated conditions rather than whether React is generally good. Pilot task difficulty and required reading. Include opportunities for a wrong majority, a useful minority claim, and a complementary detail mislabeled as contradiction across the task set; balance these opportunities across conditions. Document any intentionally seeded errors and debrief participants afterward.

If V2 later gets fetched sources unavailable in other conditions, name this as a separate evidence-access treatment. That study can assess the complete V2 package but cannot isolate the effect of visual design alone.

## Session procedure (approximately 45–60 minutes)

1. Obtain consent for recording, storage, and model data handling. Use study IDs; keep identifying information separately. Measure prior topic knowledge and AI experience. Give neutral instructions without telling participants which version is expected to perform better.
2. Give a short practice task outside the measured task set.
3. For each assigned task: collect initial judgment and confidence before showing any answers; start task timing; reveal the frozen run in the assigned interface; allow a fixed time budget and identical source access; collect final decision, confidence, rationale, and verification actions; end timing.
4. Ask neutral follow-ups: What influenced your decision? What has actually been checked? What remains uncertain? What would change your mind?
5. After all trials, ask comparative usability questions and debrief errors and limitations.

Saved-run exports carry the run creator's initial judgment/confidence, and the final-confidence form initially inherits that confidence value. Do not treat those as the participant's baseline. For the facilitated pilot, set the final-confidence slider to a common neutral starting value before the participant responds and record that procedure consistently; remove this inherited default in a future instrumentation update. Collect each participant's pre-answer measures separately and reconcile them with the exported trial record. Avoid revealing the creator's initial judgment as an anchor: the current interface does not display it in replay, but it is present in the exported JSON. A dedicated participant-trial backend is needed before unattended data collection.

For timed comparisons, use silent task completion and retrospective questions, or use the same think-aloud procedure throughout and acknowledge its effects. The existing interviews used think-aloud and should not be treated as comparable timed benchmarks.

## Outcomes and scoring

Primary pilot outcome: final decision/rationale quality, scored using a task-specific rubric established before collection. Example 0–4 rubric: incorrect or unsupported decision; plausible conclusion without relevant support; recognizes key condition but lacks support; supported conclusion with a relevant condition; supported conclusion with conditions and remaining uncertainty. Define task-specific anchors and avoid rewarding verbosity. Use two independent raters blinded to condition where possible, report agreement, and adjudicate disagreements.

Secondary outcomes:

- Whether an external source was actually inspected or a test performed (observed separately from self-report).
- Whether the decision cites a source passage/test result that supports the specific claim.
- Recognition of true contradiction versus complementary information or different conditions.
- Acceptance of incorrect advice and rejection of correct advice, where the task has established truth labels and participant initial judgment is known. Adapt formal appropriate-reliance measures only when the task design meets their assumptions; open-ended preferences do not directly supply those measures.
- Confidence change. For factual correctness judgments across enough items, assess confidence–accuracy alignment; three subjective decision-confidence sliders alone do not establish calibration.
- Time to a supported decision, unresolved outcomes/timeouts, ease of use, and comprehension of comparator/verification roles.

Prespecify a primary outcome. Describe paired within-person differences and uncertainty intervals; account for participant and task effects if fitting a model. Do not treat each claim or click as an independent participant. With a small pilot, emphasize descriptive results, failure cases, and thematic evidence rather than claims of significance. A bundled V2 can show package-level effects, not which individual UI change caused them.

## Separate uncertainty and outcome fields

Keep the following dimensions separate in reference annotations, facilitator records, and future software instrumentation. Several can apply simultaneously.

| Field | Suggested values | Meaning |
| --- | --- | --- |
| `claimRelation` | shared / contradiction / different_conditions / additional_detail / different_recommendation / indeterminate | How the assertions relate |
| `referenceEvidenceStatus` | supported / contradicted / context_dependent / insufficient_evidence / not_assessed | Human-reviewed source status |
| `comparatorAgreement` | agree / disagree / not_compared | Relationship between comparator outputs |
| `participantCertainty` | sure / unsure / not_recorded | Participant's own uncertainty, alongside numeric confidence |
| `participantDisposition` | choose_option / conditional_choice / defer / reject_options | What the participant decides to do |
| `verificationObserved` | none / source_inspected / test_performed / both / not_observed | Facilitator-observed action |
| `verificationSelfReport` | none / source / test / both / not_recorded | Participant's report, retained separately |

“Depends on context” is not the same as “no evidence”; comparator disagreement is not participant uncertainty. An inspected source may not support the decision. Keep free-text reasons and source passages for scoring rather than inferring quality from a checkbox.

## Current data collection limits

The common form downloads `divergeai-trial-<condition>-<run>.json`. It is not automatically saved to D1 and disappears on leaving unless downloaded. The file includes condition, run/model metadata, final response, verification self-report, and form/export timestamps. Its initial fields come from the saved run, not necessarily the current participant. It contains no participant ID, assignment record, source-click telemetry, or reliable total task duration. Individual claim assessments are separately saved through the existing backend and are not merged into this export.

Maintain a facilitator sheet with study ID, task ID, condition, order, participant pre-answer judgment/confidence, observed evidence actions, task start/end, and export filename. Reconcile exported run initial fields against participant pre-answer measures before analysis. Use anonymized study records and an agreed retention plan. Do not infer completed downloads from a button click. This build is suitable for facilitated pilots, not unattended automated experiments.

## Implementation status and next work

Implemented: version links, navigation hiding, saved-run replay, V2 interface changes, and download of common final-response fields. These support a facilitated pilot.

Specified here but NOT implemented: an offline permutation/repetition runner, second-comparator batch evaluation, human-annotation storage, automatic claim matching, the expanded outcome fields above, participant-specific pre-answer records, reliable trial timing, and observed source/test logging. Do not describe the deployed app as collecting these measures automatically. Use reviewer/facilitator records until the corresponding tooling exists.

Acceptance criteria for the next implementation pass:

1. The offline runner never regenerates answer fixtures, preserves source mappings, records errors/retries, and exports per-run metadata without credentials.
2. Human labels preserve independent reviewer judgments and adjudications; ambiguous cases remain distinguishable.
3. Participant trials have a study ID and task assignment separate from the saved inference run; each participant's pre-answer measures are captured before answer exposure.
4. Trial exports distinguish observed actions from self-report and carry the exact frozen answer/analysis version.
5. Analysis reports comparator quality and interface outcomes separately; it does not substitute confidence change for supported decision quality.

## Reporting the development story

Use: baseline definition → V1 design → two formative interviews → design rationale → V2 → offline comparator benchmark + controlled comparative pilot. Present historical interviews as design evidence and the new controlled comparison as outcome evidence. Do not present historical V1 participants and later V2 participants as equivalent experimental groups.

## Methodology references

- Budiu (2023), Between-Subjects vs. Within-Subjects Study Design: https://www.nngroup.com/articles/between-within-subjects/
- Schemmer et al. (2023), Appropriate Reliance on AI Advice: Conceptualization and the Effect of Explanations: https://arxiv.org/abs/2302.02187
- Vorvoreanu et al. (2025), Fostering appropriate reliance on GenAI: Lessons learned from early research: https://www.microsoft.com/en-us/research/wp-content/uploads/2025/03/Appropriate-Reliance-Lessons-Learned-Published-2025-3-3.pdf
