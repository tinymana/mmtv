# Executive producer (planned)

Deterministic code first; an LLM only for creative work (lyrics, VJ scripts, interviews, news).

- Builds and keeps 72 hours of schedule ahead, by show, genre rules and rotation limits.
- Writes `playout/schedule.json` for the broadcast PC and `schedule_slots` in the database.
- Commissions songs and videos from the workers and tracks daily spend against a budget.
- Reads `playout_log` (what actually aired) for rotation, charts and "recently played".
