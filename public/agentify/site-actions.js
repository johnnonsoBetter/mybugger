/*
 * Site actions: what the agents can do on this page. Registered with the runtime
 * through the manifest's actions.module. All actions are local-only, so nothing is
 * shared with other agent sites except through the peer payload the visitor approves.
 */
import { App } from "./bugboard.js";

export class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.captureSummaryAction());
    actions.register(SiteActions.saveDraftAction());
    actions.register(SiteActions.setFactsAction());
    actions.register(SiteActions.setAnswersAction());
    actions.register(SiteActions.setHypothesesAction());
  }

  static readStateAction() {
    return {
      name: "get_capture_state",
      description:
        "Read the BugBoard page state: whether a capture is running, how many events and masked values it holds, the demo app's build, and the current report draft with its reviewed flag. Call it before answering anything about the capture or the report, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return App.page.getState();
  }

  static captureSummaryAction() {
    return {
      name: "get_capture_summary",
      description:
        "Read-only summary of what the current capture shows: event counts by type, the timestamped timeline, API calls, console errors and form submits, all already masked at capture time. Call it before asking the visitor any question, so you only ask about what the trace cannot establish. Returns empty with a reason when nothing was captured yet.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.captureSummary,
    };
  }

  static captureSummary() {
    return App.page.captureSummary();
  }

  static saveDraftAction() {
    return {
      name: "save_report_draft",
      description:
        "Update the draft fields of the bug report the visitor reviews: summary, expectedBehavior, actualBehavior, reproSteps (array of short steps), appContext (object), selectedEvidence (array of short evidence quotes with timestamps), hypotheses (array of short strings, each clearly a hypothesis), missingQuestions (array of short strings). Only fields you pass are changed. Writing here updates the visitor's draft only; it never exports or shares anything.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          summary: { type: "string", maxLength: 400, description: "One-sentence summary of the bug." },
          expectedBehavior: { type: "string", maxLength: 600, description: "What the app should do." },
          actualBehavior: { type: "string", maxLength: 600, description: "What the app did instead." },
          reproSteps: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 10, description: "Ordered reproduction steps." },
          appContext: { type: "object", description: "App/build context such as app name, build, page." },
          selectedEvidence: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 10, description: "Short timestamped evidence quotes from the capture summary." },
          hypotheses: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 6, description: "Possible causes, each clearly a hypothesis." },
          missingQuestions: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 6, description: "Questions the visitor should answer." },
        },
      },
      execute: SiteActions.saveDraft,
    };
  }

  static saveDraft(args) {
    return App.page.saveReport(args);
  }

  static setFactsAction() {
    return {
      name: "set_captured_facts",
      description:
        "Replace the report's captured-facts list: short strings, each a fact read from the capture summary with its timestamp. Facts only, no interpretation.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["facts"],
        properties: {
          facts: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 20, description: "Captured facts with timestamps." },
        },
      },
      execute: SiteActions.setFacts,
    };
  }

  static setFacts(args) {
    return App.page.setCapturedFacts(args.facts);
  }

  static setAnswersAction() {
    return {
      name: "set_visitor_answers",
      description:
        "Record the visitor's answers in the report: an object such as {expected_result: '...', precondition: '...'}. Only the keys you pass are changed. These are the visitor's words, kept separate from captured facts.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["answers"],
        properties: {
          answers: { type: "object", description: "Answer keys and values the visitor gave." },
        },
      },
      execute: SiteActions.setAnswers,
    };
  }

  static setAnswers(args) {
    return App.page.setVisitorAnswers(args.answers);
  }

  static setHypothesesAction() {
    return {
      name: "set_agent_hypotheses",
      description:
        "Replace the report's agent-hypotheses list: short strings, each one possible cause, clearly labeled as a hypothesis, grounded in the capture summary. Not facts.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hypotheses"],
        properties: {
          hypotheses: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 6, description: "Possible causes as hypotheses." },
        },
      },
      execute: SiteActions.setHypotheses,
    };
  }

  static setHypotheses(args) {
    return App.page.setAgentHypotheses(args.hypotheses);
  }
}

export const registerActions = SiteActions.registerActions;
