/*
 * BugBoard page object. The demo app, the report editor and the site actions share
 * this one module, so the assistant and the page follow one set of rules.
 *
 * The capture is deterministic: the page records only events on an allowlist, in one
 * fixed shape, while a capture is running. The model never decides what is recorded.
 * Input values are masked at capture time; raw values never enter the event buffer.
 * The buffer lives in memory only. Nothing here sends data anywhere.
 */

const APP_BUILD = "demo-staging 1.4.2 (build 8841)";

/**
 * Event types the recorder accepts. Everything else is dropped.
 */
const ALLOWLISTED_EVENTS = new Set([
  "page_view",
  "click",
  "input_change",
  "form_submit",
  "navigation",
  "api_call",
  "console_error",
  "toast",
]);

/**
 * Field names whose values are never recorded, in any input.
 */
const SECRET_FIELDS = new Set(["password", "new-password", "confirm-password", "token", "secret"]);

/** Longest value kept for any non-masked field. */
const MAX_VALUE_LENGTH = 120;

/** The report can hold at most this many events, oldest first. */
const MAX_BUFFER = 400;

function isoNow() {
  return new Date().toISOString();
}

function maskValue(fieldName, rawValue) {
  const name = String(fieldName || "").toLowerCase();
  if (SECRET_FIELDS.has(name) || name.includes("password") || name.includes("secret") || name.includes("token")) {
    return { masked: true, value: "[masked at capture]" };
  }
  const text = String(rawValue ?? "");
  if (!text) {
    return { masked: false, value: "" };
  }
  if (/\b\d{12,19}\b/.test(text.replace(/\s+/g, ""))) {
    return { masked: true, value: "[masked: card-like number]" };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
    return { masked: true, value: "[masked: email]" };
  }
  const clipped = text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
  return { masked: false, value: clipped };
}

/**
 * The single page object. window.BugBoard holds it after load.
 */
export class BugBoard {
  constructor() {
    this.capturing = false;
    this.events = [];
    this.maskedCount = 0;
    this.startedAt = null;
    this.stoppedAt = null;
    this.report = null;
    this.listeners = new Set();
    this.version = 1;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    this.version += 1;
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // A broken subscriber never breaks the recorder.
      }
    }
  }

  getState() {
    return {
      app: {
        name: "BugBoard Task Tracker",
        build: APP_BUILD,
        scenario: "invoice-total-miscalculation",
        today: isoNow(),
      },
      capturing: this.capturing,
      eventCount: this.events.length,
      maskedCount: this.maskedCount,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
      report: this.report ? JSON.parse(JSON.stringify(this.report)) : null,
      latest: this.events.length ? this.events[this.events.length - 1] : null,
    };
  }

  catalogIds() {
    return ["start_capture", "stop_capture", "clear_capture", "add_task", "update_task_status", "open_invoice"];
  }

  /**
   * Record one allowlisted event. Called by the demo app's own handlers only.
   *
   * :param type: One of ALLOWLISTED_EVENTS.
   * :param detail: Plain JSON detail; values are masked here at capture time.
   */
  record(type, detail) {
    if (!this.capturing || !ALLOWLISTED_EVENTS.has(type)) {
      return null;
    }
    const maskedDetail = {};
    let masked = 0;
    for (const [key, raw] of Object.entries(detail || {})) {
      const { masked: isMasked, value } = maskValue(key, raw);
      if (isMasked) {
        masked += 1;
      }
      maskedDetail[key] = value;
    }
    const event = {
      seq: this.events.length + 1,
      type,
      at: isoNow(),
      detail: maskedDetail,
    };
    if (this.events.length >= MAX_BUFFER) {
      this.events.shift();
    }
    this.events.push(event);
    this.maskedCount += masked;
    this.emit();
    return event;
  }

  startCapture() {
    if (this.capturing) {
      return { ok: false, reason: "A capture is already running." };
    }
    this.capturing = true;
    this.events = [];
    this.maskedCount = 0;
    this.report = null;
    this.startedAt = isoNow();
    this.stoppedAt = null;
    this.record("page_view", { page: "BugBoard Task Tracker", build: APP_BUILD });
    this.emit();
    return { ok: true };
  }

  stopCapture() {
    if (!this.capturing) {
      return { ok: false, reason: "No capture is running." };
    }
    this.capturing = false;
    this.stoppedAt = isoNow();
    this.emit();
    return { ok: true, eventCount: this.events.length };
  }

  clearCapture() {
    this.capturing = false;
    this.events = [];
    this.maskedCount = 0;
    this.startedAt = null;
    this.stoppedAt = null;
    this.report = null;
    this.emit();
    return { ok: true };
  }

  /**
   * Read-only summary of what the capture shows. Used by evidence_reader via site actions.
   */
  captureSummary() {
    if (!this.events.length) {
      return {
        ok: true,
        empty: true,
        capturing: this.capturing,
        reason: "The capture buffer is empty. Start a capture and reproduce the bug first.",
      };
    }
    const byType = {};
    for (const event of this.events) {
      byType[event.type] = (byType[event.type] || 0) + 1;
    }
    const api = this.events.filter((event) => event.type === "api_call");
    const errors = this.events.filter((event) => event.type === "console_error");
    const submits = this.events.filter((event) => event.type === "form_submit");
    return {
      ok: true,
      empty: false,
      capturing: this.capturing,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
      eventCount: this.events.length,
      maskedCount: this.maskedCount,
      countsByType: byType,
      timeline: this.events.map((event) => `${event.at} ${event.type} ${JSON.stringify(event.detail)}`),
      apiCalls: api.map((event) => `${event.at} ${JSON.stringify(event.detail)}`),
      consoleErrors: errors.map((event) => `${event.at} ${JSON.stringify(event.detail)}`),
      formSubmits: submits.map((event) => `${event.at} ${JSON.stringify(event.detail)}`),
    };
  }

  /**
   * Merge the reviewed draft into the report. Agent writes update draft fields only.
   */
  saveReport(fields) {
    const allowed = ["expectedBehavior", "actualBehavior", "reproSteps", "appContext", "selectedEvidence", "hypotheses", "missingQuestions", "summary"];
    const clean = {};
    for (const key of allowed) {
      if (Object.hasOwn(fields || {}, key)) {
        clean[key] = fields[key];
      }
    }
    if (this.report === null) {
      this.report = {
        capturedFacts: [],
        visitorAnswers: {},
        agentHypotheses: [],
        maskedNotice: "",
        draft: {},
        reviewed: false,
      };
    }
    this.report.draft = { ...this.report.draft, ...clean };
    this.report.reviewed = false;
    this.emit();
    return { ok: true, report: JSON.parse(JSON.stringify(this.report)) };
  }

  markReviewed(reviewed) {
    if (this.report === null) {
      return { ok: false, reason: "There is no report draft to review yet." };
    }
    this.report.reviewed = Boolean(reviewed);
    this.emit();
    return { ok: true, reviewed: this.report.reviewed };
  }

  setCapturedFacts(facts) {
    if (this.report === null) {
      this.report = { capturedFacts: [], visitorAnswers: {}, agentHypotheses: [], maskedNotice: "", draft: {}, reviewed: false };
    }
    this.report.capturedFacts = Array.isArray(facts) ? facts : [];
    this.emit();
    return { ok: true };
  }

  setVisitorAnswers(answers) {
    if (this.report === null) {
      this.report = { capturedFacts: [], visitorAnswers: {}, agentHypotheses: [], maskedNotice: "", draft: {}, reviewed: false };
    }
    this.report.visitorAnswers = { ...this.report.visitorAnswers, ...(answers || {}) };
    this.emit();
    return { ok: true };
  }

  setAgentHypotheses(items) {
    if (this.report === null) {
      this.report = { capturedFacts: [], visitorAnswers: {}, agentHypotheses: [], maskedNotice: "", draft: {}, reviewed: false };
    }
    this.report.agentHypotheses = Array.isArray(items) ? items : [];
    this.emit();
    return { ok: true };
  }

  setMaskedNotice(text) {
    if (this.report === null) {
      this.report = { capturedFacts: [], visitorAnswers: {}, agentHypotheses: [], maskedNotice: "", draft: {}, reviewed: false };
    }
    this.report.maskedNotice = String(text || "");
    this.emit();
    return { ok: true };
  }

  /**
   * The minimized, privacy-filtered report a peer network receives. Only reviewed
   * fields, never the chat, a key, or the raw capture.
   */
  peerPayload() {
    if (this.report === null || !this.report.reviewed) {
      return { ok: false, reason: "The report must be reviewed before it can be shared." };
    }
    const draft = this.report.draft || {};
    return {
      ok: true,
      payload: {
        expectedBehavior: draft.expectedBehavior || "",
        actualBehavior: draft.actualBehavior || "",
        reproductionSteps: draft.reproSteps || [],
        appContext: draft.appContext || { app: "BugBoard Task Tracker", build: APP_BUILD },
        selectedEvidence: (draft.selectedEvidence || []).slice(0, 10),
      },
    };
  }
}

export const appBuild = APP_BUILD;

// Shared page object used by the visitor UI and the runtime's site actions.
export const App = { page: null };
