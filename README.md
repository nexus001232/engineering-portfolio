# Engineering portfolio

I build and test practical software for personal operations, technical support and small-business workflows.

## Projects

| Project | What it demonstrates | Evidence |
| --- | --- | --- |
| [JARVIS OS — Control Center](jarvis-control-center/README.md) | Task and reminder workflows, authenticated sessions and recovery from uncertain writes | [Community source](https://github.com/nexus001232/jarvis-os-community) · [Desktop](jarvis-control-center/docs/desktop.png) · [Mobile](jarvis-control-center/docs/mobile.png) · [Recording](jarvis-control-center/workflow.webm) |
| [Helpdesk Ticketing System](https://github.com/nexus001232/helpdesk-ticketing-system) | Flask and SQLite, ticket lifecycle, validation and operator authentication | [Source and setup](https://github.com/nexus001232/helpdesk-ticketing-system) · [Desktop](https://github.com/nexus001232/helpdesk-ticketing-system/blob/main/docs/ticket-queue.png) |
| [Enquiry Recovery](enquiry-recovery/README.md) | Transactional browser storage, duplicate handling and callback ownership | [Desktop](enquiry-recovery/docs/desktop.png) · [Mobile](enquiry-recovery/docs/mobile.png) · [Recording](enquiry-recovery/workflow.webm) |

## Engineering focus

- **Reliability:** reproduce failure modes, fix the cause and verify the affected behavior.
- **Security and privacy:** keep personal data, credentials and live integrations outside public demonstrations.
- **Reproducibility:** document implementation decisions, test scope and known limits alongside demonstrations.

Helpdesk and the sanitized JARVIS OS Community synthetic Control Center release are public source repositories (MIT). The private JARVIS OS repository and Enquiry Recovery remain private; demonstrations use fictional data and run locally or as recordings, not as public hosted services.

## Interactive portfolio

[The static site](index.html) illustrates incident recovery, uncertain writes and conflicting assignments with fictional data. The linked projects and recordings cover public releases. The simulations also illustrate local prototypes. Project test counts come from the reviewed demo and are separate from this site's CI.

See [verification, deployment and rollback](RELEASE.md) and the [public file manifest](public.sha256).
