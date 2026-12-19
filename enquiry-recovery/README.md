# Enquiry Recovery

A contractor callback queue that records fictional enquiries, routes urgent work to human review and lets an operator hand callbacks from one person to another. The recording shows an enquiry assigned to Alex and handed off to Sam.

![Desktop enquiry form and callback queue showing the owner](docs/desktop.png)

[Mobile queue](docs/mobile.png) · [Watch the callback handoff](workflow.webm)

## Preventing lost submissions across tabs

Two tabs could each read the same queue, append a different enquiry and report success. The last write replaced the first. The revised queue validates and updates its snapshot in a single IndexedDB read-write transaction and reports success after commit. BroadcastChannel tells sibling tabs to refresh.

Duplicate detection normalizes the email and request text. When a repeat arrives marked urgent, the transaction moves the original enquiry to human review, preserves its callback owner and frees the simulated appointment. Corrupt data blocks edits until an explicit reset.

```mermaid
flowchart LR
    A[Enquiry form] --> B[Validate and normalize]
    B --> C[IndexedDB transaction]
    C --> D[Callback queue]
    C --> E[BroadcastChannel]
    E --> F[Sibling tab refresh]
```

## Verification

Chrome retained all 20 distinct enquiries across 10 competing pairs and passed deduplication, slot capacity, urgent routing and callback handoff checks. A focused independent review at 390 × 844 confirmed that an urgent repeat kept one record, retained Sam as owner and freed the slot. It also confirmed reset clears the legacy queue and the draft in the other tab.

The prototype coordinates tabs in one browser profile on the same origin. Owners are labels. Appointments and replies are simulated. Authentication, shared storage, cross-device coordination and calendar or messaging integration are outside the demo.

**Engineering takeaway** — Fixed a browser-local lost-update race with transactional IndexedDB writes and verified 20 out of 20 competing submissions in Chrome.
