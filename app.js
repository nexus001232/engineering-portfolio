"use strict";

(() => {
  const INCIDENTS = {
    "INC-01": {
      title: "Service fail-closed without password hash and read-only SQLite mount failure",
      ref: "KB-01 · Disposable Docker run",
      steps: {
        failure: {
          status: "HTTP 503 / 500",
          summary: "Failure A starts the container without HELPDESK_PASSWORD_HASH (fails closed with 503). Failure B mounts /data read-only (:ro), so reads succeed while writes fail.",
          command: "GET / -> 503 Operator access is not configured.\nGET /healthz -> 503\nPOST /tickets/new (/data:ro) -> 500\nsqlite3.OperationalError: attempt to write a readonly database",
          detail: "Both failure modes prevent silent misconfiguration: auth never opens without a password hash, and read-only storage surfaces immediately in server logs.",
        },
        diagnose: {
          status: "Inspect Mount & Env",
          summary: "Check environment presence without echoing secrets, probe Basic-Auth-protected /healthz, and verify container mount writability.",
          command: "docker exec <container> /bin/sh -c 'test -n \"$HELPDESK_PASSWORD_HASH\" && echo \"hash=set\" || echo \"hash=missing\"'\ncurl -i -u operator http://127.0.0.1:5198/healthz\ndocker inspect --format '{{range .Mounts}}{{.Destination}} rw={{.RW}} {{end}}' <container>",
          detail: "Observed root causes: HELPDESK_PASSWORD_HASH unset in Failure A; /data mounted rw=false for container UID 10001 in Failure B.",
        },
        remediate: {
          status: "HTTP 200 / 303",
          summary: "Supply HELPDESK_PASSWORD_HASH via environment, mount /data read-write (:rw) owned by UID 10001, and restart cleanly.",
          command: "GET /healthz -> 200 {\"database\":\"reachable\",\"status\":\"ok\",\"tickets\":0}\nPOST /tickets/new -> 303 Location: /tickets/1\nGET /tickets/1 -> 200\nGET /healthz -> 200 {\"database\":\"reachable\",\"status\":\"ok\",\"tickets\":1}",
          detail: "Verified recovery in real disposable Docker execution (INC-01 passed).",
        },
        customer: {
          status: "Customer Resolution Note",
          summary: "Plain-language update drafted for service-desk stakeholders in KB-01.",
          command: "No commands required on the customer side.",
          detail: "We identified two configuration issues during service startup: operator sign-in protection was not yet initialized, and the ticket storage volume was mounted in read-only mode. We restored the sign-in configuration, switched the storage volume to writable access, and restarted the service. Ticket viewing and new ticket creation are verified and operating normally.",
        },
      },
    },
    "INC-02": {
      title: "Webhook intake misconfiguration, signature rejection, validation, and idempotent replay",
      ref: "KB-02 · HMAC-SHA256 + webhook_deliveries",
      steps: {
        failure: {
          status: "HTTP 503 / 401 / 422",
          summary: "Automated intake rejects unconfigured secrets, invalid signatures, and invalid ticket payloads before touching the tickets table.",
          command: "Missing HELPDESK_WEBHOOK_SECRET -> 503 {\"error\":\"Webhook intake is not configured.\"}\nInvalid X-Helpdesk-Signature -> 401 {\"error\":\"Invalid or missing webhook signature.\"}\nInvalid category + blank title -> 422 {\"fields\":{\"category\":\"Choose a category.\",\"title\":\"Enter the title.\"}}",
          detail: "Fail-closed gates ensure spoofed or malformed payloads cannot create partial records.",
        },
        diagnose: {
          status: "Verify HMAC & Ledger",
          summary: "Recompute HMAC-SHA256 over the exact raw UTF-8 request bytes and check SQLite table counts.",
          command: "sig = hmac.new(os.environ[\"HELPDESK_WEBHOOK_SECRET\"].encode(), raw_body, hashlib.sha256).hexdigest()\n# Header: X-Helpdesk-Signature: sha256=<hex>\nsqlite3 \"$HELPDESK_DATABASE\" \"SELECT COUNT(*) FROM tickets; SELECT COUNT(*) FROM webhook_deliveries;\"",
          detail: "Idempotency ledger stores (delivery_id, ticket_id, payload_sha256) inside a BEGIN IMMEDIATE transaction. Reusing an ID with a different body returns HTTP 409.",
        },
        remediate: {
          status: "HTTP 201 / 200 Replay",
          summary: "Set HELPDESK_WEBHOOK_SECRET, sign exact raw JSON bytes, map valid fields, and preserve X-Delivery-Id across retries.",
          command: "1st POST /api/webhooks/intake -> 201 {\"replayed\":false,\"ticket_id\":1}\nRetry POST (same X-Delivery-Id) -> 200 {\"replayed\":true,\"ticket_id\":1}\nSQLite check: tickets=1, webhook_deliveries=1",
          detail: "Verified zero duplicate tickets created on network retry (INC-02 passed).",
        },
        customer: {
          status: "Customer Resolution Note",
          summary: "Plain-language update drafted for integration owners in KB-02.",
          command: "Action for sender: retain X-Delivery-Id on retries of the same payload.",
          detail: "Automated ticket intake was rejecting incoming alerts due to a missing webhook secret, a mismatched request signature, and an unsupported category value in the payload. After configuring the signing secret, aligning the signature header, and mapping the category field to a supported value, new alerts create tickets reliably. Retried deliveries are automatically deduplicated so duplicate tickets are not created.",
        },
      },
    },
    "INC-03": {
      title: "SQLite write lock contention, optimistic concurrency 409, and backup/restore recovery",
      ref: "KB-03 · BEGIN IMMEDIATE + PRAGMA integrity_check",
      steps: {
        failure: {
          status: "HTTP 500 / 409",
          summary: "An external write lock combined with a 50 ms busy timeout fails saves immediately. Separately, a stale version=1 edit collides with version=2.",
          command: "POST /tickets/new (busy_timeout=50ms) -> 500\nsqlite3.OperationalError: database is locked\nConcurrent update -> 303 (version bumped to 2)\nStale edit (version=1) -> 409 Conflict",
          detail: "Lock failures surface cleanly instead of silently dropping writes, and version checks block lost updates.",
        },
        diagnose: {
          status: "Check Lock & Integrity",
          summary: "Identify the external transaction holding the SQLite write lock and verify database integrity before recovery.",
          command: "sqlite3 \"$HELPDESK_DATABASE\" \"PRAGMA integrity_check;\"\n# Verify HELPDESK_DB_BUSY_TIMEOUT_MS (was 50; default 5000)",
          detail: "Confirmed primary integrity check remained ok while external BEGIN IMMEDIATE held the write lock.",
        },
        remediate: {
          status: "HTTP 303 · version=3",
          summary: "Release the lock, capture and verify an online SQLite backup, restore HELPDESK_DB_BUSY_TIMEOUT_MS=5000, and resubmit against version=2.",
          command: "primary_integrity_check = ok (tickets=1)\nrestored_integrity_check = ok (tickets=1)\nbusy_timeout_ms = 5000\nFresh edit (version=2) -> 303 (status=Resolved, version=3)",
          detail: "Verified both database integrity and safe optimistic concurrency resolution (INC-03 passed).",
        },
        customer: {
          status: "Customer Resolution Note",
          summary: "Plain-language update drafted for support operators in KB-03.",
          command: "If HTTP 409 appears, reload the ticket detail page to pick up the latest version.",
          detail: "Temporary ticket save errors were caused by a stuck background database write lock combined with a too-short wait timeout. We cleared the lock, confirmed the database passed integrity checks and backup verification, and restored the standard wait timeout. Separate edit-conflict warnings occurred when two updates touched the same ticket at once; reloading the ticket and saving again now works normally without losing prior updates.",
        },
      },
    },
  };

  let activeIncident = "INC-01";
  let activeStep = "failure";

  const hdStatus = document.getElementById("hd-status");
  const hdRef = document.getElementById("hd-ref");
  const hdTitle = document.getElementById("hd-title");
  const hdSummary = document.getElementById("hd-summary");
  const hdCommand = document.getElementById("hd-command");
  const hdDetail = document.getElementById("hd-detail");

  function renderHelpdesk() {
    const inc = INCIDENTS[activeIncident];
    const step = inc.steps[activeStep];
    hdStatus.textContent = step.status;
    hdRef.textContent = inc.ref;
    hdTitle.textContent = inc.title;
    hdSummary.textContent = step.summary;
    hdCommand.textContent = step.command;
    hdDetail.textContent = step.detail;
  }

  document.querySelectorAll("[data-hd-incident]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeIncident = btn.getAttribute("data-hd-incident");
      document.querySelectorAll("[data-hd-incident]").forEach((el) => {
        const selected = el === btn;
        el.classList.toggle("is-active", selected);
        el.setAttribute("aria-pressed", String(selected));
      });
      renderHelpdesk();
    });
  });

  document.querySelectorAll("[data-hd-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeStep = btn.getAttribute("data-hd-step");
      document.querySelectorAll("[data-hd-step]").forEach((el) => {
        el.classList.toggle("is-active", el === btn);
        el.setAttribute("aria-pressed", String(el === btn));
      });
      renderHelpdesk();
    });
  });

  renderHelpdesk();

  // --- Mission Control Sandbox ---
  const mcOutcome = document.getElementById("mc-outcome");
  const mcSessionState = document.getElementById("mc-session-state");
  const mcEditorState = document.getElementById("mc-editor-state");
  const mcPanelAMsg = document.getElementById("mc-panel-a-msg");
  const mcModeBanner = document.getElementById("mc-mode-banner");
  const mcExecRows = document.getElementById("mc-exec-rows");
  const mcReconcileMsg = document.getElementById("mc-reconcile-msg");

  let mcSignedIn = true;
  let mcMode = "simulated";

  const EXEC_DATA = {
    simulated: {
      banner: "Simulated execution records · Fictional data · Live dispatch disabled",
      rows: [
        { task: "SIM-101 · Run offline smoke suite", mode: "Simulated", status: "Returned", detail: "Pending review · Verified" },
        { task: "SIM-102 · Update KB index notes", mode: "Simulated", status: "Accepted", detail: "Approved · Verified" },
        { task: "SIM-103 · Malformed receipt payload", mode: "Simulated", status: "Blocked", detail: "Blocked · Integrity mismatch" },
      ],
    },
    actual: {
      banner: "Sanitized audit example · Read-only · Live dispatch disabled (operator trust anchor required)",
      rows: [
        { task: "HIST-01 · Offline context contract check", mode: "Actual", status: "Historical", detail: "historical_ineligible · artifact_verified: true" },
        { task: "ENV · live_dispatch_enabled", mode: "Policy", status: "false", detail: "trust_anchor_present: false" },
      ],
    },
  };

  function setMsg(el, text, variant) {
    el.textContent = text;
    el.className = variant ? `sim-msg is-${variant}` : "sim-msg";
  }

  function renderMcExecutions() {
    const dataset = EXEC_DATA[mcMode];
    mcModeBanner.textContent = dataset.banner;
    mcExecRows.replaceChildren();
    dataset.rows.forEach((row) => {
      const tr = document.createElement("tr");
      [row.task, row.mode, row.status, row.detail].forEach((val) => {
        const td = document.createElement("td");
        td.textContent = val;
        tr.appendChild(td);
      });
      mcExecRows.appendChild(tr);
    });
  }

  document.getElementById("mc-submit-task").addEventListener("click", () => {
    if (!mcSignedIn) {
      setMsg(mcPanelAMsg, "401 Unauthorized · Session was cleared by Tab B logout. Sign back in first.", "danger");
      return;
    }
    const outcome = mcOutcome.value;
    if (outcome === "201") {
      mcEditorState.textContent = "Closed · Saved";
      setMsg(mcPanelAMsg, "201 Created · Task persisted and refreshed in the task list.", "");
    } else if (outcome === "500") {
      mcEditorState.textContent = "Closed (prevents blind retry)";
      setMsg(mcPanelAMsg, "Save outcome uncertain — check the task list before retrying.", "warn");
    } else {
      mcEditorState.textContent = "Open (preserves user draft)";
      setMsg(mcPanelAMsg, "400 Validation Error · Title is required. Fix input and resubmit.", "danger");
    }
  });

  document.getElementById("mc-signout-b").addEventListener("click", () => {
    mcSignedIn = false;
    mcSessionState.textContent = "Cleared via BroadcastChannel";
    mcEditorState.textContent = "Closed · Draft purged";
    setMsg(mcPanelAMsg, "Tab B broadcast logout on jarvis-session. Tab A cleared stale state immediately.", "warn");
  });

  document.getElementById("mc-signin-reset").addEventListener("click", () => {
    mcSignedIn = true;
    mcSessionState.textContent = "Active";
    mcEditorState.textContent = "Open · Draft ready";
    setMsg(mcPanelAMsg, "Signed back in. Ready to test simulated task saves.", "");
  });

  document.querySelectorAll("[data-mc-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mcMode = btn.getAttribute("data-mc-mode");
      document.querySelectorAll("[data-mc-mode]").forEach((el) => {
        const selected = el === btn;
        el.classList.toggle("is-active", selected);
        el.setAttribute("aria-pressed", String(selected));
      });
      renderMcExecutions();
    });
  });

  document.getElementById("mc-reconcile").addEventListener("click", () => {
    setMsg(
      mcReconcileMsg,
      "--reconcile result: no matching child thread found for reservation -> status=Failed, delivery_problem=no_child_created. Zero duplicate threads spawned.",
      "warn"
    );
  });

  renderMcExecutions();

  // --- Enquiry Recovery Two-Device Sandbox ---
  const enqStatus = document.getElementById("enq-status");
  const enqDevAVer = document.getElementById("enq-dev-a-ver");
  const enqDevBVer = document.getElementById("enq-dev-b-ver");
  const enqDevAList = document.getElementById("enq-dev-a-list");
  const enqDevBList = document.getElementById("enq-dev-b-list");
  const enqBFlag = document.getElementById("enq-b-flag");

  let serverVersion = 0;
  let serverRows = [];
  let devA = { version: 0, rows: [] };
  let devB = { version: 0, rows: [] };
  let freeSlots = ["09:00", "14:00"];
  let pendingRetryReqId = null;

  function cloneRows(rows) {
    return rows.map((r) => ({ ...r }));
  }

  function renderQueueList(target, rows) {
    target.replaceChildren();
    if (!rows.length) {
      const li = document.createElement("li");
      li.textContent = "Queue empty.";
      target.appendChild(li);
      return;
    }
    rows.forEach((r) => {
      const li = document.createElement("li");
      const slotText = r.slot ? `Slot ${r.slot}` : "Slot released (human review)";
      li.textContent = `${r.name} (${r.email}) · ${r.urgency.toUpperCase()} · Owner: ${r.owner} · v${r.version} · ${slotText} · req:${r.requestId}`;
      target.appendChild(li);
    });
  }

  function renderEnquiry() {
    enqDevAVer.textContent = String(devA.version);
    enqDevBVer.textContent = String(devB.version);
    renderQueueList(enqDevAList, devA.rows);
    renderQueueList(enqDevBList, devB.rows);
    const stale = devB.version < serverVersion;
    enqBFlag.textContent = stale
      ? `Unsynced updates on server (server v${serverVersion} > local v${devB.version}). Click Sync Device B.`
      : "In sync with simulated server.";
    enqBFlag.classList.toggle("is-stale", stale);
  }

  function resetEnquiry() {
    serverVersion = 0;
    serverRows = [];
    devA = { version: 0, rows: [] };
    devB = { version: 0, rows: [] };
    freeSlots = ["09:00", "14:00"];
    pendingRetryReqId = null;
    setMsg(enqStatus, "Simulated server empty · 2 mock booking slots available (09:00, 14:00).", "");
    renderEnquiry();
  }

  document.getElementById("enq-submit-a").addEventListener("click", () => {
    const email = "river.finch@demo.test";
    if (serverRows.some((r) => r.email === email)) {
      setMsg(enqStatus, "409 Duplicate · Normalized email river.finch@demo.test already exists. Try Urgent Duplicate or Reset Sandbox.", "warn");
      return;
    }
    const slot = freeSlots.shift() || null;
    serverVersion += 1;
    serverRows.push({
      id: 1,
      name: "River Finch",
      email,
      urgency: "standard",
      owner: "Unassigned",
      version: 1,
      slot,
      requestId: "req-a101",
    });
    devA = { version: serverVersion, rows: cloneRows(serverRows) };
    setMsg(enqStatus, "201 Created on Device A (req-a101) · Server now v" + serverVersion + ". Device B has not synced yet.", "");
    renderEnquiry();
  });

  document.getElementById("enq-sync-b").addEventListener("click", () => {
    devB = { version: serverVersion, rows: cloneRows(serverRows) };
    setMsg(enqStatus, "Device B refreshed from simulated SQLite server (v" + serverVersion + ").", "");
    renderEnquiry();
  });

  document.getElementById("enq-dropped-retry").addEventListener("click", () => {
    const retryId = "req-drop-204";
    if (!pendingRetryReqId) {
      pendingRetryReqId = retryId;
      if (!serverRows.some((r) => r.requestId === retryId)) {
        const slot = freeSlots.shift() || null;
        serverVersion += 1;
        serverRows.push({
          id: serverRows.length + 1,
          name: "Indigo Reed",
          email: "indigo.reed@demo.test",
          urgency: "standard",
          owner: "Unassigned",
          version: 1,
          slot,
          requestId: retryId,
        });
      }
      setMsg(
        enqStatus,
        "Attempt 1 committed row on server (" + retryId + ") but HTTP 201 dropped in transit. Click 'Dropped 201 + Retry' again to replay safely.",
        "warn"
      );
      renderEnquiry();
      return;
    }
    devA = { version: serverVersion, rows: cloneRows(serverRows) };
    pendingRetryReqId = null;
    setMsg(
      enqStatus,
      "200 OK · replayed: true (exact client_request_id " + retryId + " matched). Zero duplicate row created (total rows: " + serverRows.length + ").",
      ""
    );
    renderEnquiry();
  });

  document.getElementById("enq-urgent-dup").addEventListener("click", () => {
    const target = serverRows.find((r) => r.email === "river.finch@demo.test");
    if (!target) {
      setMsg(enqStatus, "Submit on Device A first so there is an existing River Finch record to escalate.", "warn");
      return;
    }
    if (target.slot) {
      freeSlots.push(target.slot);
      target.slot = null;
    }
    target.urgency = "urgent";
    target.version += 1;
    serverVersion += 1;
    devA = { version: serverVersion, rows: cloneRows(serverRows) };
    setMsg(
      enqStatus,
      "Urgent duplicate matched RIVER.FINCH@demo.test · Escalated in place, preserved owner '" + target.owner + "', freed slot. Free slots: " + freeSlots.length + ".",
      ""
    );
    renderEnquiry();
  });

  document.getElementById("enq-compete").addEventListener("click", () => {
    const target = serverRows.find((r) => r.email === "river.finch@demo.test");
    if (!target) {
      setMsg(enqStatus, "Submit on Device A first before testing competing handoffs.", "warn");
      return;
    }
    const staleExpected = target.version;
    target.owner = "Alex";
    target.version += 1;
    serverVersion += 1;
    devA = { version: serverVersion, rows: cloneRows(serverRows) };
    setMsg(
      enqStatus,
      "Device A assigned Alex (200 OK, v" + target.version + "). Device B sent stale expected_version=" + staleExpected + " -> 409 Conflict! Owner Alex preserved; click Sync Device B.",
      "danger"
    );
    renderEnquiry();
  });

  document.getElementById("enq-reset").addEventListener("click", resetEnquiry);

  resetEnquiry();
})();
