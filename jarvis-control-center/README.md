# JARVIS OS — Control Center

The Control Center is the interface of JARVIS OS, a single-user operations system. It brings task status, reminders, background jobs and briefing schedules into one operations dashboard. The synthetic demo shows those workflows without connecting a live account.

![Desktop overview showing tasks, reminders and recent jobs](docs/desktop.png)

[Public community source (MIT)](https://github.com/nexus001232/jarvis-os-community) · [Mobile overview](docs/mobile.png) · [Watch task creation and return to Overview](workflow.webm)

## Handling a save with an unknown outcome

During browser testing, the API saved a reminder but the success response was lost. The next read returned the first 20 reminders, so the new reminder could be missing from the list even though it existed. A stale task read caused the same problem. Leaving the editor open let the operator submit the same work twice.

The dashboard now closes the editor after an ambiguous creation response, refreshes the view and shows “Save outcome uncertain.” A clear validation rejection keeps the form open for correction. A sign-out event clears the session view in other open tabs, and demo labeling follows the session so a failed health request cannot erase it.

```mermaid
flowchart LR
    A[Next.js dashboard] --> B[Same-origin route gateway]
    B --> C[Authenticated Python API]
    C --> D[Task and job services]
    D --> E[In-memory demo fixture]
```

## Verification

The original private Control Center candidate passed 116 Python tests, five frontend unit tests, and 12 Chrome scenarios. The separately verified public [community release](https://github.com/nexus001232/jarvis-os-community/commit/1962a9d2334acacb1ac0604ddd538ae3831caf55) exports a smaller test scope: 54 Python tests (46 without optional dependencies), five frontend unit tests, and 12 Chrome scenarios. An independent Chrome pass dropped real fixture success responses, injected a stale read and returned a health 503. It observed one saved record in the capped reminder and stale task cases, demo labeling in all five views, successful correction after a 400, and sign-out across both tabs.

This case study covers a synthetic loopback demo. API-level idempotency, live PostgreSQL behavior and Telegram delivery were outside the verified scope. The demo sends no messages.

**Engineering takeaway** — Hardened a Next.js operations dashboard against blind retries after ambiguous saves and verified the capped-list and cross-tab session cases in Chrome.
