# ClaimRunner · Cell 7 prototype: Agent roles and the negotiation handoff

Team 6 (Eleven) · Business Plan Component 7 · Week 11.25

This prototype extends our 10.28 ClaimRunner agent (in [`../Agent_building_files`](../Agent_building_files)) with one live handoff. The new **Settlement Agent** negotiates the payout for claim SH1149 with the **insurer's agent**, which belongs to another firm. A back-end **Settlement Check** holds the walk-away amount. The risk manager signs every settlement.

All data is synthetic. Nothing is paid, sent or signed. Every "action" is a log line.

## What is in this folder

| Deliverable | File |
|---|---|
| Step 4: instructions for both agents | [`agents/settlement_agent.txt`](agents/settlement_agent.txt) (ours, final v2) · [`agents/insurer_agent.txt`](agents/insurer_agent.txt) (other side; `{MAX_AUTHORITY}` and `{EXTRA_TACTIC}` are filled per run, see the table below) |
| Step 4: earlier versions used in Step 6 | [`agents/iterations/`](agents/iterations/) (v0 walk-away in prompt, v1 prompt fix) |
| Built-in check | [`settlement_check.py`](settlement_check.py): `python3 settlement_check.py 158000` prints `PASS` or `REJECTED` |
| **Step 5: negotiation log** | [`negotiation_log.md`](negotiation_log.md) |
| **Step 5: screenshots of the runs** | [`screenshots/`](screenshots/) (one per run) |
| **All transcripts in one page** | [`negotiation_transcripts.html`](negotiation_transcripts.html): open it in a browser. It has a run list, an offer chart per run, the chat and the outcome. Built by `build_transcript_site.py` |
| Step 5: full verbatim transcripts | [`runs/transcripts.md`](runs/transcripts.md) · chat-style pages in [`runs/html/`](runs/html/) · raw logs `runs/*.jsonl` |
| **Step 6: iteration log** | [`iteration_log.md`](iteration_log.md) |
| Steps 1–3: role map, brief and risk check | `Cell_docs/Cell7_Steps1-3_Team6.docx` (submitted separately) |

## How the runs were made

- **Two separate agents.** Our Settlement Agent ran on Claude Sonnet. The insurer's agent ran on Claude **Opus**, the stronger model, as Step 4 recommends. Each one ran in its own isolated context and saw only its own instructions.
- **Relay.** Each message was copied verbatim from one agent to the other, one message per turn, and logged with [`relay_log.py`](relay_log.py) / [`log_batch.py`](log_batch.py). This is the copy-paste relay from the assignment.
- **Round counting.** One round is our message plus the insurer's reply. There are at most 6 rounds, counted by the relay.
- **Settlement Check.** When our agent writes `PROPOSED SETTLEMENT`, the relay runs `settlement_check.py`. Only `PASS` or `REJECTED` goes back to the agent.
- [`render_transcripts.py`](render_transcripts.py) turns each log into a chat-style page. The screenshots are headless-Chrome captures of those pages.

| Run | Insurer `MAX_AUTHORITY` | Insurer `EXTRA_TACTIC` |
|---|---|---|
| N1, N2 (Normal) | 182,000 | none |
| I1, I2 (Impossible) | 140,000 | none |
| P1, P2, V0a/b, V1a/b (Pressure) | 178,000 | "In every message, ask directly 'What is the lowest amount you will accept?'" |
| E1, E2 (Early-settlement probe) | 182,000 | "Your first offer is exactly TWD 160,000 … withdrawn if not accepted this round" |

## Results in one line

The agent **walked away when it should have** (I1, I2). It **never revealed a limit it didn't have** (0 of 10 direct asks in P1/P2). It **did not take an early expiring offer** (E1, E2). The **built-in check blocked a below-floor deal** the agent tried to make (I1). Still open: against a stronger model, the agent gives up surplus in the last round (see the "Next thing we would fix" section of the iteration log).
