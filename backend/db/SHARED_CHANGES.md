# Approved changes outside the mobile schema

The guard (`guard.js`) refuses any migration that touches an object outside the `mobile` schema. A file may
only do so if it is listed here with who approved it, when and why. Expected entries: none before Phase E
(mobile in real contests, William's approval) and the optional guard triggers described in the plan.

| File | What it changes outside `mobile` | Why | Approval |
|---|---|---|---|
| (none yet) | | | |

Format for an approved row (the guard reads it):
`| \`0007_example.sql\` | trigger on public.game_sessions | ... | approved-by: William 2027-01-20 |`
