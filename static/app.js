"use strict";

const APP_VERSION = "0.9.3";
const MAX_ACTIVITY_CHARS = 32 * 1024;
const PRESENT_THRESHOLD_PX = 72;
const SCROLL_DIRECTION_EPSILON_PX = 1;
const THREAD_CACHE_LIMIT = 8;
const HISTORY_SCROLL_THRESHOLD_PX = 120;
const THREAD_LIST_PARAMS = Object.freeze({
  limit: 50,
  sourceKinds: ["cli", "vscode", "appServer"],
  sortKey: "recency_at",
  sortDirection: "desc",
});
const CHAT_SETTINGS_STORAGE_KEY = "codex-web-chat-settings-v1";
const PINNED_THREADS_STORAGE_KEY = "codex-web-pinned-threads-v1";
const MESSAGE_TIMES_STORAGE_KEY = "codex-web-message-times-v1";
const TURN_MODELS_STORAGE_KEY = "codex-web-turn-models-v1";
const TURN_MODELS_LIMIT = 2000;
const USAGE_LIMIT_STORAGE_KEY = "codex-web-usage-limit-v1";
const USAGE_LIMIT_REFRESH_MS = 30000;
const MESSAGE_TIMES_LIMIT = 2000;
const MESSAGE_TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  year: "numeric", month: "short", day: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const MESSAGE_TIME_DETAIL_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "long" });
const THREAD_QUERY_PARAM = "thread";
const SEARCH_MATCH_HIGHLIGHT_MS = 4000;
const ATTACHED_FILES_HEADING = "Attached files are available locally at these paths:";
const SIDEBAR_WIDTH_STORAGE_KEY = "codex-web-sidebar-width-v1";
const SIDEBAR_COLLAPSED_STORAGE_KEY = "codex-web-sidebar-collapsed-v1";
const DEFAULT_SIDEBAR_WIDTH = 260;
const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 520;
const MIN_CHAT_WIDTH = 440;
const SIDEBAR_KEYBOARD_STEP = 16;
const SIDEBAR_SWIPE_OPEN_DISTANCE = 56;
const SIDEBAR_SWIPE_DIRECTION_RATIO = 1.25;
const SIDEBAR_SWIPE_DRAG_START_DISTANCE = 6;
const CHAT_SETTING_FIELDS = [
  "cwd",
  "model",
  "effort",
  "serviceTier",
  "personality",
  "summary",
  "toolActivity",
  "approvalPolicy",
  "permissions",
];
const APPROVAL_POLICY_LABELS = Object.freeze({
  untrusted: "Only untrusted commands",
  "on-request": "Ask when needed",
  never: "Never ask",
});
const PERMISSION_PROFILE_LABELS = Object.freeze({
  ":read-only": "Read only",
  ":workspace": "Workspace access",
  ":danger-full-access": "Full access",
});
const PERSONALITY_LABELS = Object.freeze({
  none: "None",
  friendly: "Friendly",
  pragmatic: "Pragmatic",
});
const SUMMARY_LABELS = Object.freeze({
  auto: "Automatic",
  concise: "Concise",
  detailed: "Detailed",
  none: "Off",
});
const TOOL_ACTIVITY_LABELS = Object.freeze({
  show: "Show",
  hide: "Hide",
});
const UNSET_CHAT_SETTING_LABELS = Object.freeze({
  model: "App-server model",
  effort: "Model default",
  serviceTier: "Standard",
  personality: "App-server setting",
  summary: "App-server setting",
  toolActivity: "Show",
  approvalPolicy: "App-server policy",
  permissions: "App-server profile",
});

function emptyChatSettings() {
  return Object.fromEntries(CHAT_SETTING_FIELDS.map((field) => [field, ""]));
}

const el = (id) => document.getElementById(id);
const ui = {
  shell: el("shell"),
  chat: el("chat"),
  sidebar: el("sidebar"),
  sidebarUsage: el("sidebar-usage"),
  sidebarContent: el("sidebar-content"),
  sidebarToggle: el("sidebar-toggle"),
  sidebarResizer: el("sidebar-resizer"),
  sidebarScrim: el("sidebar-scrim"),
  sidebarSwipeEdge: el("sidebar-swipe-edge"),
  menu: el("menu"),
  closeSidebar: el("close-sidebar"),
  threads: el("threads"),
  newThread: el("new-thread"),
  searchChats: el("search-chats"),
  searchView: el("search-view"),
  searchMenu: el("search-menu"),
  searchForm: el("search-form"),
  searchQuery: el("search-query"),
  searchFrom: el("search-from"),
  searchTo: el("search-to"),
  searchSort: el("search-sort"),
  searchClear: el("search-clear"),
  searchSubmit: el("search-submit"),
  searchStatus: el("search-status"),
  searchResults: el("search-results"),
  searchResultTemplate: el("search-result-template"),
  preferencesToggle: el("preferences-toggle"),
  preferencesDialog: el("preferences-dialog"),
  preferencesClose: el("preferences-close"),
  themeSystem: el("theme-system"),
  themeLight: el("theme-light"),
  themeDark: el("theme-dark"),
  themeSummary: el("theme-summary"),
  title: el("thread-title"),
  threadFork: document.querySelector(".topbar .fork-indicator"),
  cwd: el("cwd"),
  settingsToggle: el("settings-toggle"),
  settingsDialog: el("settings-dialog"),
  settingsClose: el("settings-close"),
  settingsFields: el("settings-fields"),
  settingModel: el("setting-model"),
  activeModel: el("active-model"),
  activeReasoning: el("active-reasoning"),
  activeReasoningDetail: el("active-reasoning-detail"),
  selectedModel: el("selected-model"),
  selectedReasoning: el("selected-reasoning"),
  selectedModelStatus: el("selected-model-status"),
  settingsActiveModel: el("settings-active-model"),
  refreshModels: el("refresh-models"),
  modelCatalogStatus: el("model-catalog-status"),
  modelHelp: el("model-help"),
  effortHelp: el("effort-help"),
  serviceTierHelp: el("service-tier-help"),
  settingEffort: el("setting-effort"),
  settingServiceTier: el("setting-service-tier"),
  settingPersonality: el("setting-personality"),
  settingSummary: el("setting-summary"),
  settingToolActivity: el("setting-tool-activity"),
  settingApproval: el("setting-approval"),
  settingPermissions: el("setting-permissions"),
  settingsNote: el("settings-note"),
  notice: el("notice"),
  usageLimitWarning: el("usage-limit-warning"),
  usageLimitDetail: el("usage-limit-detail"),
  messages: el("messages"),
  thinkingIndicator: el("thinking-indicator"),
  thinkingLabel: el("thinking-label"),
  jumpPresent: el("jump-present"),
  requests: el("requests"),
  pendingQuestions: el("pending-questions"),
  pendingQuestionsToggle: el("pending-questions-toggle"),
  pendingQuestionsTitle: el("pending-questions-title"),
  pendingQuestionsContent: el("pending-questions-content"),
  pendingQuestionsList: el("pending-questions-list"),
  pendingQuestionsHint: el("pending-questions-hint"),
  attachments: el("attachments"),
  composer: el("composer"),
  fileInput: el("file-input"),
  prompt: el("prompt"),
  send: el("send"),
};

const state = {
  ws: null,
  ready: false,
  nextId: 1,
  pending: new Map(),
  threadId: null,
  activeTurns: new Map(),
  activeCompactions: new Map(),
  activeModels: new Map(),
  chatModels: new Map(),
  turnModels: loadTurnModels(),
  liveThreadStatuses: new Map(),
  submittingThreads: new Set(),
  forkingThreads: new Set(),
  forkingResponseKey: null,
  steeringThreads: new Set(),
  interruptingTurns: new Set(),
  pendingSteers: new Map(),
  composerAttachmentDrafts: new Map(),
  submittingViews: new Set(),
  selectionId: 0,
  threads: [],
  pinnedThreads: new Set(),
  serverPinnedThreads: new Set(),
  pinsPending: new Map(),
  pinsLoaded: false,
  pinsRevision: -1,
  pinsStoreId: null,
  pinsSyncPromise: null,
  threadNodes: new Map(),
  threadForks: new Map(),
  pendingForkChecks: new Set(),
  provisionalThreads: new Map(),
  threadRefreshId: 0,
  threadListHttp: false,
  startupThreadList: null,
  threadCache: new Map(),
  threadQuestionTurns: new Map(),
  threadQuestionReads: new Map(),
  threadReconciliations: new Map(),
  connectionGeneration: 0,
  models: [],
  modelsLoaded: false,
  configDefaults: {},
  configRequirements: null,
  permissionProfiles: [],
  permissionProfilesLoaded: false,
  chatDefaults: emptyChatSettings(),
  settingsByThread: new Map(),
  newThreadSettings: emptyChatSettings(),
  settingsOpen: false,
  composerDrafts: new Map(),
  composerKey: "new:0",
  promptHistoryByThread: new Map(),
  promptHistoryIndexesByThread: new Map(),
  promptHistoryIndex: null,
  promptHistoryDraft: "",
  items: new Map(),
  messageTimes: loadMessageTimes(),
  requestCards: new Map(),
  questionNodes: new Map(),
  reconnectTimer: null,
  defaultCwd: "/workspaces",
  historyChunkBytes: 0,
  historyRefreshes: new Map(),
  attachments: [],
  pendingUser: null,
  renderTarget: null,
  uploading: false,
  uploadLimits: null,
  sidebarOpen: false,
  sidebarCollapsed: false,
  sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
  sidebarPreferredWidth: DEFAULT_SIDEBAR_WIDTH,
  sidebarResizePointerId: null,
  sidebarSwipePointerId: null,
  sidebarSwipeStartX: 0,
  sidebarSwipeStartY: 0,
  sidebarSwipeDragging: false,
  searchOpen: false,
  searchRequestId: 0,
  searchAbortController: null,
  searchResults: [],
  searchResultNodes: new Map(),
  followPresent: true,
  lastMessagesScrollTop: 0,
  messagesTouchY: null,
  connectionStatus: "offline",
  usageLimitWarning: null,
  usageAccountId: null,
  sidebarUsageRevision: 0,
  usageRevision: 0,
  usageRequest: null,
  usageRefreshTimer: null,
};

const accountControls = globalThis.CodexAccount?.create({
  rpc,
  openSettings: () => setPreferencesOpen(true),
  onSignedIn: () => {
    if (/access token|refresh token|unauthorized|sign in|not logged in/i.test(ui.notice.textContent)) notice("");
    // A response requested for the previous account must not restore its catalog.
    state.settingsCatalogRequest = null;
    void loadChatSettingsCatalog();
  },
});

function setStatus(_text, kind) {
  state.connectionStatus = kind;
}

function themeName(value) {
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : "System";
}

function renderThemeControl() {
  const theme = globalThis.CodexTheme;
  const options = [
    ["system", ui.themeSystem],
    ["light", ui.themeLight],
    ["dark", ui.themeDark],
  ];
  if (!theme) {
    for (const [, button] of options) button.disabled = true;
    ui.themeSummary.textContent = "Theme controls are unavailable.";
    return;
  }
  const preference = theme.preference();
  const effective = theme.effectiveTheme();
  for (const [value, button] of options) {
    const selected = preference === value;
    button.disabled = false;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
  ui.themeSummary.textContent = preference === "system"
    ? `Following the browser / OS setting (${themeName(effective)}).`
    : `Using ${themeName(preference)} mode on this browser.`;
}

function setPreferencesOpen(open, moveFocus = true) {
  if (open) {
    renderThemeControl();
    void accountControls?.refresh();
    ui.preferencesToggle.setAttribute("aria-expanded", "true");
    if (!ui.preferencesDialog.open) {
      if (typeof ui.preferencesDialog.showModal === "function") {
        ui.preferencesDialog.showModal();
      } else {
        ui.preferencesDialog.setAttribute("open", "");
      }
    }
    return;
  }
  ui.preferencesToggle.setAttribute("aria-expanded", "false");
  if (ui.preferencesDialog.open && typeof ui.preferencesDialog.close === "function") {
    ui.preferencesDialog.close();
  } else {
    ui.preferencesDialog.removeAttribute("open");
  }
  if (moveFocus) focusPreferencesReturnTarget();
}

function focusPreferencesReturnTarget() {
  if (sidebarIsMobile() && !state.sidebarOpen) {
    (state.searchOpen ? ui.searchMenu : ui.menu).focus();
    return;
  }
  ui.preferencesToggle.focus();
}

function notice(text = "") {
  ui.notice.textContent = text;
  ui.notice.hidden = !text;
}

function renderUsageLimitWarning() {
  const warning = state.usageLimitWarning;
  ui.usageLimitWarning.hidden = !warning;
  if (!warning) {
    ui.usageLimitDetail.textContent = "";
    return;
  }
  const parts = [warning.limitName ? `${warning.limitName}.` : "Some requests may be unavailable."];
  if (warning.resetsAt) {
    const reset = new Date(warning.resetsAt * 1000);
    parts.push(reset.getTime() > Date.now()
      ? `Expected reset: ${reset.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`
      : "The reset time has passed; waiting for usage availability to be confirmed.");
  }
  parts.push("Availability is checked automatically.");
  ui.usageLimitDetail.textContent = parts.join(" ");
}

function saveUsageLimitWarning() {
  try {
    localStorage.setItem(USAGE_LIMIT_STORAGE_KEY, JSON.stringify({
      accountId: state.usageAccountId, warning: state.usageLimitWarning,
    }));
  } catch { /* Keep the warning in this tab when browser storage is unavailable. */ }
}

function setUsageLimitWarning(warning, newError = false) {
  if (newError || JSON.stringify(warning) !== JSON.stringify(state.usageLimitWarning)) state.usageRevision += 1;
  state.usageLimitWarning = warning;
  renderUsageLimitWarning();
  saveUsageLimitWarning();
}

function loadUsageLimitWarning() {
  try {
    const saved = JSON.parse(localStorage.getItem(USAGE_LIMIT_STORAGE_KEY));
    if (!saved || typeof saved !== "object") return;
    const accountId = typeof saved.accountId === "string" ? saved.accountId : null;
    if (state.usageAccountId && accountId !== state.usageAccountId) return;
    const warning = saved.warning;
    if (warning !== null && (!warning || typeof warning !== "object")) return;
    state.usageAccountId = accountId;
    state.usageLimitWarning = warning ? {
      limitName: typeof warning.limitName === "string" ? warning.limitName.slice(0, 300) : "",
      resetsAt: validUsageReset(warning.resetsAt),
    } : null;
    state.usageRevision += 1;
    renderUsageLimitWarning();
  } catch { /* Ignore unavailable or malformed browser storage. */ }
}

function handleUsageLimitStorage(event) {
  if (event.key === USAGE_LIMIT_STORAGE_KEY) loadUsageLimitWarning();
}

function validUsageReset(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value < 8640000000000
    ? value : null;
}

function renderSidebarUsage(bucket) {
  const rows = [];
  for (const [key, fallback] of [["primary", "Primary"], ["secondary", "Secondary"], ["individualLimit", "Individual"]]) {
    const window = bucket?.[key];
    if (!window) continue;
    const percent = key === "individualLimit" ? window.remainingPercent : 100 - window.usedPercent;
    if (key !== "individualLimit" && !Number.isFinite(window.usedPercent)) continue;
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) continue;
    const minutes = window.windowDurationMins;
    let label = fallback;
    if (minutes === 10080) label = "Weekly";
    else if (minutes === 1440) label = "Daily";
    else if (Number.isInteger(minutes) && minutes > 0) {
      label = minutes % 60 === 0 ? `${minutes / 60}-hour` : `${minutes}-minute`;
    }
    const row = document.createElement("div");
    let reset = "Reset time unavailable";
    if (validUsageReset(window.resetsAt)) {
      const at = new Date(window.resetsAt * 1000);
      const days = (at.getTime() - Date.now()) / 86400000;
      if (days <= 0) reset = "Awaiting reset";
      else if (days < 1) reset = "Resets in <1 day";
      else {
        const count = Math.ceil(days);
        reset = `Resets in ${count} ${count === 1 ? "day" : "days"}`;
      }
      row.title = at.toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });
    }
    row.textContent = `${label} · ${percent}% left · ${reset}`;
    rows.push(row);
  }
  ui.sidebarUsage.replaceChildren(...(rows.length ? rows : ["Usage unavailable"]));
}

function applyUsageLimits(result, { notification = false, updateSidebar = true } = {}) {
  if (!result || typeof result !== "object") return;
  const accountId = typeof result.accountId === "string" ? result.accountId : null;
  if (accountId) {
    const changed = state.usageAccountId && state.usageAccountId !== accountId;
    state.usageAccountId = accountId;
    if (changed) {
      renderSidebarUsage(null);
      setUsageLimitWarning(null);
    }
  }
  const legacy = result.rateLimits;
  const codex = result.rateLimitsByLimitId?.codex
    ?? (legacy?.limitId && legacy.limitId !== "codex" ? null : legacy);
  if (updateSidebar && (codex || !notification)) {
    if (notification) state.sidebarUsageRevision += 1;
    renderSidebarUsage(codex);
  }
  // Only an explicit backend permission confirms recovery. Sparse snapshots,
  // rounded percentages and elapsed reset times must not dismiss a warning.
  if (result.ordinaryUsageAllowed === true) {
    setUsageLimitWarning(null);
    return;
  }
  const buckets = [result.rateLimits, ...Object.values(result.rateLimitsByLimitId || {})]
    .filter((bucket) => bucket && typeof bucket === "object");
  const exhausted = buckets.filter((bucket) => bucket.rateLimitReachedType
    || bucket.spendControlReached === true || bucket.individualLimit?.remainingPercent === 0
    || [bucket.primary, bucket.secondary].some((window) => window?.usedPercent >= 100));
  if (result.ordinaryUsageAllowed !== false && !exhausted.length) return;
  const resets = exhausted.flatMap((bucket) => [
    ...[bucket.primary, bucket.secondary].filter((window) => window?.usedPercent >= 100).map((window) => window.resetsAt),
    ...(bucket.individualLimit?.remainingPercent === 0 ? [bucket.individualLimit.resetsAt] : []),
  ]).map(validUsageReset).filter(Boolean);
  const names = [...new Set(exhausted.map((bucket) => bucket.limitName).filter((name) => typeof name === "string" && name))];
  setUsageLimitWarning({
    limitName: names.join(", ").slice(0, 300),
    resetsAt: resets.length ? Math.max(...resets) : state.usageLimitWarning?.resetsAt || null,
  });
}

function observeUsageLimitError(error) {
  if (!error || typeof error !== "object") return false;
  const info = error.codexErrorInfo || error.data?.codexErrorInfo;
  const message = typeof error.message === "string" ? error.message : "";
  // Ordinary request throttling, context limits and per-session budgets are
  // not account usage exhaustion. Older backends may expose only this text.
  const exhausted = info === "usageLimitExceeded"
    || (!info && /\b(?:you(?:'|’)ve|you have) hit your usage limit\b|\busage limit (?:has been )?(?:reached|exceeded)\b|\binsufficient_quota\b/i.test(message));
  if (exhausted) setUsageLimitWarning(state.usageLimitWarning || { limitName: "", resetsAt: null }, true);
  if (exhausted || info === "rateLimitExceeded") void refreshUsageLimits();
  return exhausted;
}

function scheduleUsageLimitsRefresh(delay = USAGE_LIMIT_REFRESH_MS) {
  window.clearTimeout(state.usageRefreshTimer);
  if (!state.ready) return;
  state.usageRefreshTimer = window.setTimeout(() => {
    if (document.visibilityState === "hidden") scheduleUsageLimitsRefresh();
    else void refreshUsageLimits();
  }, delay);
}

function refreshUsageLimits() {
  if (!state.ready) return Promise.resolve();
  if (state.usageRequest?.socket === state.ws) return state.usageRequest.promise;
  window.clearTimeout(state.usageRefreshTimer);
  const request = { socket: state.ws, revision: state.usageRevision, sidebarRevision: state.sidebarUsageRevision, promise: null };
  state.usageRequest = request;
  let superseded = false;
  request.promise = rpc("account/rateLimits/read", { excludeResetCreditDetails: true }, 15000)
    .then((result) => {
      if (state.ws !== request.socket) return;
      superseded = request.revision !== state.usageRevision;
      if (!superseded) applyUsageLimits(result, { updateSidebar: request.sidebarRevision === state.sidebarUsageRevision });
    }).catch(() => {
      if (state.ws === request.socket && request.revision === state.usageRevision
          && request.sidebarRevision === state.sidebarUsageRevision) renderSidebarUsage(null);
      // Limit checks must neither interrupt chat nor erase a known warning.
    }).finally(() => {
      if (state.usageRequest !== request) return;
      state.usageRequest = null;
      renderUsageLimitWarning();
      scheduleUsageLimitsRefresh(superseded ? 0 : USAGE_LIMIT_REFRESH_MS);
    });
  return request.promise;
}

function refreshUsageLimitsWhenVisible() {
  if (document.visibilityState !== "hidden") void refreshUsageLimits();
}

function selectedThreadForking() {
  return Boolean(state.threadId && state.forkingThreads.has(state.threadId));
}

function updateControls() {
  const busy = selectedThreadBusy();
  const forking = selectedThreadForking();
  const turnId = selectedTurnId();
  const inputRequest = selectedInputRequest();
  const blocked = selectedThreadSubmitting() || (busy && !turnId) || inputRequest?.requestDisconnected;
  updateComposerAction();
  ui.prompt.placeholder = turnId ? "Reply or add instructions while Codex works…" : "Ask Codex…";
  ui.fileInput.disabled = blocked || forking || state.uploading || Boolean(inputRequest);
  ui.settingsToggle.disabled = !state.ready;
  ui.settingsFields.disabled = !state.ready;
  ui.refreshModels.disabled = !state.ready || Boolean(state.settingsCatalogRequest);
  updateResponseForkControls();
  renderRequests();
  renderPendingQuestions();
  renderThinkingIndicator(busy);
  renderModelStatus();
}

function selectedTurnId() {
  return state.threadId ? (state.activeTurns.get(state.threadId) || null) : null;
}

function updateComposerAction() {
  const busy = selectedThreadBusy();
  const turnId = selectedTurnId();
  const stopping = state.interruptingTurns.has(turnId);
  const hasInput = Boolean(ui.prompt.value.trim() || state.attachments.length || state.uploading);
  const stop = busy && !hasInput;
  const blocked = selectedThreadSubmitting() || (busy && !turnId)
    || (!stop && selectedInputRequest()?.requestDisconnected);
  ui.send.disabled = !state.ready || blocked || state.uploading || stopping
    || selectedThreadForking();
  ui.send.textContent = stopping ? "Stopping…" : stop ? "Stop" : busy ? "Reply" : "Send";
  // Stop is a deliberate button action. Enter in the text box only sends input.
  ui.send.type = stop || stopping ? "button" : "submit";
  ui.send.title = stop || stopping ? "Stop the current task"
    : busy ? "Send a reply to the current task" : "Start a new turn";
}

function selectedThreadSubmitting() {
  if (state.submittingViews.has(state.selectionId)) return true;
  if (!state.threadId) return false;
  return state.submittingThreads.has(state.threadId)
    || state.steeringThreads.has(state.threadId);
}

function selectedThreadBusy() {
  return selectedThreadSubmitting() || state.activeTurns.has(state.threadId);
}

function pendingAsyncQuestions(threadId) {
  if (!state.activeTurns.has(threadId)) return [];
  const entry = cachedThread(threadId, false);
  const turnId = state.activeTurns.get(threadId);
  const cachedTurn = turnId
    ? findCachedTurn(entry, turnId)
    : [...(entry?.thread.turns || [])].reverse().find((item) => item.status === "inProgress");
  const summary = state.threadQuestionTurns.get(threadId);
  const turn = summary ? summary.turn : cachedTurn;
  if (turnId && turn?.id !== turnId) return [];
  if (!turn || turn.status !== "inProgress") return [];
  let questions = [];
  for (const item of turn.items || []) {
    if (item.type === "userMessage") questions = [];
    if (item.type !== "agentMessage") continue;
    if (item.questions?.length) questions.push(item);
    else if (item.phase === "final_answer") questions = [];
  }
  const answered = new Set([...state.pendingSteers.values()]
    .filter((pending) => pending.threadId === threadId && pending.turnId === turn.id && pending.accepted)
    .flatMap((pending) => pending.asyncQuestionIds || [])
    .map((id) => String(resolvedThreadItemId(threadId, turn.id, id))));
  return questions.filter((question) => !answered.has(String(question.id)));
}

function rememberThreadQuestions(thread, partial = false) {
  const turn = [...(thread.turns || [])].reverse().find((item) => item.status === "inProgress");
  const items = (turn?.items || []).filter((item) => item.type === "userMessage"
    || (item.type === "agentMessage" && (item.questions?.length || item.phase === "final_answer")))
    .map(({ id, type, phase, questions }) => ({ id, type, phase, questions }));
  // Metadata and partial history may not yet contain the question or its answer.
  if (partial && !items.length) return;
  // Keep only question-related messages, independently of the bounded history
  // cache, so unopened chats and evicted histories can still show their badge.
  state.threadQuestionTurns.set(thread.id, {
    generation: state.connectionGeneration,
    turn: turn ? {
      id: turn.id, status: turn.status,
      items,
    } : null,
  });
}

function rememberQuestionItem({ threadId, turnId, item }) {
  if (!threadId || !turnId || !item?.id) return;
  item = {
    id: resolvedThreadItemId(threadId, turnId, item.id),
    type: item.type,
    ...(item.phase === undefined ? {} : { phase: item.phase }),
    ...(item.questions === undefined ? {} : { questions: item.questions }),
  };
  const previous = state.threadQuestionTurns.get(threadId);
  const turn = previous?.turn?.id === turnId ? previous.turn : { id: turnId, status: "inProgress", items: [] };
  const index = turn.items.findIndex((entry) => String(entry.id) === String(item.id));
  if (index < 0 && item.type !== "userMessage"
    && !(item.type === "agentMessage" && (item.questions?.length || item.phase === "final_answer"))) return;
  const items = [...turn.items];
  if (index < 0) items.push(item);
  else items[index] = mergeThreadItem(item, items[index]);
  state.threadQuestionTurns.set(threadId, { generation: previous?.generation, turn: { ...turn, items } });
  renderThreads(state.threads);
}

function threadHasPendingQuestions(thread) {
  if ([...state.requestCards.values()].some((request) => request.requestKind === "input"
    && request.requestParams.threadId === thread.id
    && request.inputIndex < (request.requestParams.questions || []).length)) return true;
  if (pendingAsyncQuestions(thread.id).length) return true;
  const summary = state.threadQuestionTurns.get(thread.id);
  const turnId = state.activeTurns.get(thread.id);
  if (state.activeTurns.has(thread.id) && summary?.pending
    && (!turnId || summary.turnId === turnId)) return true;
  const status = state.liveThreadStatuses.get(thread.id) || thread.status;
  return status?.type === "active" && status.activeFlags?.includes("waitingOnUserInput");
}

async function refreshThreadQuestions(threads) {
  for (const thread of threads) {
    if (!state.activeTurns.has(thread.id)) {
      reconcileRequestsFromThread({ id: thread.id, status: state.liveThreadStatuses.get(thread.id) || thread.status });
    }
  }
  // Only a compact status crosses the mobile connection. The proxy inspects the
  // latest turn without resuming tasks; newer live events take priority.
  for (const thread of threads) {
    if (!state.ready) return;
    if (!state.activeTurns.has(thread.id)) continue;
    if (thread.id === state.threadId && !state.historyChunkBytes) continue;
    const previous = state.threadQuestionTurns.get(thread.id);
    if (previous?.generation === state.connectionGeneration) continue;
    const existing = state.threadQuestionReads.get(thread.id);
    if (existing) { await existing; continue; }
    const generation = state.connectionGeneration;
    const read = Promise.resolve().then(async () => {
      try {
        const response = await fetch("/api/thread-questions", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId: thread.id }), cache: "no-store",
        });
        if (!response.ok) throw new Error("Question status unavailable");
        const result = await response.json();
        if (generation !== state.connectionGeneration || !state.ready
          || !state.activeTurns.has(thread.id)
          || state.threadQuestionTurns.get(thread.id) !== previous
          || result?.threadId !== thread.id || typeof result.pending !== "boolean"
          || (state.activeTurns.get(thread.id) && result.turnId !== state.activeTurns.get(thread.id))) return;
        state.threadQuestionTurns.set(thread.id, { generation, turnId: result.turnId, pending: result.pending });
        renderThreads(state.threads);
        updateControls();
      } catch {
        // Existing live questions and status flags remain usable if history is unavailable.
      } finally {
        if (state.threadQuestionReads.get(thread.id) === read) state.threadQuestionReads.delete(thread.id);
      }
    });
    state.threadQuestionReads.set(thread.id, read);
    await read;
  }
}

function inputQuestionText(question) {
  const options = (question.options || []).map((option) => (
    `- ${typeof option === "string" ? option : `${option.label}${option.description ? ` — ${option.description}` : ""}`}`
  ));
  return `${question.title ?? question.question}${options.length ? `\n\n${options.join("\n")}` : ""}`;
}

function setQuestionsExpanded(expanded) {
  const shouldFollow = shouldFollowMessages();
  ui.pendingQuestionsContent.hidden = !expanded;
  ui.pendingQuestionsToggle.setAttribute("aria-expanded", String(expanded));
  presentContentChanged(shouldFollow);
}

function renderPendingQuestions() {
  const questions = [];
  // Native requests consume one answer at a time through the composer. Show
  // the whole queue, with the current question first, including on reconnect.
  for (const request of state.requestCards.values()) {
    if (request.requestKind !== "input" || request.requestParams.threadId !== state.threadId) continue;
    for (const [index, question] of (request.requestParams.questions || []).entries()) {
      if (index < request.inputIndex) continue;
      questions.push({ key: `${request.inputMessageId}:${index}`, text: inputQuestionText(question) });
    }
  }
  for (const item of pendingAsyncQuestions(state.threadId)) {
    for (const [index, question] of item.questions.entries()) {
      questions.push({
        key: JSON.stringify([state.threadId, selectedTurnId(), item.id, index]),
        text: inputQuestionText(question),
      });
    }
  }

  const shouldFollow = shouldFollowMessages();
  const keys = new Set(questions.map((question) => question.key));
  const added = questions.some((question) => !state.questionNodes.has(question.key));
  let changed = ui.pendingQuestions.hidden !== !questions.length;
  for (const [key, entry] of state.questionNodes) {
    if (keys.has(key)) continue;
    if (entry.node.contains(document.activeElement)) ui.prompt.focus({ preventScroll: true });
    entry.node.remove();
    state.questionNodes.delete(key);
    changed = true;
  }
  for (const [index, question] of questions.entries()) {
    let entry = state.questionNodes.get(question.key);
    if (!entry) {
      const node = document.createElement("li");
      node.className = "pending-question";
      const message = document.createElement("div");
      message.className = "message";
      const body = document.createElement("div");
      body.className = "body";
      message.append(body);
      node.append(message);
      entry = { node, body };
      state.questionNodes.set(question.key, entry);
    }
    if (entry.text !== question.text) {
      entry.text = question.text;
      const render = globalThis.CodexMarkdown?.render;
      entry.body.classList.toggle("plain-text", !render);
      if (render) entry.body.replaceChildren(render(question.text));
      else entry.body.textContent = question.text;
      changed = true;
    }
    if (ui.pendingQuestionsList.children[index] !== entry.node) {
      ui.pendingQuestionsList.insertBefore(entry.node, ui.pendingQuestionsList.children[index] || null);
      changed = true;
    }
  }
  const title = `${questions.length} question${questions.length === 1 ? "" : "s"} awaiting your reply`;
  if (ui.pendingQuestionsTitle.textContent !== title) ui.pendingQuestionsTitle.textContent = title;
  const inputRequest = selectedInputRequest();
  const hint = inputRequest?.requestDisconnected ? "Reconnecting… Your reply will stay in the message box."
    : inputRequest ? "Reply to question 1 in the message box below."
      : "Reply in the message box below.";
  if (ui.pendingQuestionsHint.textContent !== hint) {
    ui.pendingQuestionsHint.textContent = hint;
    changed = true;
  }
  if (!questions.length && ui.pendingQuestions.contains(document.activeElement)) ui.prompt.focus({ preventScroll: true });
  ui.pendingQuestions.hidden = !questions.length;
  // New questions reopen the dock; ordinary progress must not reopen a dock
  // the user collapsed or reset its scroll position or keyboard focus.
  if (added) {
    ui.pendingQuestionsContent.hidden = false;
    ui.pendingQuestionsToggle.setAttribute("aria-expanded", "true");
  }
  if (changed) presentContentChanged(shouldFollow);
}

function renderThinkingIndicator(busy = selectedThreadBusy()) {
  const visible = Boolean(busy);
  const requests = [...state.requestCards.values()].filter((card) => (
    card.requestParams?.threadId === state.threadId && !card.requestDisconnected
  ));
  const inputs = requests.filter((card) => card.requestKind === "input");
  const status = state.liveThreadStatuses.get(state.threadId)
    || cachedThread(state.threadId, false)?.thread.status;
  const flags = status?.activeFlags || [];
  const waitingOnInput = inputs.some((card) => card.requestParams.isBlocking !== false)
    || flags.includes("waitingOnUserInput")
    || pendingAsyncQuestions(state.threadId).length > 0;
  const waitingOnApproval = requests.some((card) => card.requestKind === "approval")
    || flags.includes("waitingOnApproval");
  const compacting = state.activeCompactions.get(state.threadId)?.turnId === selectedTurnId();
  const progressLabel = compacting ? "Compacting context…" : "Thinking.";
  const label = waitingOnInput ? "Waiting for your answer"
    : waitingOnApproval ? "Waiting for approval"
      : inputs.length ? "Working — question pending" : progressLabel;
  ui.thinkingLabel.textContent = label;
  ui.thinkingLabel.title = label;
  ui.thinkingIndicator.classList.toggle("waiting", waitingOnInput || waitingOnApproval);
  ui.messages.setAttribute("aria-busy", String(visible && !waitingOnInput && !waitingOnApproval));
  if (ui.thinkingIndicator.hidden === !visible) return;
  const shouldFollow = shouldFollowMessages();
  ui.thinkingIndicator.hidden = !visible;
  presentContentChanged(shouldFollow);
}

function rememberThreadStatus(threadId, status) {
  // Saved-chat snapshots can lag behind notifications, including completion.
  // Keep the latest live status authoritative until the connection is reset.
  state.liveThreadStatuses.set(threadId, status);
  if (status?.type !== "active") state.activeCompactions.delete(threadId);
  const cached = cachedThread(threadId, false);
  if (cached) cached.thread.status = status;
}

function setThreadActivity(threadId, turnId = null) {
  if (!threadId) return;
  state.submittingThreads.delete(threadId);
  state.activeTurns.set(threadId, turnId || null);
  const status = state.liveThreadStatuses.get(threadId);
  rememberThreadStatus(threadId, status?.type === "active" ? status : { type: "active", activeFlags: [] });
  renderThreads(state.threads);
  updateControls();
}

function clearThreadActivity(threadId) {
  if (!threadId) return;
  state.submittingThreads.delete(threadId);
  state.activeTurns.delete(threadId);
  state.activeModels.delete(threadId);
  state.threadQuestionTurns.delete(threadId);
  rememberThreadStatus(threadId, { type: "idle" });
  renderThreads(state.threads);
  updateControls();
}

function pruneThreadCache() {
  while (state.threadCache.size > THREAD_CACHE_LIMIT) {
    const oldest = [...state.threadCache.entries()]
      .sort((left, right) => left[1].lastAccess - right[1].lastAccess);
    const candidate = oldest
      .filter(([threadId]) => (
        threadId !== state.threadId
        && !state.activeTurns.has(threadId)
        && !state.submittingThreads.has(threadId)
      ))[0]
      || oldest.find(([threadId]) => threadId !== state.threadId)
      || oldest[0];
    if (!candidate) return;
    state.threadCache.delete(candidate[0]);
    state.activeModels.delete(candidate[0]);
  }
}

function mergeOrderedById(authoritative = [], live = [], mergeItem = null) {
  const primary = Array.isArray(authoritative) ? authoritative : [];
  const secondary = Array.isArray(live) ? live : [];
  const combine = mergeItem || ((source, cached) => ({ ...cached, ...source }));
  const keyFor = (item) => item?.id == null ? null : String(item.id);
  const primaryById = new Map();
  const secondaryById = new Map();
  const secondaryIndexes = new Map();

  primary.forEach((item) => {
    const key = keyFor(item);
    if (key !== null && !primaryById.has(key)) primaryById.set(key, item);
  });
  secondary.forEach((item, index) => {
    const key = keyFor(item);
    if (key === null || secondaryById.has(key)) return;
    secondaryById.set(key, item);
    secondaryIndexes.set(key, index);
  });

  // Shared IDs are ordering anchors. Anything present only in the authoritative
  // snapshot is inserted before live-only items in the same gap, which repairs a
  // missed turn prefix without dropping notifications that arrived meanwhile.
  const anchors = [];
  let lastSecondaryIndex = -1;
  primary.forEach((item, primaryIndex) => {
    const secondaryIndex = secondaryIndexes.get(keyFor(item));
    if (secondaryIndex === undefined || secondaryIndex <= lastSecondaryIndex) return;
    anchors.push({ primaryIndex, secondaryIndex });
    lastSecondaryIndex = secondaryIndex;
  });

  const merged = [];
  const emitted = new Set();
  const append = (item, fromPrimary) => {
    if (!item || typeof item !== "object") return;
    const key = keyFor(item);
    if (key !== null && emitted.has(key)) return;
    if (key !== null) emitted.add(key);
    const source = fromPrimary ? item : primaryById.get(key);
    const cached = fromPrimary ? secondaryById.get(key) : item;
    merged.push(source ? combine(source, cached) : { ...item });
  };

  let primaryCursor = 0;
  let secondaryCursor = 0;
  for (const anchor of anchors) {
    while (primaryCursor < anchor.primaryIndex) append(primary[primaryCursor++], true);
    while (secondaryCursor < anchor.secondaryIndex) append(secondary[secondaryCursor++], false);
    append(primary[anchor.primaryIndex], true);
    primaryCursor = anchor.primaryIndex + 1;
    secondaryCursor = anchor.secondaryIndex + 1;
  }
  while (primaryCursor < primary.length) append(primary[primaryCursor++], true);
  while (secondaryCursor < secondary.length) append(secondary[secondaryCursor++], false);
  return merged;
}

function threadItemText(item) {
  switch (item?.type) {
    case "userMessage":
      return inputText(item.content);
    case "agentMessage":
    case "plan":
      return typeof item.text === "string" ? item.text : "";
    case "reasoning":
      return reasoningText(item.summary);
    default:
      return null;
  }
}

function threadItemMatchScore(authoritative, live) {
  if (!authoritative?.type || authoritative.type !== live?.type) return 0;
  if (
    authoritative.type === "agentMessage"
    && authoritative.phase
    && live.phase
    && authoritative.phase !== live.phase
  ) return 0;
  const sourceText = threadItemText(authoritative);
  const liveText = threadItemText(live);
  if (sourceText === null || liveText === null || !sourceText || !liveText) return 0;
  if (sourceText === liveText) return 2;
  if (!["agentMessage", "plan", "reasoning"].includes(authoritative.type)) return 0;
  if (Math.min(sourceText.length, liveText.length) < 12) return 0;
  return sourceText.startsWith(liveText) || liveText.startsWith(sourceText) ? 1 : 0;
}

function canonicalizeStreamedItems(authoritative = [], live = [], onItemAlias = null) {
  const canonical = Array.isArray(authoritative) ? authoritative : [];
  const streamed = Array.isArray(live) ? live : [];
  const canonicalUserIndexes = canonical.flatMap((item, index) => (
    item?.type === "userMessage" ? [index] : []
  ));
  const streamedUserCount = streamed.filter((item) => item?.type === "userMessage").length;
  const canonicalIds = new Map(canonical.flatMap((item, index) => (
    item?.id == null ? [] : [[String(item.id), index]]
  )));
  const exactStreamedIds = new Set(
    streamed.flatMap((item) => item?.id == null ? [] : [String(item.id)]),
  );
  const claimed = new Set();
  const normalized = [];
  const normalizedIndexes = new Map();

  for (const item of streamed) {
    if (!item || typeof item !== "object") continue;
    const itemId = item.id == null ? null : String(item.id);
    let canonicalIndex = itemId == null ? undefined : canonicalIds.get(itemId);
    if (canonicalIndex === undefined) {
      const matches = canonical
        .map((candidate, index) => ({
          candidate,
          index,
          score: threadItemMatchScore(candidate, item),
        }))
        .filter(({ score }) => score > 0)
        .sort((left, right) => right.score - left.score || left.index - right.index);
      canonicalIndex = matches.find(({ candidate, index }) => (
        !claimed.has(index) && !exactStreamedIds.has(String(candidate.id))
      ))?.index;
      if (canonicalIndex === undefined) {
        canonicalIndex = matches.find(({ candidate }) => (
          exactStreamedIds.has(String(candidate.id))
        ))?.index;
      }
      if (
        canonicalIndex === undefined
        && item.type === "userMessage"
        && canonicalUserIndexes.length === 1
        && streamedUserCount === 1
      ) {
        canonicalIndex = canonicalUserIndexes[0];
      }
    }

    const source = canonicalIndex === undefined ? null : canonical[canonicalIndex];
    const normalizedItem = source ? { ...item, id: source.id } : { ...item };
    const normalizedId = normalizedItem.id == null ? null : String(normalizedItem.id);
    if (source) {
      claimed.add(canonicalIndex);
      if (itemId !== normalizedId) onItemAlias?.(source, item);
    }
    const existingIndex = normalizedId == null ? undefined : normalizedIndexes.get(normalizedId);
    if (existingIndex === undefined) {
      if (normalizedId !== null) normalizedIndexes.set(normalizedId, normalized.length);
      normalized.push(normalizedItem);
    } else {
      normalized[existingIndex] = mergeThreadItem(
        normalized[existingIndex],
        normalizedItem,
      );
    }
  }
  return normalized;
}

function mergeThreadItem(authoritative, live) {
  if (!live) return { ...authoritative };
  const merged = { ...live, ...authoritative };
  if (
    authoritative?.type === "agentMessage"
    && !authoritative.questions?.length
    && live?.questions?.length
  ) {
    merged.questions = live.questions;
  }
  for (const field of ["text", "aggregatedOutput"]) {
    const sourceText = authoritative?.[field];
    const liveText = live?.[field];
    if (
      typeof liveText === "string"
      && typeof sourceText === "string"
      && liveText.length > sourceText.length
    ) {
      merged[field] = liveText;
    }
  }
  if (
    authoritative?.type === "reasoning"
    && reasoningText(live?.summary).length > reasoningText(authoritative?.summary).length
  ) {
    merged.summary = live.summary;
  }
  if (
    authoritative?.status === "inProgress"
    && live?.status
    && live.status !== "inProgress"
  ) {
    merged.status = live.status;
  }
  return merged;
}

function orderTurnItems(items = []) {
  const ordered = Array.isArray(items) ? items : [];
  // Reconciliation can append live-only tools after the terminal answer. Move
  // only that answer behind them: asynchronous questions also use final_answer,
  // and steering can place another user message after an earlier final answer.
  // Compaction recorded after the answer belongs there.
  const finalIndex = ordered.findLastIndex((item) => (
    item?.type === "agentMessage" || item?.type === "userMessage"
  ));
  const finalAnswer = ordered[finalIndex];
  if (
    finalAnswer?.type !== "agentMessage"
    || finalAnswer.phase !== "final_answer"
    || finalAnswer.questions?.length
    || finalIndex === ordered.length - 1
  ) return ordered;
  const trailing = ordered.slice(finalIndex + 1);
  return [
    ...ordered.slice(0, finalIndex),
    ...trailing.filter((item) => item.type !== "contextCompaction"),
    finalAnswer,
    ...trailing.filter((item) => item.type === "contextCompaction"),
  ];
}

function mergeTurnSnapshot(
  authoritative,
  live,
  onItemAlias = null,
  canonicalizeAliases = true,
) {
  if (!live) {
    return {
      ...authoritative,
      items: orderTurnItems(
        mergeOrderedById(authoritative?.items, [], mergeThreadItem),
      ),
    };
  }
  const merged = { ...live, ...authoritative };
  const liveItems = canonicalizeAliases
    ? canonicalizeStreamedItems(authoritative?.items, live?.items, onItemAlias)
    : live?.items;
  merged.items = orderTurnItems(
    mergeOrderedById(
      authoritative?.items,
      liveItems,
      mergeThreadItem,
    ),
  );
  if (
    authoritative?.status === "inProgress"
    && live?.status
    && live.status !== "inProgress"
  ) {
    merged.status = live.status;
  }
  return merged;
}

function mergeThreadData(authoritative, live, onItemAlias = null) {
  if (!live) {
    return {
      ...authoritative,
      turns: mergeOrderedById(authoritative?.turns, [], mergeTurnSnapshot),
    };
  }
  const merged = { ...live, ...authoritative };
  merged.turns = mergeOrderedById(
    authoritative?.turns,
    live?.turns,
    (source, cached) => mergeTurnSnapshot(
      source,
      cached,
      (canonical, streamed) => onItemAlias?.(source.id, canonical, streamed),
    ),
  );
  return merged;
}

function pendingUserMatches(pending, item, threadId, turnId) {
  if (!pending || pending.threadId == null || threadId == null) return false;
  if (String(pending.threadId) !== String(threadId)) return false;
  if (item?.id != null && String(pending.id) === String(item.id)) return true;
  const presentation = userMessagePresentation(item?.content);
  return Boolean(
    pending.turnId != null
    && turnId != null
    && String(pending.turnId) === String(turnId)
    && presentation.text === pending.text
    && JSON.stringify(presentation.attachments.map((entry) => entry.path))
      === JSON.stringify((pending.attachments || []).map((entry) => entry.path))
  );
}

function threadContainsPendingUser(thread, pending) {
  return (thread?.turns || []).some((turn) => (
    (turn.items || []).some((item) => (
      item.type === "userMessage"
      && pendingUserMatches(pending, item, thread.id, turn.id)
    ))
  ));
}

function cacheThreadSnapshot(thread) {
  if (!thread?.id) return null;
  rememberChatModel(thread.id, thread.model);
  reconcileSteersFromThread(thread);
  reconcileRequestsFromThread(thread);
  const previous = state.threadCache.get(thread.id);
  const entry = {
    thread,
    generation: state.connectionGeneration,
    lastAccess: Date.now(),
    scrollTop: previous?.scrollTop || 0,
    followPresent: previous?.followPresent ?? true,
    pendingUser: previous?.pendingUser || null,
    itemAliases: previous?.itemAliases || new Map(),
    history: previous?.history || null,
  };
  state.threadCache.set(thread.id, entry);
  rememberThreadQuestions(thread, state.historyChunkBytes > 0);
  pruneThreadCache();
  return entry;
}

function mergeThreadSnapshot(thread) {
  if (!thread?.id) return null;
  rememberChatModel(thread.id, thread.model);
  const previous = state.threadCache.get(thread.id);
  if (!previous) return cacheThreadSnapshot(thread);
  const itemAliases = previous.itemAliases || new Map();
  const entry = {
    ...previous,
    thread: mergeThreadData(thread, previous.thread, (turnId, canonical, streamed) => {
      rememberCachedItemAlias({ itemAliases, thread }, turnId, canonical, streamed);
    }),
    itemAliases,
    generation: state.connectionGeneration,
    lastAccess: Date.now(),
  };
  if (threadContainsPendingUser(entry.thread, entry.pendingUser)) {
    entry.pendingUser = null;
  }
  state.threadCache.set(thread.id, entry);
  rememberThreadQuestions(entry.thread, state.historyChunkBytes > 0);
  reconcileSteersFromThread(entry.thread);
  reconcileRequestsFromThread(entry.thread);
  pruneThreadCache();
  return entry;
}

function cachedThread(threadId, touch = true) {
  const entry = state.threadCache.get(threadId) || null;
  if (entry && touch) entry.lastAccess = Date.now();
  return entry;
}

function cachedItemAliasKey(turnId, itemId) {
  return JSON.stringify([String(turnId), String(itemId)]);
}

function rememberCachedItemAlias(entry, turnId, canonical, streamed) {
  if (turnId == null || canonical?.id == null || streamed?.id == null) return;
  if (!entry.itemAliases) entry.itemAliases = new Map();
  entry.itemAliases.set(
    cachedItemAliasKey(turnId, streamed.id),
    String(canonical.id),
  );
  const recovered = state.messageTimes.get(renderedItemKey(streamed.id, entry.thread.id, turnId));
  if (recovered) rememberMessageTime(canonical.id, entry.thread.id, turnId, recovered);
}

function resolvedCachedItemId(entry, turnId, itemId) {
  if (itemId == null) return itemId;
  if (turnId == null) return String(itemId);
  let resolved = String(itemId);
  const visited = new Set([resolved]);
  while (entry?.itemAliases?.has(cachedItemAliasKey(turnId, resolved))) {
    const next = entry.itemAliases.get(cachedItemAliasKey(turnId, resolved));
    if (visited.has(next)) break;
    resolved = next;
    visited.add(resolved);
  }
  return resolved;
}

function resolvedThreadItemId(threadId, turnId, itemId) {
  return resolvedCachedItemId(cachedThread(threadId, false), turnId, itemId);
}

function saveCurrentThreadView() {
  if (!state.threadId) return;
  const entry = cachedThread(state.threadId, false);
  if (!entry) return;
  entry.scrollTop = ui.messages.scrollTop;
  entry.followPresent = state.followPresent;
}

function threadComposerKey(threadId, selectionId = state.selectionId) {
  return threadId ? `thread:${threadId}` : `new:${selectionId}`;
}

function resetPromptHistoryNavigation() {
  state.promptHistoryIndex = null;
  state.promptHistoryDraft = "";
}

function saveComposerDraft(key = state.composerKey) {
  if (ui.prompt.value) state.composerDrafts.set(key, ui.prompt.value);
  else state.composerDrafts.delete(key);
}

function restoreComposerDraft(key = state.composerKey) {
  ui.prompt.value = state.composerDrafts.get(key) || "";
  ui.prompt.setSelectionRange?.(ui.prompt.value.length, ui.prompt.value.length);
  resetPromptHistoryNavigation();
  if (state.composerAttachmentDrafts.has(key)) {
    state.attachments = state.composerAttachmentDrafts.get(key);
    state.composerAttachmentDrafts.delete(key);
    renderAttachments();
  }
  updateComposerAction();
}

function clearComposerDraft(key = state.composerKey) {
  state.composerDrafts.delete(key);
  if (key === state.composerKey) ui.prompt.value = "";
  resetPromptHistoryNavigation();
  updateComposerAction();
}

function moveComposerDraft(fromKey, toKey) {
  if (fromKey === toKey || !state.composerDrafts.has(fromKey)) return;
  state.composerDrafts.set(toKey, state.composerDrafts.get(fromKey));
  state.composerDrafts.delete(fromKey);
}

function handlePromptInput() {
  resetPromptHistoryNavigation();
  saveComposerDraft();
  updateComposerAction();
  if (state.followPresent) jumpToPresent();
}

function findCachedTurn(entry, turnId) {
  const turns = entry?.thread?.turns || [];
  if (turnId) return turns.find((turn) => turn.id === turnId) || null;
  return turns.at(-1) || null;
}

function cacheTurnUpdate(
  threadId,
  turn,
  fallbackStatus = "inProgress",
  preserveStreamedItems = false,
) {
  const entry = cachedThread(threadId, false);
  rememberTurnModel(threadId, turn?.id, turn?.model);
  if (!entry || !turn?.id) return null;
  if (!Array.isArray(entry.thread.turns)) entry.thread.turns = [];
  let cached = findCachedTurn(entry, turn.id);
  if (!cached) {
    cached = {
      ...turn,
      status: turn.status || fallbackStatus,
      items: orderTurnItems(Array.isArray(turn.items) ? [...turn.items] : []),
    };
    entry.thread.turns.push(cached);
  } else if (
    preserveStreamedItems
    && Array.isArray(cached.items)
    && cached.items.length
  ) {
    const streamedItems = cached.items;
    Object.assign(cached, turn, {
      status: turn.status || fallbackStatus,
      items: streamedItems,
    });
  } else {
    const merged = mergeTurnSnapshot(turn, cached, null, false);
    Object.assign(cached, merged);
  }
  entry.lastAccess = Date.now();
  return cached;
}

function cacheItemUpdate(params) {
  rememberQuestionItem(params);
  reconcilePendingSteer(params.threadId, params.turnId, params.item);
  const entry = cachedThread(params.threadId, false);
  const item = params.item;
  if (!item?.id) return;
  const itemId = resolvedCachedItemId(entry, params.turnId, item.id);
  rememberMessageTime(itemId, params.threadId, params.turnId, nativeMessageTime(item));
  if (!entry) return;
  let turn = findCachedTurn(entry, params.turnId);
  if (!turn && params.turnId) {
    turn = cacheTurnUpdate(params.threadId, {
      id: params.turnId,
      status: "inProgress",
      items: [],
    });
  }
  if (!turn) return;
  if (!Array.isArray(turn.items)) turn.items = [];
  const index = turn.items.findIndex((candidate) => String(candidate.id) === itemId);
  if (index >= 0) {
    const previousQuestions = turn.items[index].questions;
    Object.assign(turn.items[index], item, { id: itemId });
    if (previousQuestions?.length && !item.questions?.length) {
      turn.items[index].questions = previousQuestions;
    }
  }
  else turn.items.push({ ...item, id: itemId });
  if (
    item.type === "userMessage"
    && pendingUserMatches(entry.pendingUser, item, params.threadId, params.turnId)
  ) {
    entry.pendingUser = null;
  }
}

function cachedItem(threadId, turnId, itemId, type) {
  const entry = cachedThread(threadId, false);
  if (!entry) return null;
  let turn = findCachedTurn(entry, turnId);
  if (!turn && turnId) {
    turn = cacheTurnUpdate(threadId, {
      id: turnId,
      status: "inProgress",
      items: [],
    });
  }
  if (!turn) return null;
  if (!Array.isArray(turn.items)) turn.items = [];
  const resolvedItemId = resolvedCachedItemId(entry, turnId, itemId);
  let item = turn.items.find((candidate) => String(candidate.id) === resolvedItemId);
  if (!item) {
    item = { id: resolvedItemId, type };
    turn.items.push(item);
  }
  return item;
}

function appendCachedText(params, type, field = "text") {
  const item = cachedItem(params.threadId, params.turnId, params.itemId, type);
  if (!item) return null;
  item[field] = `${item[field] || ""}${params.delta || ""}`;
  return item;
}

function appendCachedReasoning(params) {
  const item = cachedItem(
    params.threadId,
    params.turnId,
    params.itemId,
    "reasoning",
  );
  if (!item) return;
  if (!Array.isArray(item.summary)) item.summary = [];
  const last = item.summary.at(-1);
  if (last && typeof last === "object") {
    last.text = `${last.text || ""}${params.delta || ""}`;
  } else {
    item.summary.push({ text: params.delta || "" });
  }
}

function setCachedPendingUser(threadId, pending) {
  const entry = cachedThread(threadId, false);
  if (entry) entry.pendingUser = pending;
}

function setPendingUserTurn(threadId, turnId) {
  if (!threadId || !turnId) return false;
  const entry = cachedThread(threadId, false);
  let pending = entry?.pendingUser || null;
  if (!pending && state.pendingUser?.threadId === threadId) {
    pending = state.pendingUser;
  }
  if (!pending) return false;
  if (pending.turnId != null && String(pending.turnId) !== String(turnId)) return false;
  if (entry?.pendingUser) entry.pendingUser.turnId = turnId;
  if (state.pendingUser?.id === pending.id) state.pendingUser.turnId = turnId;
  return true;
}

function reconcileMissingTurnPrefix(params) {
  if (!params?.threadId || !params.turnId) return;
  const entry = cachedThread(params.threadId, false);
  // A paginated turn can intentionally omit its earlier user message. Repeated
  // tool events must not each download the same recent history chunk again.
  if (entry?.history) return;
  const turn = findCachedTurn(entry, params.turnId);
  if (!turn || (turn.items || []).some((item) => item.type === "userMessage")) return;
  const pending = entry?.pendingUser;
  if (
    pending
    && (pending.turnId == null || String(pending.turnId) === String(params.turnId))
  ) return;
  void reconcileThreadHistory(params.threadId);
}

function normalizeChatSettings(value = {}) {
  if (!value || typeof value !== "object") value = {};
  const normalized = emptyChatSettings();
  for (const field of CHAT_SETTING_FIELDS) {
    if (typeof value[field] === "string") normalized[field] = value[field];
  }
  if (!["show", "hide"].includes(normalized.toolActivity)) normalized.toolActivity = "";
  return normalized;
}

function effectiveChatSettings(value = {}) {
  const overrides = normalizeChatSettings(value);
  const effective = normalizeChatSettings(state.chatDefaults);
  if (state.threadId) effective.model = state.chatModels.get(state.threadId) || "";
  for (const field of CHAT_SETTING_FIELDS) {
    if (overrides[field]) effective[field] = overrides[field];
  }
  const model = modelForSettings(effective);
  const efforts = model?.supportedReasoningEfforts || [];
  if (effective.effort && efforts.length
    && !efforts.some((entry) => entry.reasoningEffort === effective.effort)) {
    effective.effort = model.defaultReasoningEffort || "";
  }
  if (model && effective.serviceTier
    && !serviceTierChoices(model).some((tier) => tier.id === effective.serviceTier)) {
    effective.serviceTier = "default";
  }
  if (model?.supportsPersonality === false) effective.personality = "";
  return effective;
}

function currentChatSettings() {
  if (!state.threadId) return state.newThreadSettings;
  if (!state.settingsByThread.has(state.threadId)) {
    state.settingsByThread.set(state.threadId, emptyChatSettings());
  }
  return state.settingsByThread.get(state.threadId);
}

function rememberChatModel(threadId, model) {
  if (!threadId || !validTurnModel(model) || state.chatModels.get(threadId) === model) return;
  state.chatModels.set(threadId, model);
  if (state.threadId === threadId) renderChatSettings();
}

function threadWithModel(result) {
  const thread = result?.thread;
  // Older app-servers expose the resolved model on the resume/start response.
  return thread && !validTurnModel(thread.model) && validTurnModel(result.model)
    ? { ...thread, model: result.model } : thread;
}

function refreshActiveModel(threadId, force = false) {
  if (!state.ready || !state.activeTurns.has(threadId)) return;
  const turnId = state.activeTurns.get(threadId);
  const generation = state.connectionGeneration;
  const previous = state.activeModels.get(threadId);
  if (!force && previous?.turnId === turnId && previous.generation === generation) {
    return previous.promise;
  }
  // A browser selection and a cached thread model can both predate this turn.
  // Read metadata only, once per observed turn; never infer the active model.
  const record = { turnId, generation, pending: true, model: "", effort: "", promise: null };
  state.activeModels.set(threadId, record);
  record.promise = rpc("thread/read", { threadId, includeTurns: false }).then(({ thread }) => {
    if (thread?.id === threadId && thread.status?.type === "active"
      && state.ready && generation === state.connectionGeneration
      && state.activeModels.get(threadId) === record
      && state.activeTurns.has(threadId) && state.activeTurns.get(threadId) === turnId) {
      if (typeof thread.model === "string") record.model = thread.model;
      if (typeof thread.reasoningEffort === "string") record.effort = thread.reasoningEffort;
      rememberChatModel(threadId, record.model);
      rememberTurnModel(threadId, turnId, record.model);
    }
  }).catch(() => {
    // Missing metadata is shown explicitly. Opening settings retries the read.
  }).finally(() => {
    record.pending = false;
    if (state.activeModels.get(threadId) === record && state.ready
      && generation === state.connectionGeneration
      && state.activeTurns.has(threadId) && state.activeTurns.get(threadId) === turnId
      && state.threadId === threadId) renderModelStatus();
  });
  return record.promise;
}

function renderModelStatus() {
  const settings = effectiveChatSettings(currentChatSettings());
  const selected = settings.model;
  const selectedLabel = !selected && state.threadId ? "Chat model" : chatSettingValueLabel("model", selected);
  const unavailable = selected && state.modelsLoaded
    && !state.models.some((model) => model.model === selected || model.id === selected);
  const selectedText = `${selectedLabel}${unavailable ? " (unavailable)" : ""}`;
  const selectedEffort = settings.effort || "default";
  let activeText = "No active turn";
  let activeEffort = "";
  if (state.threadId && !state.ready) {
    activeText = "Not connected";
  } else if (state.activeTurns.has(state.threadId)) {
    refreshActiveModel(state.threadId);
    const record = state.activeModels.get(state.threadId);
    activeText = record.pending ? "Loading…"
      : record.model ? chatSettingValueLabel("model", record.model) : "Unavailable";
    if (!record.pending && record.model) activeEffort = record.effort || "unknown";
  } else if (selectedThreadSubmitting()) {
    activeText = "Starting…";
  }
  // Avoid repeated screen-reader announcements on streamed item updates.
  for (const [node, text] of [[ui.activeModel, activeText], [ui.activeReasoning, activeEffort],
    [ui.settingsActiveModel, `${activeText}${activeEffort ? ` · ${activeEffort} reasoning` : ""}`],
    [ui.selectedModel, selectedText], [ui.selectedReasoning, selectedEffort]]) {
    if (node.textContent !== text) node.textContent = text;
  }
  ui.activeReasoningDetail.hidden = !activeEffort;
  ui.activeModel.title = activeText;
  ui.activeReasoning.title = `Reasoning: ${activeEffort || "unavailable"}`;
  ui.selectedModelStatus.title = `Next new turn: ${selectedText} · ${selectedEffort} reasoning`;
}

function toolActivityIsVisible(threadId = state.threadId) {
  const settings = threadId ? state.settingsByThread.get(threadId) : state.newThreadSettings;
  return (settings?.toolActivity || state.chatDefaults.toolActivity) !== "hide";
}

function syncToolActivityVisibility() {
  const shouldFollow = shouldFollowMessages();
  const hidden = !toolActivityIsVisible();
  for (const node of ui.messages.querySelectorAll(".tool-activity")) node.hidden = hidden;
  presentContentChanged(shouldFollow);
}

function defaultWorkingFolder() {
  return cachedThread(state.threadId, false)?.thread.cwd || state.defaultCwd;
}

function currentWorkingFolder() {
  return currentChatSettings().cwd?.trim() || defaultWorkingFolder();
}

function renderWorkingFolder() {
  ui.cwd.value = currentChatSettings().cwd || defaultWorkingFolder();
  ui.cwd.placeholder = defaultWorkingFolder();
}

function saveWorkingFolder() {
  currentChatSettings().cwd = ui.cwd.value;
  persistChatSettings();
}

function loadStoredChatSettings() {
  if (globalThis.CODEX_WEB_TEST) return;
  try {
    const stored = JSON.parse(localStorage.getItem(CHAT_SETTINGS_STORAGE_KEY) || "{}");
    state.newThreadSettings = normalizeChatSettings(stored.newThread);
    for (const [threadId, settings] of Object.entries(stored.threads || {})) {
      // A previous device-local model must never override the chat's saved model.
      state.settingsByThread.set(threadId, normalizeChatSettings({ ...settings, model: "" }));
    }
  } catch {
    state.newThreadSettings = emptyChatSettings();
    state.settingsByThread.clear();
  }
}

function persistChatSettings() {
  if (globalThis.CODEX_WEB_TEST) return;
  try {
    const threads = Object.fromEntries([...state.settingsByThread.entries()].slice(-200)
      .map(([id, settings]) => [id, { ...settings, model: "" }]));
    localStorage.setItem(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify({
      newThread: state.newThreadSettings,
      threads,
    }));
  } catch {
    // Browser storage can be disabled; server-side sticky settings still work.
  }
}

function modelForSettings(settings) {
  const modelId = settings.model
    || (state.threadId ? state.chatModels.get(state.threadId)
      : state.chatDefaults.model || state.configDefaults.model
        || state.models.find((model) => model.isDefault)?.model);
  return state.models.find((model) => model.model === modelId || model.id === modelId) || null;
}

function chatSettingValueLabel(field, value) {
  if (!value) return UNSET_CHAT_SETTING_LABELS[field] || "App-server setting";
  if (field === "model") {
    return state.models.find((model) => model.model === value || model.id === value)?.displayName
      || value;
  }
  if (field === "serviceTier") {
    const model = modelForSettings(currentChatSettings());
    return serviceTierChoices(model).find((tier) => tier.id === value)?.name || value;
  }
  if (field === "personality") return PERSONALITY_LABELS[value] || value;
  if (field === "summary") return SUMMARY_LABELS[value] || value;
  if (field === "toolActivity") return TOOL_ACTIVITY_LABELS[value] || value;
  if (field === "approvalPolicy") return APPROVAL_POLICY_LABELS[value] || value;
  if (field === "permissions") return PERMISSION_PROFILE_LABELS[value] || value;
  return value;
}

function defaultChatSettingOption(field) {
  if (field === "model" && state.threadId) {
    const model = state.chatModels.get(state.threadId);
    return { value: "", label: model
      ? `Chat model — ${chatSettingValueLabel("model", model)}` : "Chat model — saved on server" };
  }
  const desired = state.chatDefaults[field];
  const effective = effectiveChatSettings({ ...currentChatSettings(), [field]: "" });
  const value = ["effort", "serviceTier"].includes(field) ? effective[field] : desired;
  const source = value !== desired ? "Model default" : "Instance default";
  return {
    value: "",
    label: `${source} — ${chatSettingValueLabel(field, value)}`,
  };
}

function serviceTierChoices(model) {
  return [
    { id: "default", name: "Standard", description: "Standard speed and usage." },
    ...(model?.serviceTiers || []).filter((tier) => tier.id !== "default"),
  ];
}

function fillSelect(select, options, selectedValue) {
  select.replaceChildren();
  for (const entry of options) {
    const option = new Option(entry.label, entry.value);
    option.disabled = Boolean(entry.disabled);
    if (entry.description) option.title = entry.description;
    select.append(option);
  }
  select.value = options.some((entry) => entry.value === selectedValue) ? selectedValue : "";
}

function approvalOptions() {
  const allowed = state.configRequirements?.allowedApprovalPolicies;
  const values = Array.isArray(allowed)
    ? allowed.filter((value) => typeof value === "string")
    : Object.keys(APPROVAL_POLICY_LABELS);
  return [
    defaultChatSettingOption("approvalPolicy"),
    ...values.map((value) => ({ value, label: APPROVAL_POLICY_LABELS[value] || value })),
  ];
}

function permissionOptions() {
  return [
    defaultChatSettingOption("permissions"),
    ...state.permissionProfiles.map((profile) => ({
      value: profile.id,
      label: PERMISSION_PROFILE_LABELS[profile.id] || profile.id,
      description: profile.description,
      disabled: !profile.allowed,
    })),
  ];
}

function renderChatSettings() {
  const settings = currentChatSettings();
  renderWorkingFolder();
  const modelOptions = [
    defaultChatSettingOption("model"),
    ...state.models.map((model) => ({
      value: model.model,
      label: model.displayName,
      description: model.description,
    })),
  ];
  if (settings.model && !state.models.some((model) => model.model === settings.model)) {
    modelOptions.push({
      value: settings.model,
      label: `${settings.model} (unavailable)`,
      disabled: true,
    });
  }
  fillSelect(ui.settingModel, modelOptions, settings.model);

  const model = modelForSettings(settings);
  const efforts = model?.supportedReasoningEfforts || [];
  const effortOptions = [
    defaultChatSettingOption("effort"),
    ...efforts.map((entry) => ({
      value: entry.reasoningEffort,
      label: entry.reasoningEffort,
      description: entry.description,
    })),
  ];
  if (
    model
    && settings.effort
    && !efforts.some((entry) => entry.reasoningEffort === settings.effort)
  ) {
    settings.effort = "";
  }
  fillSelect(ui.settingEffort, effortOptions, settings.effort);

  const tiers = serviceTierChoices(model);
  if (model && settings.serviceTier && !tiers.some((tier) => tier.id === settings.serviceTier)) {
    settings.serviceTier = "";
  }
  fillSelect(ui.settingServiceTier, [
    defaultChatSettingOption("serviceTier"),
    ...tiers.map((tier) => ({ value: tier.id, label: tier.name, description: tier.description })),
  ], settings.serviceTier);
  ui.settingServiceTier.disabled = false;

  const effective = effectiveChatSettings(settings);
  ui.modelHelp.textContent = model ? model.description || "" : (state.threadId && !effective.model
    ? "This chat keeps its saved model. Select another model to change it."
    : state.modelsLoaded ? "This model is unavailable. Refresh models or choose another model." : "");
  ui.effortHelp.textContent = efforts.find(
    (entry) => entry.reasoningEffort === (effective.effort || model?.defaultReasoningEffort),
  )?.description || "";
  ui.serviceTierHelp.textContent = tiers.find(
    (tier) => tier.id === (effective.serviceTier || "default"),
  )?.description || "";

  const personalitySupported = !model || model.supportsPersonality !== false;
  if (!personalitySupported) settings.personality = "";
  fillSelect(ui.settingPersonality, [
    defaultChatSettingOption("personality"),
    ...Object.entries(PERSONALITY_LABELS).map(([value, label]) => ({ value, label })),
  ], settings.personality);
  ui.settingPersonality.disabled = !personalitySupported;

  fillSelect(ui.settingSummary, [
    defaultChatSettingOption("summary"),
    ...Object.entries(SUMMARY_LABELS).map(([value, label]) => ({ value, label })),
  ], settings.summary);
  fillSelect(ui.settingToolActivity, [
    defaultChatSettingOption("toolActivity"),
    ...Object.entries(TOOL_ACTIVITY_LABELS).map(([value, label]) => ({ value, label })),
  ], settings.toolActivity);
  fillSelect(ui.settingApproval, approvalOptions(), settings.approvalPolicy);
  if (
    state.permissionProfilesLoaded
    && settings.permissions
    && !state.permissionProfiles.some(
      (profile) => profile.id === settings.permissions && profile.allowed,
    )
  ) {
    settings.permissions = "";
  }
  fillSelect(ui.settingPermissions, permissionOptions(), settings.permissions);

  const count = CHAT_SETTING_FIELDS.filter((field) => settings[field]).length;
  const unavailable = !personalitySupported ? " Personality is unavailable for this model." : "";
  const modelNote = state.threadId
    ? "The chat model follows the last-used model across devices. A new choice is saved when the next turn starts."
    : "Instance defaults apply wherever Default is selected.";
  ui.settingsNote.textContent = `${count || "No"} override${count === 1 ? "" : "s"} set. ${modelNote} Tool activity visibility changes immediately. Other changes apply to the next new turn, not replies sent while Codex works. Settings remain with this chat.${unavailable}`;
  renderModelStatus();
  persistChatSettings();
}

function saveChatSettingsFromControls() {
  const settings = currentChatSettings();
  const previousToolActivity = settings.toolActivity;
  for (const select of ui.settingsFields.querySelectorAll("select[data-setting]")) {
    settings[select.dataset.setting] = select.value;
  }
  renderChatSettings();
  if (settings.toolActivity !== previousToolActivity) syncToolActivityVisibility();
}

function turnSettingsParams(settings) {
  const params = {};
  for (const field of CHAT_SETTING_FIELDS) {
    if (field === "toolActivity") continue; // Browser display only, never an app-server parameter.
    const value = field === "cwd" ? settings.cwd?.trim() : settings[field];
    if (value) params[field] = value;
  }
  return params;
}

function threadSettingsParams(settings) {
  const params = turnSettingsParams(settings);
  delete params.effort;
  delete params.summary;
  return params;
}

function setSettingsOpen(open, moveFocus = true) {
  state.settingsOpen = Boolean(open);
  ui.settingsToggle.setAttribute("aria-expanded", String(state.settingsOpen));
  if (state.settingsOpen) {
    refreshActiveModel(state.threadId, true);
    renderModelStatus();
    if (!ui.settingsDialog.open) {
      if (typeof ui.settingsDialog.showModal === "function") ui.settingsDialog.showModal();
      else ui.settingsDialog.setAttribute("open", "");
    }
  } else if (ui.settingsDialog.open && typeof ui.settingsDialog.close === "function") {
    ui.settingsDialog.close();
  } else {
    ui.settingsDialog.removeAttribute("open");
  }
  if (moveFocus) (state.settingsOpen ? ui.cwd : ui.settingsToggle).focus();
}

function closeSettingsForChatChange(threadId) {
  if (threadId !== state.threadId && state.settingsOpen) {
    setSettingsOpen(false, false);
  }
}

async function refreshPermissionProfiles() {
  if (!state.ready) return;
  try {
    const result = await rpc("permissionProfile/list", {
      cwd: currentWorkingFolder(),
    });
    state.permissionProfiles = result?.data || [];
    state.permissionProfilesLoaded = true;
    renderChatSettings();
  } catch (error) {
    notice(`Permission settings unavailable: ${error.message}`);
  }
}

async function loadChatSettingsCatalog() {
  if (state.settingsCatalogRequest?.socket === state.ws) {
    return state.settingsCatalogRequest.promise;
  }
  const request = { socket: state.ws, promise: null };
  state.settingsCatalogRequest = request;
  ui.refreshModels.disabled = true;
  ui.modelCatalogStatus.textContent = "Refreshing models…";
  request.promise = refreshChatSettingsCatalog(request);
  return request.promise;
}

async function listAvailableModels() {
  const models = new Map();
  const cursors = new Set();
  let cursor;
  do {
    const page = await rpc("model/list", {
      limit: 100, includeHidden: false, ...(cursor ? { cursor } : {}),
    });
    if (!Array.isArray(page?.data)) throw new Error("Invalid model catalog response");
    for (const model of page.data) {
      if (typeof model.model !== "string" || !model.model) {
        throw new Error("Invalid model catalog entry");
      }
      if (!model.hidden) models.set(model.model, model);
    }
    cursor = page.nextCursor;
    if (cursor) {
      if (typeof cursor !== "string" || cursors.has(cursor) || cursors.size >= 100) {
        throw new Error("Invalid model catalog pagination");
      }
      cursors.add(cursor);
    }
  } while (cursor);
  return [...models.values()];
}

async function refreshChatSettingsCatalog(request) {
  try {
    const [models, config, requirements, profiles] = await Promise.allSettled([
      listAvailableModels(),
      rpc("config/read", { includeLayers: false }),
      rpc("configRequirements/read", {}),
      rpc("permissionProfile/list", { cwd: currentWorkingFolder() }),
    ]);
    if (state.ws !== request.socket || state.settingsCatalogRequest !== request) return;
    if (models.status === "fulfilled") {
      state.models = models.value;
      state.modelsLoaded = true;
      ui.modelCatalogStatus.textContent = `${state.models.length} models available. Speed and reasoning options depend on the model.`;
    } else {
      ui.modelCatalogStatus.textContent = `Could not refresh models: ${models.reason.message}. Previous choices are unchanged.`;
    }
    if (config.status === "fulfilled") state.configDefaults = config.value?.config || {};
    if (requirements.status === "fulfilled") {
      state.configRequirements = requirements.value?.requirements || null;
    }
    if (profiles.status === "fulfilled") {
      state.permissionProfiles = profiles.value?.data || [];
      state.permissionProfilesLoaded = true;
    }
    renderChatSettings();
    if (!state.models.length && models.status === "rejected") {
      notice(`Model settings unavailable: ${models.reason.message}`);
    }
  } finally {
    if (state.settingsCatalogRequest === request) {
      state.settingsCatalogRequest = null;
      ui.refreshModels.disabled = !state.ready;
    }
  }
}

function sidebarIsMobile() {
  return Boolean(
    globalThis.window?.matchMedia?.("(max-width: 760px)")?.matches,
  );
}

function sidebarViewportWidth() {
  const width = Number(globalThis.window?.innerWidth);
  return Number.isFinite(width) && width > 0 ? width : 1280;
}

function sidebarMaxWidth(viewportWidth = sidebarViewportWidth()) {
  const available = Number(viewportWidth) - MIN_CHAT_WIDTH;
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, available));
}

function clampSidebarWidth(value, viewportWidth = sidebarViewportWidth()) {
  const parsed = Number(value);
  const width = Number.isFinite(parsed) ? parsed : DEFAULT_SIDEBAR_WIDTH;
  return Math.round(
    Math.max(MIN_SIDEBAR_WIDTH, Math.min(sidebarMaxWidth(viewportWidth), width)),
  );
}

function normalizeSidebarPreferredWidth(value) {
  const parsed = Number(value);
  const width = Number.isFinite(parsed) ? parsed : DEFAULT_SIDEBAR_WIDTH;
  return Math.round(
    Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, width)),
  );
}

function sidebarStorageGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function sidebarStorageSet(key, value) {
  try {
    globalThis.localStorage?.setItem(key, String(value));
  } catch {
    // Layout controls still work when storage is unavailable.
  }
}

function renderSidebarWidth(width) {
  state.sidebarWidth = width;
  ui.shell.style.setProperty("--sidebar-width", `${width}px`);
  ui.sidebarResizer.setAttribute("aria-valuenow", String(width));
  ui.sidebarResizer.setAttribute("aria-valuetext", `${width} pixels`);
  ui.sidebarResizer.setAttribute("aria-valuemax", String(sidebarMaxWidth()));
  return width;
}

function setSidebarWidth(value, persist = false) {
  const width = clampSidebarWidth(value);
  state.sidebarPreferredWidth = width;
  renderSidebarWidth(width);
  if (persist) sidebarStorageSet(SIDEBAR_WIDTH_STORAGE_KEY, width);
  return width;
}

function applyPreferredSidebarWidth() {
  return renderSidebarWidth(clampSidebarWidth(state.sidebarPreferredWidth));
}

function syncSidebarVisibility() {
  const mobile = sidebarIsMobile();
  const sidebarHidden = mobile && !state.sidebarOpen;
  const contentCollapsed = !mobile && state.sidebarCollapsed;
  ui.sidebar.classList.toggle("open", mobile && state.sidebarOpen);
  ui.shell.classList.toggle(
    "sidebar-collapsed",
    !mobile && state.sidebarCollapsed,
  );
  ui.sidebarScrim.hidden = !(mobile && state.sidebarOpen);
  ui.sidebarScrim.inert = !(mobile && state.sidebarOpen);
  if (ui.sidebarScrim.inert) ui.sidebarScrim.setAttribute("aria-hidden", "true");
  else ui.sidebarScrim.removeAttribute("aria-hidden");
  ui.sidebarSwipeEdge.hidden = !mobile || state.sidebarOpen;
  ui.sidebar.inert = sidebarHidden;
  ui.chat.inert = mobile && state.sidebarOpen;
  if (sidebarHidden) ui.sidebar.setAttribute("aria-hidden", "true");
  else ui.sidebar.removeAttribute("aria-hidden");
  ui.sidebarContent.hidden = contentCollapsed;
  ui.sidebarContent.inert = contentCollapsed;
  if (contentCollapsed) ui.sidebarContent.setAttribute("aria-hidden", "true");
  else ui.sidebarContent.removeAttribute("aria-hidden");
  ui.sidebarResizer.hidden = mobile || state.sidebarCollapsed;
  ui.sidebarResizer.setAttribute("aria-hidden", String(ui.sidebarResizer.hidden));
  ui.sidebarResizer.setAttribute(
    "tabindex",
    ui.sidebarResizer.hidden ? "-1" : "0",
  );
  ui.sidebarToggle.hidden = mobile;
  ui.sidebarToggle.setAttribute("aria-hidden", String(mobile));
  ui.sidebarToggle.setAttribute("tabindex", mobile ? "-1" : "0");
  ui.sidebarToggle.setAttribute(
    "aria-expanded",
    String(!state.sidebarCollapsed),
  );
  const toggleLabel = state.sidebarCollapsed
    ? "Expand conversations sidebar"
    : "Collapse conversations sidebar";
  ui.sidebarToggle.setAttribute("aria-label", toggleLabel);
  ui.sidebarToggle.title = toggleLabel;
  for (const button of [ui.menu, ui.searchMenu]) {
    button.hidden = !mobile;
    button.setAttribute("aria-hidden", String(!mobile));
    button.setAttribute("tabindex", mobile ? "0" : "-1");
    button.setAttribute("aria-expanded", String(state.sidebarOpen));
    button.setAttribute(
      "aria-label",
      state.sidebarOpen ? "Close conversations" : "Open conversations",
    );
    button.title = state.sidebarOpen
      ? "Close conversations"
      : "Open conversations";
    button.textContent = "Chats";
  }
}

function setSidebarOpen(open, moveFocus = true) {
  const nextOpen = Boolean(open);
  if (nextOpen) cancelSidebarSwipe();
  state.sidebarOpen = nextOpen;
  syncSidebarVisibility();
  if (moveFocus && sidebarIsMobile()) {
    const returnTarget = state.searchOpen ? ui.searchMenu : ui.menu;
    (state.sidebarOpen ? ui.closeSidebar : returnTarget).focus();
  }
}

function setSidebarCollapsed(collapsed, persist = true) {
  const activeElement = globalThis.document?.activeElement;
  const focusWillHide = Boolean(
    collapsed
    && activeElement
    && (
      activeElement === ui.sidebarResizer
      || activeElement === ui.newThread
      || activeElement === ui.searchChats
      || activeElement === ui.threads
      || ui.threads.contains(activeElement)
      || ui.sidebarContent.contains(activeElement)
    ),
  );
  if (focusWillHide) ui.sidebarToggle.focus();
  state.sidebarCollapsed = Boolean(collapsed);
  if (persist) {
    sidebarStorageSet(SIDEBAR_COLLAPSED_STORAGE_KEY, state.sidebarCollapsed);
  }
  syncSidebarVisibility();
}

function toggleSidebar() {
  if (sidebarIsMobile()) {
    setSidebarOpen(!state.sidebarOpen);
  } else {
    setSidebarCollapsed(!state.sidebarCollapsed);
  }
}

function sidebarSwipeDeltas(event) {
  return {
    horizontal: Number(event.clientX) - state.sidebarSwipeStartX,
    vertical: Math.abs(Number(event.clientY) - state.sidebarSwipeStartY),
  };
}

function sidebarSwipeShouldOpen(event) {
  const { horizontal, vertical } = sidebarSwipeDeltas(event);
  return (
    Number.isFinite(horizontal)
    && Number.isFinite(vertical)
    && horizontal >= SIDEBAR_SWIPE_OPEN_DISTANCE
    && horizontal >= vertical * SIDEBAR_SWIPE_DIRECTION_RATIO
  );
}

function mobileSidebarWidth() {
  const renderedWidth = Number(ui.sidebar.getBoundingClientRect?.().width);
  if (Number.isFinite(renderedWidth) && renderedWidth > 0) return renderedWidth;
  return Math.min(sidebarViewportWidth() * 0.86, 320);
}

function beginSidebarSwipeDrag() {
  state.sidebarSwipeDragging = true;
  ui.sidebar.classList.add("sidebar-swiping");
  ui.sidebarScrim.classList.add("sidebar-swiping");
  ui.sidebarScrim.hidden = false;
}

function renderSidebarSwipe(event) {
  const { horizontal } = sidebarSwipeDeltas(event);
  const width = mobileSidebarWidth();
  const progress = Math.max(0, Math.min(1, horizontal / width));
  const translate = Math.min(0, -width + Math.max(0, horizontal));
  ui.sidebar.style.setProperty("--sidebar-swipe-translate", `${translate}px`);
  ui.sidebarScrim.style.setProperty("--sidebar-swipe-opacity", String(progress));
  return progress;
}

function startSidebarSwipe(event) {
  if (
    !sidebarIsMobile()
    || state.sidebarOpen
    || state.sidebarSwipePointerId !== null
    || event.isPrimary === false
    || (event.button !== undefined && event.button !== 0)
  ) {
    return;
  }
  const clientX = Number(event.clientX);
  const clientY = Number(event.clientY);
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
  state.sidebarSwipePointerId = event.pointerId ?? 1;
  state.sidebarSwipeStartX = clientX;
  state.sidebarSwipeStartY = clientY;
  if (event.pointerId !== undefined) {
    ui.sidebarSwipeEdge.setPointerCapture?.(event.pointerId);
  }
}

function moveSidebarSwipe(event) {
  if (
    state.sidebarSwipePointerId === null
    || (event.pointerId ?? 1) !== state.sidebarSwipePointerId
  ) {
    return;
  }
  const { horizontal, vertical } = sidebarSwipeDeltas(event);
  if (!Number.isFinite(horizontal) || !Number.isFinite(vertical)) return;
  if (!state.sidebarSwipeDragging) {
    if (
      horizontal < SIDEBAR_SWIPE_DRAG_START_DISTANCE
      || horizontal < vertical * SIDEBAR_SWIPE_DIRECTION_RATIO
    ) {
      return;
    }
    beginSidebarSwipeDrag();
  }
  event.preventDefault?.();
  renderSidebarSwipe(event);
}

function finishSidebarSwipe(event) {
  if (
    state.sidebarSwipePointerId === null
    || (event.pointerId ?? 1) !== state.sidebarSwipePointerId
  ) {
    return;
  }
  const shouldOpen = (
    event.type !== "pointercancel"
    && state.sidebarSwipeDragging
    && sidebarSwipeShouldOpen(event)
  );
  if (state.sidebarSwipeDragging) event.preventDefault?.();
  settleSidebarSwipe(shouldOpen);
}

function releaseSidebarSwipePointer() {
  const pointerId = state.sidebarSwipePointerId;
  state.sidebarSwipePointerId = null;
  state.sidebarSwipeStartX = 0;
  state.sidebarSwipeStartY = 0;
  if (pointerId === null) return;
  try {
    if (
      typeof ui.sidebarSwipeEdge.hasPointerCapture !== "function"
      || ui.sidebarSwipeEdge.hasPointerCapture(pointerId)
    ) {
      ui.sidebarSwipeEdge.releasePointerCapture?.(pointerId);
    }
  } catch {
    // Capture may already be gone when the browser dispatches lostpointercapture.
  }
}

function clearSidebarSwipePresentation() {
  ui.sidebar.classList.remove("sidebar-swiping");
  ui.sidebarScrim.classList.remove("sidebar-swiping");
  ui.sidebar.style.removeProperty("--sidebar-swipe-translate");
  ui.sidebarScrim.style.removeProperty("--sidebar-swipe-opacity");
}

function settleSidebarSwipe(open) {
  const wasDragging = state.sidebarSwipeDragging;
  releaseSidebarSwipePointer();
  state.sidebarSwipeDragging = false;
  state.sidebarOpen = Boolean(open);
  syncSidebarVisibility();
  if (wasDragging) void ui.sidebar.offsetWidth;
  clearSidebarSwipePresentation();
  if (open && sidebarIsMobile()) ui.closeSidebar.focus();
}

function cancelSidebarSwipe() {
  if (state.sidebarSwipePointerId === null && !state.sidebarSwipeDragging) return;
  settleSidebarSwipe(false);
}

function handleSidebarSwipeCaptureLoss(event) {
  if (
    state.sidebarSwipePointerId !== null
    && (event.pointerId ?? 1) === state.sidebarSwipePointerId
  ) {
    cancelSidebarSwipe();
  }
}

function handleSidebarScrimClick(event) {
  event.preventDefault?.();
  if (sidebarIsMobile() && state.sidebarOpen) setSidebarOpen(false);
}

function handleSidebarScrimPointerDown(event) {
  if (
    event.isPrimary === false
    || (event.button !== undefined && event.button !== 0)
  ) {
    return;
  }
  handleSidebarScrimClick(event);
}

function sidebarPointerWidth(event) {
  const left = ui.shell.getBoundingClientRect?.().left || 0;
  return Number(event.clientX) - left;
}

function startSidebarResize(event) {
  if (
    sidebarIsMobile()
    || state.sidebarCollapsed
    || (event.button !== undefined && event.button !== 0)
  ) {
    return;
  }
  event.preventDefault?.();
  state.sidebarResizePointerId = event.pointerId ?? 1;
  ui.shell.classList.add("sidebar-resizing");
  if (event.pointerId !== undefined) {
    ui.sidebarResizer.setPointerCapture?.(event.pointerId);
  }
  setSidebarWidth(sidebarPointerWidth(event));
}

function moveSidebarResize(event) {
  if (
    state.sidebarResizePointerId === null
    || (event.pointerId ?? 1) !== state.sidebarResizePointerId
  ) {
    return;
  }
  event.preventDefault?.();
  setSidebarWidth(sidebarPointerWidth(event));
}

function finishSidebarResize(event) {
  if (
    state.sidebarResizePointerId === null
    || (event.pointerId ?? 1) !== state.sidebarResizePointerId
  ) {
    return;
  }
  if (event.type !== "pointercancel") {
    setSidebarWidth(sidebarPointerWidth(event));
  }
  cancelSidebarResize(true);
}

function cancelSidebarResize(persist = false) {
  if (state.sidebarResizePointerId === null) return;
  const pointerId = state.sidebarResizePointerId;
  state.sidebarResizePointerId = null;
  ui.shell.classList.remove("sidebar-resizing");
  try {
    if (
      typeof ui.sidebarResizer.hasPointerCapture !== "function"
      || ui.sidebarResizer.hasPointerCapture(pointerId)
    ) {
      ui.sidebarResizer.releasePointerCapture?.(pointerId);
    }
  } catch {
    // Capture may already be gone when the browser dispatches lostpointercapture.
  }
  if (persist) {
    sidebarStorageSet(SIDEBAR_WIDTH_STORAGE_KEY, state.sidebarPreferredWidth);
  }
}

function handleSidebarCaptureLoss(event) {
  if (
    state.sidebarResizePointerId !== null
    && (event.pointerId ?? 1) === state.sidebarResizePointerId
  ) {
    cancelSidebarResize(true);
  }
}

function resizeSidebarFromKeyboard(event) {
  if (sidebarIsMobile() || state.sidebarCollapsed) return;
  const widths = {
    ArrowLeft: state.sidebarWidth - SIDEBAR_KEYBOARD_STEP,
    ArrowRight: state.sidebarWidth + SIDEBAR_KEYBOARD_STEP,
    Home: MIN_SIDEBAR_WIDTH,
    End: sidebarMaxWidth(),
  };
  if (!(event.key in widths)) return;
  event.preventDefault?.();
  setSidebarWidth(widths[event.key], true);
}

function initializeSidebarLayout() {
  const savedWidth = sidebarStorageGet(SIDEBAR_WIDTH_STORAGE_KEY);
  state.sidebarPreferredWidth = normalizeSidebarPreferredWidth(
    savedWidth ?? DEFAULT_SIDEBAR_WIDTH,
  );
  applyPreferredSidebarWidth();
  state.sidebarCollapsed = (
    sidebarStorageGet(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true"
  );
  syncSidebarVisibility();
}

function syncSidebarBreakpoint() {
  const activeElement = globalThis.document?.activeElement;
  const moveFocus = Boolean(
    activeElement
    && (
      activeElement === ui.sidebarResizer
      || activeElement === ui.closeSidebar
      || activeElement === ui.sidebarToggle
      || activeElement === ui.menu
      || activeElement === ui.searchMenu
      || ui.sidebar.contains(activeElement)
    )
  );
  cancelSidebarResize(true);
  cancelSidebarSwipe();
  state.sidebarOpen = false;
  applyPreferredSidebarWidth();
  syncSidebarVisibility();
  if (moveFocus) {
    (sidebarIsMobile()
      ? (state.searchOpen ? ui.searchMenu : ui.menu)
      : ui.sidebarToggle
    ).focus();
  }
}

function setSearchOpen(open, moveFocus = true) {
  state.searchOpen = Boolean(open);
  if (!state.searchOpen && state.searchAbortController) {
    state.searchAbortController.abort();
    state.searchAbortController = null;
    state.searchRequestId += 1;
    setSearchBusy(false);
    setSearchStatus("Search stopped. Search again to finish checking your history.");
  }
  ui.chat.classList.toggle("search-active", state.searchOpen);
  ui.searchView.hidden = !state.searchOpen;
  ui.searchChats.setAttribute("aria-pressed", String(state.searchOpen));
  if (state.searchOpen && state.settingsOpen) setSettingsOpen(false, false);
  if (!moveFocus) return;
  if (state.searchOpen) {
    ui.searchQuery.focus();
    return;
  }
  const mobile = sidebarIsMobile();
  if (mobile) ui.menu.focus();
  else if (state.sidebarCollapsed) ui.sidebarToggle.focus();
  else ui.searchChats.focus();
}

function setSearchStatus(text, kind = "") {
  ui.searchStatus.textContent = text;
  ui.searchStatus.className = `search-status${kind ? ` ${kind}` : ""}`;
}

function setSearchBusy(busy) {
  ui.searchResults.setAttribute("aria-busy", String(Boolean(busy)));
  // A new query can replace an in-progress search.
  ui.searchSubmit.disabled = false;
  ui.searchSubmit.textContent = "Search";
}

function searchValue(objects, keys) {
  for (const object of objects) {
    if (!object || typeof object !== "object") continue;
    for (const key of keys) {
      const value = object[key];
      if (value !== undefined && value !== null && value !== "") return value;
    }
  }
  return null;
}

function searchText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return inputText(value);
  if (value && typeof value === "object") {
    return searchText(value.text ?? value.content ?? value.value ?? "");
  }
  return value === undefined || value === null ? "" : String(value);
}

function parseSearchDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  let parsed;
  if (typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim()))) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    parsed = new Date(Math.abs(numeric) < 1e12 ? numeric * 1000 : numeric);
  } else if (typeof value === "string" && value.trim()) {
    parsed = new Date(value);
  } else {
    return null;
  }
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeSearchRole(value) {
  const role = String(value || "").toLowerCase();
  if (["user", "human", "you"].includes(role)) return "user";
  if (["assistant", "agent", "codex"].includes(role)) return "assistant";
  return role || "message";
}

function normalizeSearchResult(raw) {
  const message = raw?.message && typeof raw.message === "object" ? raw.message : null;
  const thread = raw?.thread && typeof raw.thread === "object" ? raw.thread : null;
  const objects = [raw, message];
  const threadId = searchValue([raw, message, thread], ["threadId", "thread_id"])
    ?? searchValue([thread], ["id"]);
  const itemId = searchValue(objects, [
    "itemId",
    "item_id",
    "messageId",
    "message_id",
  ]) ?? searchValue([message], ["id"]);
  const turnId = searchValue(objects, ["turnId", "turn_id"]);
  const title = searchText(searchValue([raw, thread], [
    "threadTitle",
    "thread_title",
    "title",
    "name",
    "preview",
  ])) || "Untitled thread";
  const role = normalizeSearchRole(searchValue(objects, [
    "role",
    "messageRole",
    "message_role",
    "author",
  ]));
  const text = searchText(searchValue(objects, ["text", "content", "body"]));
  const snippet = searchText(searchValue(objects, [
    "snippet",
    "excerpt",
    "preview",
  ])) || text || "No preview available.";
  const matchedText = searchText(searchValue(objects, [
    "matchedText",
    "matched_text",
  ]));

  let dateSource = String(searchValue([raw], [
    "timestampSource",
    "timestamp_source",
    "dateSource",
    "date_source",
  ]) || "").toLowerCase();
  let dateValue = searchValue([message, raw], [
    "messageCreatedAt",
    "message_created_at",
    "messageTimestamp",
    "message_timestamp",
  ]);
  if (dateValue === null) {
    dateValue = searchValue([message, raw], ["timestamp", "createdAt", "created_at", "date"]);
  }
  if (dateValue === null) {
    dateValue = searchValue([raw, thread], [
      "threadUpdatedAt",
      "thread_updated_at",
      "updatedAt",
      "updated_at",
      "threadCreatedAt",
      "thread_created_at",
      "createdAt",
      "created_at",
    ]);
    dateSource = "thread";
  }
  if (!dateSource) dateSource = "message";

  return {
    raw,
    threadId: threadId === null ? "" : String(threadId),
    itemId: itemId === null ? "" : String(itemId),
    turnId: turnId === null ? "" : String(turnId),
    title,
    role,
    text,
    snippet,
    matchedText,
    date: parseSearchDate(dateValue),
    dateSource: dateSource.includes("thread") || dateSource.includes("turn")
      ? dateSource
      : "message",
  };
}

function normalizeSearchResponse(payload) {
  const rows = Array.isArray(payload)
    ? payload
    : (Array.isArray(payload?.results)
      ? payload.results
      : (Array.isArray(payload?.data?.results) ? payload.data.results : (payload?.data || [])));
  const results = Array.isArray(rows)
    ? rows.filter((row) => row && typeof row === "object").map(normalizeSearchResult)
    : [];
  const totalValue = Array.isArray(payload)
    ? results.length
    : searchValue([payload], ["total", "totalCount", "total_count", "count"]);
  const numericTotal = Number(totalValue);
  const total = Number.isFinite(numericTotal) && numericTotal >= 0
    ? Math.max(numericTotal, results.length)
    : results.length;
  const truncated = !Array.isArray(payload) && Boolean(
    payload?.truncated
    || payload?.hasMore
    || payload?.has_more
    || total > results.length,
  );
  const skippedValue = Array.isArray(payload?.skippedThreads)
    ? payload.skippedThreads.length
    : Number(payload?.skippedThreads ?? payload?.skipped_threads ?? 0);
  const skippedThreads = Number.isFinite(skippedValue) && skippedValue > 0 ? skippedValue : 0;
  const partial = !Array.isArray(payload) && Boolean(payload?.partial || skippedThreads);
  const searching = payload?.done === false;
  const scannedThreads = Math.max(0, Number(payload?.scannedThreads) || 0);
  const totalThreads = Math.max(scannedThreads, Number(payload?.totalThreads) || 0);
  return { results, total, truncated, partial, skippedThreads, searching, scannedThreads, totalThreads };
}

function formatSearchDate(date) {
  if (!date) return "Date unavailable";
  try {
    return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return date.toLocaleString();
  }
}

function appendHighlightedText(container, text, query) {
  const source = String(text || "");
  const needle = String(query || "").trim();
  if (!needle) {
    container.textContent = source;
    return;
  }
  const exactMatch = source.includes(needle);
  const foldedSource = exactMatch ? source : source.toLocaleLowerCase();
  const foldedNeedle = exactMatch ? needle : needle.toLocaleLowerCase();
  let cursor = 0;
  let marks = 0;
  while (cursor < source.length && marks < 50) {
    const match = foldedSource.indexOf(foldedNeedle, cursor);
    if (match < 0) break;
    if (match > cursor) {
      const before = document.createElement("span");
      before.textContent = source.slice(cursor, match);
      container.append(before);
    }
    const mark = document.createElement("mark");
    mark.textContent = source.slice(match, match + needle.length);
    container.append(mark);
    cursor = match + needle.length;
    marks += 1;
  }
  if (cursor < source.length) {
    const after = document.createElement("span");
    after.textContent = source.slice(cursor);
    container.append(after);
  }
}

function searchItemText(item) {
  if (!item) return "";
  if (item.type === "userMessage") return inputText(item.content);
  return searchText(item.text ?? item.content ?? "");
}

function locateSearchItem(result, query) {
  if (result.itemId) {
    const exactKey = result.turnId
      ? renderedItemKey(result.itemId, result.threadId, result.turnId)
      : [...state.items.entries()].find(([, item]) => (
        String(item.itemId) === String(result.itemId)
        && String(item.threadId) === String(result.threadId)
      ))?.[0];
    if (exactKey && state.items.has(exactKey)) {
      return { itemKey: exactKey, exact: true };
    }
  }
  const entry = cachedThread(result.threadId, false);
  if (!entry) return null;
  let turns = entry.thread?.turns || [];
  if (result.turnId) {
    const matchingTurn = turns.find((turn) => String(turn.id) === result.turnId);
    if (matchingTurn) turns = [matchingTurn];
  }
  let candidates = turns.flatMap((turn) => (turn.items || []).map((item) => ({
    item,
    itemKey: renderedItemKey(item?.id, result.threadId, turn.id),
  }))).filter(({ item, itemKey }) => (
    item?.id && state.items.has(itemKey) && ["userMessage", "agentMessage"].includes(item.type)
  ));
  const type = result.role === "user"
    ? "userMessage"
    : (result.role === "assistant" ? "agentMessage" : "");
  const roleCandidates = type
    ? candidates.filter(({ item }) => item.type === type)
    : [];
  if (roleCandidates.length) candidates = roleCandidates;
  const needle = String(query || "").trim().toLocaleLowerCase();
  const textMatch = needle
    ? candidates.find(({ item }) => searchItemText(item).toLocaleLowerCase().includes(needle))
    : null;
  const selected = textMatch || candidates[0];
  return selected ? { itemKey: selected.itemKey, exact: false } : null;
}

function focusSearchItem(itemKey) {
  const node = state.items.get(itemKey)?.node;
  if (!node) return false;
  node.setAttribute("tabindex", "-1");
  node.classList.add("search-match");
  node.scrollIntoView?.({ behavior: "smooth", block: "center" });
  node.focus({ preventScroll: true });
  window.setTimeout(() => {
    node.classList.remove("search-match");
    node.removeAttribute("tabindex");
  }, SEARCH_MATCH_HIGHLIGHT_MS);
  return true;
}

function isSearchSelectionCurrent(threadId, selectionId) {
  return state.threadId === threadId && state.selectionId === selectionId;
}

async function openSearchResult(result, query, link) {
  if (!state.ready) {
    setSearchStatus("Chats are reconnecting. Try opening this result again in a moment.", "error");
    return;
  }
  link.setAttribute("aria-disabled", "true");
  let selectionId = null;
  try {
    setSearchOpen(false, false);
    setSidebarOpen(false, false);
    const opening = openThread(result.threadId);
    selectionId = state.selectionId;
    await opening;
    if (!isSearchSelectionCurrent(result.threadId, selectionId)) return;
    if (!cachedThread(result.threadId, false)) {
      if (!ui.notice.textContent) notice("Unable to load this conversation.");
      return;
    }
    let match = locateSearchItem(result, query);
    while (!match?.exact && cachedThread(result.threadId, false)?.history?.cursor) {
      if (!await loadOlderHistory(result.threadId)) break;
      if (!isSearchSelectionCurrent(result.threadId, selectionId)) return;
      match = locateSearchItem(result, query);
    }
    if (match && focusSearchItem(match.itemKey)) {
      notice(match.exact ? "" : "Opened the matching turn; the exact message position was unavailable.");
    } else {
      notice("Opened the conversation; the exact matching message could not be positioned.");
    }
  } catch (error) {
    if (selectionId !== null && !isSearchSelectionCurrent(result.threadId, selectionId)) return;
    notice(error.message || "Unable to open this search result.");
  } finally {
    if (result.threadId) link.removeAttribute("aria-disabled");
  }
}

function renderSearchResults(response, query) {
  state.searchResults = response.results;
  const shown = response.results.length;
  let summary;
  if (response.searching) {
    summary = `Searching… ${response.total.toLocaleString()} matching conversation${response.total === 1 ? "" : "s"} found so far.`;
    if (response.totalThreads) {
      summary += ` Checked ${response.scannedThreads.toLocaleString()} of ${response.totalThreads.toLocaleString()} conversations.`;
    }
    if (response.truncated) summary += ` Showing ${shown.toLocaleString()} results.`;
  } else if (!shown) {
    summary = `No conversations found for “${query}”.`;
  } else if (response.truncated || response.total > shown) {
    summary = `Showing ${shown.toLocaleString()} of ${response.total.toLocaleString()} matching conversations. Refine your search or date range to narrow the results.`;
  } else {
    summary = `${response.total.toLocaleString()} matching conversation${response.total === 1 ? "" : "s"} found.`;
  }
  if (response.partial) {
    const skipped = response.skippedThreads
      ? `${response.skippedThreads.toLocaleString()} conversation${response.skippedThreads === 1 ? "" : "s"}`
      : "Some conversations";
    summary += ` ${skipped} could not be searched.`;
  }
  setSearchStatus(summary, response.searching ? "loading" : (response.partial ? "error" : (shown ? "" : "empty")));

  const nextNodes = new Map();
  const focused = ui.searchResults.contains(document.activeElement) ? document.activeElement : null;
  for (const [index, result] of response.results.entries()) {
    const key = JSON.stringify([query, result.threadId, result.turnId, result.itemId,
      result.title, result.snippet, result.matchedText, result.date, result.dateSource]);
    const item = state.searchResultNodes.get(key) || createSearchResult(result, query);
    nextNodes.set(key, item);
    const current = ui.searchResults.children[index];
    if (current !== item) {
      if (current) ui.searchResults.insertBefore(item, current);
      else ui.searchResults.append(item);
    }
  }
  for (const [key, item] of state.searchResultNodes) {
    if (!nextNodes.has(key)) item.remove();
  }
  state.searchResultNodes = nextNodes;
  if (focused && document.activeElement !== focused && ui.searchResults.contains(focused)) {
    focused.focus({ preventScroll: true });
  }
}

function createSearchResult(result, query) {
  const item = ui.searchResultTemplate.content.firstElementChild.cloneNode(true);
  const link = item.querySelector("a");
  if (result.threadId) link.setAttribute("href", threadHref(result.threadId));
  else link.setAttribute("aria-disabled", "true");

  item.querySelector(".search-result-title").textContent = result.title;

  const snippet = item.querySelector(".search-result-snippet");
  appendHighlightedText(snippet, result.snippet, result.matchedText || query);

  const meta = item.querySelector(".search-result-meta");
  if (result.date) {
    const time = document.createElement("time");
    time.setAttribute("datetime", result.date.toISOString());
    time.textContent = formatSearchDate(result.date);
    meta.append(time);
  } else {
    meta.textContent = "Date unavailable";
  }
  if (result.dateSource !== "message") {
    const fallback = document.createElement("span");
    const turnTime = result.dateSource.includes("turn");
    fallback.className = "search-result-fallback";
    fallback.textContent = turnTime ? " · turn time" : " · conversation date";
    fallback.title = turnTime
      ? "An exact message timestamp was unavailable; this is the matching turn's timestamp."
      : "An exact message timestamp was unavailable; this is the conversation's timestamp.";
    meta.append(fallback);
  }
  if (!result.threadId) meta.textContent += " · conversation unavailable";

  link.addEventListener("click", (event) => {
    if (!plainPrimaryClick(event)) return;
    event.preventDefault();
    if (link.getAttribute("aria-disabled") === "true") return;
    openSearchResult(result, query, link);
  });
  return item;
}

function validateSearchDates() {
  ui.searchFrom.removeAttribute("aria-invalid");
  ui.searchTo.removeAttribute("aria-invalid");
  if (!ui.searchFrom.value || !ui.searchTo.value || ui.searchFrom.value <= ui.searchTo.value) {
    return true;
  }
  ui.searchFrom.setAttribute("aria-invalid", "true");
  ui.searchTo.setAttribute("aria-invalid", "true");
  ui.searchResults.replaceChildren();
  setSearchStatus("The start date must be on or before the end date.", "error");
  return false;
}

async function performSearch(event) {
  event?.preventDefault?.();
  state.searchAbortController?.abort();
  state.searchAbortController = null;
  const requestId = ++state.searchRequestId;
  state.searchResults = [];
  state.searchResultNodes.clear();
  ui.searchResults.replaceChildren();
  const query = ui.searchQuery.value.trim();
  if (!query) {
    setSearchBusy(false);
    ui.searchResults.replaceChildren();
    setSearchStatus("Enter a word or phrase to search your chat history.");
    ui.searchQuery.focus();
    return;
  }
  if (!validateSearchDates()) {
    setSearchBusy(false);
    return;
  }

  const controller = new AbortController();
  state.searchAbortController = controller;
  setSearchBusy(true);
  ui.searchResults.replaceChildren();
  setSearchStatus(`Searching for “${query}”…`, "loading");

  const params = { q: query, sort: ui.searchSort.value || "newest" };
  if (ui.searchFrom.value) params.from = ui.searchFrom.value;
  if (ui.searchTo.value) params.to = ui.searchTo.value;
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone) params.timezone = timezone;
  } catch {
    // Date filtering remains available in environments without an IANA time zone.
  }
  try {
    const response = await fetch("/api/search", {
      method: "POST",
      cache: "no-store",
      headers: { Accept: "application/x-ndjson, application/json", "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    if (response.ok && response.headers?.get("Content-Type")?.includes("application/x-ndjson")) {
      await readSearchStream(response, (payload) => {
        if (requestId !== state.searchRequestId) return;
        renderSearchResults(normalizeSearchResponse(payload), query);
      });
      return;
    }
    let payload;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }
    if (!response.ok) {
      const errorMessage = typeof payload.error === "string"
        ? payload.error
        : (payload.error?.message || payload.message);
      throw new Error(errorMessage || `Search failed (${response.status})`);
    }
    if (requestId !== state.searchRequestId) return;
    renderSearchResults(normalizeSearchResponse(payload), query);
  } catch (error) {
    if (error.name === "AbortError" || requestId !== state.searchRequestId) return;
    const keptResults = state.searchResults.length
      ? " Results found so far are shown. Search again to finish checking your history."
      : "";
    setSearchStatus((error.message || "Search is temporarily unavailable.") + keptResults, "error");
  } finally {
    if (requestId === state.searchRequestId) {
      state.searchAbortController = null;
      setSearchBusy(false);
    }
  }
}

async function readSearchStream(response, onUpdate) {
  const reader = response.body
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  let buffer = "";
  function acceptLine(line) {
    const payload = JSON.parse(line);
    if (payload?.error) throw new Error(payload.error);
    if (!Array.isArray(payload?.results) || typeof payload.done !== "boolean") {
      throw new Error("Invalid search response.");
    }
    onUpdate(payload);
    return payload.done;
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += value || "";
      let newline;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line && acceptLine(line)) return;
      }
      if (done) {
        if (buffer.trim() && acceptLine(buffer.trim())) return;
        throw new Error("Search ended before all conversations were checked.");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function clearSearch() {
  state.searchAbortController?.abort();
  state.searchAbortController = null;
  state.searchRequestId += 1;
  state.searchResults = [];
  state.searchResultNodes.clear();
  ui.searchForm.reset();
  ui.searchFrom.removeAttribute("aria-invalid");
  ui.searchTo.removeAttribute("aria-invalid");
  ui.searchResults.replaceChildren();
  setSearchBusy(false);
  setSearchStatus("Enter a word or phrase to search your chat history.");
  ui.searchQuery.focus();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function renderAttachments() {
  ui.attachments.replaceChildren();
  ui.attachments.hidden = state.attachments.length === 0;
  state.attachments.forEach((attachment, index) => {
    const chip = document.createElement("span");
    chip.className = "attachment";
    chip.title = attachment.path;
    const kind = document.createElement("span");
    kind.className = "attachment-kind";
    kind.textContent = attachment.image ? "image" : "file";
    const name = document.createElement("span");
    name.className = "attachment-name";
    name.textContent = `${attachment.name} · ${formatBytes(attachment.size)}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${attachment.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      state.attachments.splice(index, 1);
      renderAttachments();
    });
    chip.append(kind, name, remove);
    ui.attachments.append(chip);
  });
  updateComposerAction();
}

async function uploadFiles(fileList) {
  const files = [...fileList].filter((file) => file.size >= 0);
  if (!files.length || selectedThreadSubmitting() || selectedThreadForking()
    || (selectedThreadBusy() && !selectedTurnId()) || state.uploading) return;

  const limits = state.uploadLimits;
  if (limits && state.attachments.length + files.length > limits.maxFiles) {
    notice(`At most ${limits.maxFiles} attachments are allowed.`);
    return;
  }
  const oversized = limits && files.find((file) => file.size > limits.maxBytes);
  if (oversized) {
    notice(`${oversized.name} exceeds the ${formatBytes(limits.maxBytes)} limit.`);
    return;
  }
  const totalBytes = [
    ...state.attachments.map((attachment) => attachment.size),
    ...files.map((file) => file.size),
  ].reduce((total, size) => total + size, 0);
  if (limits && totalBytes > limits.maxTotalBytes) {
    notice(`Attachments exceed the ${formatBytes(limits.maxTotalBytes)} total limit.`);
    return;
  }

  state.uploading = true;
  updateControls();
  notice(`Uploading ${files.length} file${files.length === 1 ? "" : "s"}…`);
  const form = new FormData();
  for (const file of files) form.append("files", file, file.name);

  try {
    const response = await fetch("/api/uploads", { method: "POST", body: form });
    let result;
    try {
      result = await response.json();
    } catch {
      result = {};
    }
    if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);
    state.attachments.push(...(result.files || []));
    renderAttachments();
    notice("");
  } catch (error) {
    notice(error.message);
  } finally {
    state.uploading = false;
    ui.fileInput.value = "";
    updateControls();
  }
}

function buildTurnInput(text, attachments) {
  // Text references preserve original filenames; localImage only retains a path.
  const referencedAttachments = attachments;
  let prompt = text.trim();
  if (referencedAttachments.length) {
    const references = referencedAttachments
      .map((attachment) => `- ${attachment.name}: ${attachment.path}`)
      .join("\n");
    const plural = referencedAttachments.length === 1 ? "" : "s";
    if (prompt) {
      prompt = `${prompt}\n\n${ATTACHED_FILES_HEADING}\n${references}`;
    } else {
      prompt = [
        `Please inspect the attached file${plural}.`,
        "",
        ATTACHED_FILES_HEADING,
        references,
      ].join("\n");
    }
  }

  const input = [];
  if (prompt) input.push({ type: "text", text: prompt });
  for (const attachment of attachments) {
    if (attachment.image) input.push({ type: "localImage", path: attachment.path });
  }
  return input;
}

function pendingPromptText(text) {
  return text.trim();
}

function send(message) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    throw new Error("Codex connection is not open");
  }
  state.ws.send(JSON.stringify(message));
}

function rpc(method, params = {}, timeoutMs = 60000, auditSource = "") {
  const id = state.nextId++;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      state.pending.delete(id);
      reject(new Error(`${method} timed out`));
    }, timeoutMs);
    state.pending.set(id, { resolve, reject, timer, method });
    try {
      const request = { method, id, params };
      if (auditSource) request._codexWebAudit = { source: auditSource };
      send(request);
    } catch (error) {
      window.clearTimeout(timer);
      state.pending.delete(id);
      reject(error);
    }
  });
}

function notify(method, params = {}) {
  send({ method, params });
}

function respond(id, result = null, error = null) {
  send(error ? { id, error } : { id, result });
}

function failPending(message) {
  for (const pending of state.pending.values()) {
    window.clearTimeout(pending.timer);
    pending.reject(new Error(message));
  }
  state.pending.clear();
}

async function connect() {
  window.clearTimeout(state.reconnectTimer);
  setStatus("connecting", "connecting");
  state.ready = false;
  updateControls();

  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${scheme}//${location.host}/ws`);
  state.ws = socket;

  socket.addEventListener("open", async () => {
    try {
      await rpc("initialize", {
        clientInfo: {
          name: "codex_web",
          title: "Codex Web",
          version: APP_VERSION,
        },
        capabilities: { experimentalApi: true },
      });
      notify("initialized", {});
      state.connectionGeneration += 1;
      state.ready = true;
      setStatus("connected", "online");
      accountControls?.connectionChanged(true);
      notice("");
      updateControls();
      void refreshUsageLimits();
      const listing = state.startupThreadList
        ? state.startupThreadList.then((loaded) => loaded === false && state.ready ? refreshThreads() : undefined)
        : loadPinnedThreads(false).then(refreshThreads);
      state.startupThreadList = null;
      // A slow model catalog or a long pinned-chat listing must not delay the
      // selected conversation. The HTTP sidebar may already be loading.
      await Promise.all([
        loadChatSettingsCatalog(),
        listing.then(() => refreshThreadQuestions(state.threads)),
        state.threadId ? openThread(state.threadId, false) : Promise.resolve(),
      ]);
    } catch (error) {
      notice(error.message);
      socket.close();
    }
  });

  socket.addEventListener("message", (event) => {
    try {
      handleMessage(JSON.parse(event.data));
    } catch (error) {
      notice(`Bad server message: ${error.message}`);
    }
  });

  socket.addEventListener("close", () => {
    if (state.ws !== socket) return;
    state.ready = false;
    renderSidebarUsage(null);
    accountControls?.connectionChanged(false);
    window.clearTimeout(state.usageRefreshTimer);
    state.activeTurns.clear();
    state.activeCompactions.clear();
    state.activeModels.clear();
    state.liveThreadStatuses.clear();
    state.threadQuestionReads.clear();
    state.threadRefreshId += 1;
    state.submittingThreads.clear();
    state.submittingViews.clear();
    disconnectRequests();
    failPending("Connection closed");
    state.threadReconciliations.clear();
    setStatus("offline", "offline");
    updateControls();
    state.reconnectTimer = window.setTimeout(connect, 1800);
  });

  socket.addEventListener("error", () => {
    notice("Unable to reach the Codex backend");
  });
}

function handleMessage(message) {
  if (Object.hasOwn(message, "id") && !message.method) {
    const pending = state.pending.get(message.id);
    if (!pending) return;
    window.clearTimeout(pending.timer);
    state.pending.delete(message.id);
    if (message.error) {
      if (["turn/start", "turn/steer", "thread/start", "thread/resume"].includes(pending.method)) {
        observeUsageLimitError(message.error);
      }
      accountControls?.observeError(message.error, pending.method);
      const error = new Error(message.error.message || "Codex request failed");
      error.data = message.error.data;
      error.codexErrorInfo = message.error.codexErrorInfo;
      pending.reject(error);
    }
    else pending.resolve(message.result);
    return;
  }

  if (!message.method) return;
  if (Object.hasOwn(message, "id")) {
    handleServerRequest(message);
  } else {
    handleNotification(message.method, message.params || {});
  }
}

function reconcileThreadHistory(threadId) {
  const cached = cachedThread(threadId, false);
  if (!state.ready || !threadId || !cached) return Promise.resolve(cached);

  const current = state.threadReconciliations.get(threadId);
  if (current) {
    current.queued = true;
    return current.promise;
  }

  const reconciliation = { queued: false, promise: null };
  reconciliation.promise = (async () => {
    let entry = cached;
    do {
      reconciliation.queued = false;
      const generation = state.connectionGeneration;
      if (state.historyChunkBytes) {
        entry = await refreshPagedHistory(threadId) || entry;
        continue;
      }
      const result = await rpc("thread/resume", { threadId });
      if (
        generation !== state.connectionGeneration
        || !result?.thread
        || !cachedThread(threadId, false)
      ) break;
      const selected = state.threadId === threadId;
      if (selected) saveCurrentThreadView();
      entry = mergeThreadSnapshot(threadWithModel(result)) || entry;
      if (selected && state.threadId === threadId) renderCachedThread(entry);
    } while (reconciliation.queued && state.ready);
    return entry;
  })().catch((error) => {
    globalThis.console?.warn?.(`Unable to reconcile thread ${threadId}:`, error);
    return null;
  }).finally(() => {
    if (state.threadReconciliations.get(threadId) === reconciliation) {
      state.threadReconciliations.delete(threadId);
    }
  });
  state.threadReconciliations.set(threadId, reconciliation);
  return reconciliation.promise;
}

function handleNotification(method, params) {
  accountControls?.notification(method, params);
  switch (method) {
    case "codex-web/pins/updated":
      if (applyPinnedThreads(params)) void refreshThreads();
      return;
    case "account/rateLimits/updated":
      applyUsageLimits(params, { notification: true });
      if (state.usageLimitWarning) void refreshUsageLimits();
      return;
    case "account/updated":
      // This event also covers plan changes and does not identify the account.
      // Keep its warning until a fresh read confirms recovery or a new account.
      state.usageRevision += 1;
      renderSidebarUsage(null);
      if (params.authMode === null) {
        state.usageAccountId = null;
        setUsageLimitWarning(null);
      }
      void refreshUsageLimits();
      return;
    case "codex-web/connected":
      return;
    case "codex-web/error":
      notice(params.message || "Proxy error");
      return;
    case "thread/started":
      if (params.thread?.id) showStartedThread(params.thread);
      refreshThreads();
      return;
    case "thread/name/updated":
      if (cachedThread(params.threadId, false) && params.name) {
        cachedThread(params.threadId, false).thread.name = params.name;
      }
      refreshThreads();
      return;
    case "thread/archived":
      state.provisionalThreads.delete(params.threadId);
      refreshThreads();
      return;
    case "thread/deleted":
      removeRequestsForTurn(params.threadId);
      state.liveThreadStatuses.delete(params.threadId);
      state.activeCompactions.delete(params.threadId);
      state.activeTurns.delete(params.threadId);
      state.activeModels.delete(params.threadId);
      state.chatModels.delete(params.threadId);
      state.provisionalThreads.delete(params.threadId);
      state.threadCache.delete(params.threadId);
      state.threadQuestionTurns.delete(params.threadId);
      state.threadReconciliations.delete(params.threadId);
      state.composerDrafts.delete(threadComposerKey(params.threadId));
      state.composerAttachmentDrafts.delete(threadComposerKey(params.threadId));
      state.promptHistoryByThread.delete(params.threadId);
      state.promptHistoryIndexesByThread.delete(params.threadId);
      refreshThreads();
      return;
    case "thread/status/changed":
      rememberThreadStatus(params.threadId, params.status);
      if (params.status?.type === "active") {
        if (!state.activeTurns.has(params.threadId)) {
          state.activeTurns.set(params.threadId, null);
        }
      } else {
        state.activeTurns.delete(params.threadId);
        state.activeModels.delete(params.threadId);
        state.threadQuestionTurns.delete(params.threadId);
        removeRequestsForTurn(params.threadId);
      }
      renderThreads(state.threads);
      updateControls();
      refreshThreads();
      return;
    case "turn/started":
      {
        const summary = state.threadQuestionTurns.get(params.threadId);
        const previous = summary?.turn;
        const turn = cacheTurnUpdate(params.threadId, params.turn || {})
          || (previous?.id === params.turn?.id ? mergeTurnSnapshot(params.turn, previous, null, false) : params.turn);
        if (turn?.id) rememberThreadQuestions(
          { id: params.threadId, turns: [{ ...turn, status: "inProgress" }] }, summary?.turnId === turn.id,
        );
        const hasLocalPrompt = setPendingUserTurn(params.threadId, params.turn?.id);
        if (!hasLocalPrompt) void reconcileThreadHistory(params.threadId);
      }
      setThreadActivity(params.threadId, params.turn?.id);
      refreshThreads();
      return;
    case "turn/completed":
      observeUsageLimitError(params.turn?.error);
      // item/* notifications are the ordering authority for a live turn. The
      // completion snapshot can omit live-only tools and use canonical IDs, so
      // replacing the streamed sequence here would move those tools after the
      // final answer before the alias-aware reconciliation runs.
      cacheTurnUpdate(params.threadId, params.turn || {}, "completed", true);
      removeRequestsForTurn(params.threadId, params.turn?.id);
      clearThreadActivity(params.threadId);
      void reconcileThreadHistory(params.threadId);
      refreshThreads();
      return;
    case "item/started":
      if (params.item?.type === "contextCompaction") {
        state.activeCompactions.set(params.threadId, { turnId: params.turnId, itemId: params.item.id });
        setThreadActivity(params.threadId, params.turnId);
        return;
      }
      cacheItemUpdate(params);
      reconcileMissingTurnPrefix(params);
      if (params.threadId === state.threadId) {
        renderItem(params.item, false, params.threadId, params.turnId);
        updateControls();
      }
      return;
    case "item/completed":
      if (params.item?.type === "contextCompaction") {
        const active = state.activeCompactions.get(params.threadId);
        if (active && active.turnId === params.turnId && active.itemId === params.item.id) {
          state.activeCompactions.delete(params.threadId);
        }
        // Older servers assign a different ID to the saved marker. Paint the
        // notification now and let history supply the single cached copy.
        void reconcileThreadHistory(params.threadId);
      } else {
        cacheItemUpdate(params);
        reconcileMissingTurnPrefix(params);
      }
      rememberThreadPrompt(params.threadId, params.item);
      if (params.threadId === state.threadId) {
        renderItem(params.item, true, params.threadId, params.turnId);
        updateControls();
      }
      return;
    case "item/agentMessage/delta":
      {
        const item = appendCachedText(params, "agentMessage");
        reconcileMissingTurnPrefix(params);
        if (params.threadId === state.threadId) {
          upsertMessage(
            resolvedThreadItemId(params.threadId, params.turnId, params.itemId),
            "agent",
            params.delta,
            true,
            params.threadId,
            params.turnId,
            null,
            item?.phase,
          );
        }
      }
      return;
    case "item/plan/delta":
      appendCachedText(params, "plan");
      reconcileMissingTurnPrefix(params);
      if (params.threadId === state.threadId) {
        upsertActivity(
          resolvedThreadItemId(params.threadId, params.turnId, params.itemId),
          "plan",
          params.delta,
          true,
          params.threadId,
          params.turnId,
        );
      }
      return;
    case "item/reasoning/summaryTextDelta":
      appendCachedReasoning(params);
      reconcileMissingTurnPrefix(params);
      if (params.threadId === state.threadId) {
        upsertActivity(
          resolvedThreadItemId(params.threadId, params.turnId, params.itemId),
          "reasoning",
          params.delta,
          true,
          params.threadId,
          params.turnId,
        );
      }
      return;
    case "item/commandExecution/outputDelta":
      appendCachedText(params, "commandExecution", "aggregatedOutput");
      reconcileMissingTurnPrefix(params);
      if (params.threadId === state.threadId) {
        upsertToolActivity(
          resolvedThreadItemId(params.threadId, params.turnId, params.itemId),
          "command",
          params.delta,
          true,
          params.threadId,
          params.turnId,
        );
      }
      return;
    case "serverRequest/resolved":
      removeRequest(params.requestId);
      return;
    case "error":
      observeUsageLimitError(params.error || params);
      notice(params.message || params.error?.message || method);
      return;
    case "warning":
      notice(params.message || params.error?.message || method);
      return;
    default:
      return;
  }
}

function clearMessages() {
  globalThis.CodexMarkdown?.closeExpandedTable?.(false);
  for (const entry of state.items.values()) {
    if (entry.renderFrame && globalThis.window?.cancelAnimationFrame) {
      window.cancelAnimationFrame(entry.renderFrame);
    }
  }
  ui.thinkingIndicator.hidden = true;
  ui.messages.setAttribute("aria-busy", "false");
  ui.messages.replaceChildren(ui.thinkingIndicator);
  state.items.clear();
  state.pendingUser = null;
  state.followPresent = true;
  rememberMessagesScrollTop();
  ui.jumpPresent.hidden = true;
}

function removeEmpty() {
  ui.messages.querySelector(".empty")?.remove();
}

function currentMessagesScrollTop() {
  const maximum = Math.max(0, ui.messages.scrollHeight - ui.messages.clientHeight);
  return Math.min(maximum, Math.max(0, ui.messages.scrollTop));
}

function messagesAtPresent(threshold = PRESENT_THRESHOLD_PX) {
  const maximum = Math.max(0, ui.messages.scrollHeight - ui.messages.clientHeight);
  return maximum - currentMessagesScrollTop() <= threshold;
}

function rememberMessagesScrollTop() {
  state.lastMessagesScrollTop = currentMessagesScrollTop();
}

function stopFollowingPresent() {
  state.followPresent = false;
  ui.jumpPresent.hidden = false;
}

function shouldFollowMessages() {
  // A streamed update can run after scrollTop changes but before the queued
  // scroll event. Detect that upward move before deciding to pin the viewport.
  const scrollTop = currentMessagesScrollTop();
  const movedUp = scrollTop < state.lastMessagesScrollTop - SCROLL_DIRECTION_EPSILON_PX;
  if (movedUp && !messagesAtPresent(SCROLL_DIRECTION_EPSILON_PX)) {
    state.lastMessagesScrollTop = scrollTop;
    stopFollowingPresent();
  }
  return state.followPresent && messagesAtPresent();
}

function handleMessagesScroll() {
  const scrollTop = currentMessagesScrollTop();
  const movedUp = scrollTop < state.lastMessagesScrollTop - SCROLL_DIRECTION_EPSILON_PX;
  const movedDown = scrollTop > state.lastMessagesScrollTop + SCROLL_DIRECTION_EPSILON_PX;
  state.lastMessagesScrollTop = scrollTop;

  if (
    (movedUp && !messagesAtPresent(SCROLL_DIRECTION_EPSILON_PX))
    || !messagesAtPresent()
  ) {
    stopFollowingPresent();
  } else if (state.followPresent || movedDown) {
    state.followPresent = true;
    ui.jumpPresent.hidden = true;
  }
  if (movedUp && scrollTop <= HISTORY_SCROLL_THRESHOLD_PX) void loadOlderHistory();
}

function handleMessagesWheel(event) {
  if (event.deltaY < 0) {
    // Wheel intent arrives before the browser necessarily exposes a new
    // scrollTop, so detach synchronously rather than racing the next delta.
    rememberMessagesScrollTop();
    stopFollowingPresent();
    if (currentMessagesScrollTop() <= HISTORY_SCROLL_THRESHOLD_PX) void loadOlderHistory();
  }
}

function handleMessagesTouchStart(event) {
  state.messagesTouchY = event.touches?.[0]?.clientY ?? null;
  rememberMessagesScrollTop();
}

function handleMessagesTouchMove(event) {
  const touchY = event.touches?.[0]?.clientY;
  if (touchY == null) return;
  if (
    state.messagesTouchY != null
    && touchY > state.messagesTouchY + SCROLL_DIRECTION_EPSILON_PX
  ) {
    rememberMessagesScrollTop();
    stopFollowingPresent();
    if (currentMessagesScrollTop() <= HISTORY_SCROLL_THRESHOLD_PX) void loadOlderHistory();
  }
  state.messagesTouchY = touchY;
}

function handleMessagesTouchEnd() {
  state.messagesTouchY = null;
}

function jumpToPresent() {
  state.followPresent = true;
  ui.jumpPresent.hidden = true;
  ui.messages.scrollTop = ui.messages.scrollHeight;
  rememberMessagesScrollTop();
}

function presentContentChanged(shouldFollow = state.followPresent) {
  if (state.renderTarget) return;
  if (globalThis.CodexMarkdown?.isTableExpanded?.()) shouldFollow = false;
  if (shouldFollow && state.followPresent) {
    jumpToPresent();
  } else {
    stopFollowingPresent();
  }
}

function appendMessageNode(node) {
  const target = state.renderTarget || ui.messages;
  if (target === ui.messages && ui.thinkingIndicator.parentNode === ui.messages) {
    ui.messages.insertBefore(node, ui.thinkingIndicator);
  } else {
    target.append(node);
  }
}

function attachmentDownloadUrl(attachment) {
  const params = new URLSearchParams({ path: String(attachment?.path || "") });
  if (attachment?.name) params.set("name", String(attachment.name));
  return `/api/attachments?${params.toString()}`;
}

function attachmentPreviewUrl(attachment) {
  const params = new URLSearchParams({
    path: String(attachment?.path || ""),
    preview: "1",
  });
  if (attachment?.name) params.set("name", String(attachment.name));
  return `/api/attachments?${params.toString()}`;
}

function attachmentNameFromPath(value, fallback = "attachment") {
  let name = String(value || "").split(/[\\/]/).at(-1) || fallback;
  try {
    name = decodeURIComponent(name.replace(/%(?![0-9a-f]{2})/gi, "%25"));
  } catch {
    // Keep the path segment as-is if it is not valid percent-encoding.
  }
  return name.replace(/^[0-9a-f]{12}-/i, "") || fallback;
}

function normalizeMessageAttachments(attachments = []) {
  const normalized = [];
  const indexes = new Map();
  for (const value of attachments || []) {
    const path = String(value?.path || "");
    if (!path) continue;
    const attachment = {
      image: Boolean(value?.image),
      name: String(value?.name || attachmentNameFromPath(path)),
      path,
    };
    const existingIndex = indexes.get(path);
    if (existingIndex === undefined) {
      indexes.set(path, normalized.length);
      normalized.push(attachment);
      continue;
    }
    const existing = normalized[existingIndex];
    existing.image = existing.image || attachment.image;
    if (!existing.name) existing.name = attachment.name;
  }
  return normalized;
}

function renderMessageAttachments(entry) {
  entry.attachmentList.replaceChildren();
  entry.attachmentList.hidden = entry.attachments.length === 0;
  for (const attachment of entry.attachments) {
    const link = document.createElement("a");
    link.className = attachment.image
      ? "attachment message-attachment image-attachment"
      : "attachment message-attachment";
    link.setAttribute("href", attachmentDownloadUrl(attachment));
    link.setAttribute("download", attachment.name);
    link.setAttribute("aria-label", `Download ${attachment.name}`);
    link.title = `Download ${attachment.name}`;

    if (attachment.image) {
      const preview = document.createElement("img");
      preview.className = "attachment-preview";
      preview.setAttribute("src", attachmentPreviewUrl(attachment));
      preview.setAttribute("alt", "");
      preview.setAttribute("loading", "lazy");
      preview.setAttribute("decoding", "async");
      link.append(preview);
    }

    const label = document.createElement("span");
    label.className = "attachment-label";
    const kind = document.createElement("span");
    kind.className = "attachment-kind";
    kind.textContent = attachment.image ? "image" : "file";
    const name = document.createElement("span");
    name.className = "attachment-name";
    name.textContent = attachment.name;
    const action = document.createElement("span");
    action.className = "attachment-download";
    action.setAttribute("aria-hidden", "true");
    action.textContent = "↓";
    label.append(kind, name, action);
    link.append(label);
    entry.attachmentList.append(link);
  }
}

function renderedItemKey(itemId, threadId = state.threadId, turnId = null) {
  // App-server item counters can restart, so an item ID is only safe within
  // its turn. Scoping the DOM key prevents a new turn from updating an old node.
  if (threadId == null || turnId == null) return String(itemId);
  return JSON.stringify([String(threadId), String(turnId), String(itemId)]);
}

function loadMessageTimes() {
  const times = new Map();
  try {
    const stored = JSON.parse(localStorage.getItem(MESSAGE_TIMES_STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return times;
    for (const record of stored.slice(-MESSAGE_TIMES_LIMIT)) {
      if (!Array.isArray(record)) continue;
      const [key, at, source] = record;
      if (typeof key !== "string" || key.length > 1024
        || typeof at !== "number" || !Number.isFinite(at)
        || Number.isNaN(new Date(at).getTime())
        || source !== "message") continue;
      times.set(key, { at, source });
    }
  } catch {
    // Timestamps still work when browser storage is unavailable.
  }
  return times;
}

function rememberMessageTime(itemId, threadId, turnId, time) {
  if (itemId == null || threadId == null || turnId == null || !time || time.source !== "message") return null;
  const key = renderedItemKey(itemId, threadId, turnId);
  const previous = state.messageTimes.get(key);
  if (previous?.at === time.at) return previous;
  state.messageTimes.set(key, time);
  while (state.messageTimes.size > MESSAGE_TIMES_LIMIT) {
    state.messageTimes.delete(state.messageTimes.keys().next().value);
  }
  try {
    localStorage.setItem(MESSAGE_TIMES_STORAGE_KEY, JSON.stringify(
      [...state.messageTimes].map(([itemKey, value]) => [itemKey, value.at, value.source]),
    ));
  } catch {
    // Keep session timestamps even if the browser cannot persist them.
  }
  return time;
}

function nativeMessageTime(item) {
  if (item?.timestampSource && item.timestampSource !== "message") return null;
  for (const value of [item?.createdAt, item?.timestamp, item?.startedAt, item?.startedAtMs, item?.completedAtMs]) {
    // Date-only or timezone-less strings cannot establish an exact instant.
    if (typeof value === "string" && !/^\d+(\.\d+)?$/.test(value.trim())
      && !/T.+(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) continue;
    const date = parseSearchDate(value);
    if (date) return { at: date.getTime(), source: "message" };
  }
  return null;
}

function itemMessageTime(itemId, threadId, turnId, item = null) {
  item ||= findCachedTurn(cachedThread(threadId, false), turnId)?.items?.find((candidate) => String(candidate.id) === String(itemId));
  const native = nativeMessageTime(item);
  if (native) return native;
  return state.messageTimes.get(renderedItemKey(itemId, threadId, turnId)) || null;
}

function turnModelKey(threadId, turnId) {
  return JSON.stringify([threadId, turnId]);
}

function validTurnModel(model) {
  return typeof model === "string" && model.trim().length > 0 && model.length <= 256;
}

function loadTurnModels() {
  const models = new Map();
  try {
    const stored = JSON.parse(localStorage.getItem(TURN_MODELS_STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return models;
    for (const record of stored.slice(-TURN_MODELS_LIMIT)) {
      if (!Array.isArray(record)) continue;
      const [key, model] = record;
      if (typeof key !== "string" || key.length > 1024 || !validTurnModel(model)) continue;
      models.set(key, model);
    }
  } catch {
    // Confirmed models still work within this page when storage is unavailable.
  }
  return models;
}

function rememberTurnModel(threadId, turnId, model) {
  if (!threadId || !turnId || !validTurnModel(model)) return;
  const key = turnModelKey(threadId, turnId);
  if (state.turnModels.get(key) === model) return;
  state.turnModels.set(key, model);
  while (state.turnModels.size > TURN_MODELS_LIMIT) {
    state.turnModels.delete(state.turnModels.keys().next().value);
  }
  try {
    localStorage.setItem(TURN_MODELS_STORAGE_KEY, JSON.stringify([...state.turnModels]));
  } catch {
    // Retain the confirmed value in memory if persistence is disabled or full.
  }
  for (const entry of state.items.values()) {
    if (entry.threadId === threadId && entry.turnId === turnId) renderMessageModel(entry);
  }
}

function renderMessageModel(entry) {
  if (!entry.modelLabel) return;
  const turn = findCachedTurn(cachedThread(entry.threadId, false), entry.turnId);
  const model = validTurnModel(turn?.model) ? turn.model
    : state.turnModels.get(turnModelKey(entry.threadId, entry.turnId));
  entry.modelLabel.textContent = model ? chatSettingValueLabel("model", model) : "Model unavailable";
  entry.modelLabel.title = model ? `Model used for this turn: ${model}`
    : "The model used for this turn was not recorded. It cannot be inferred from current settings.";
}

function renderMessageTimestamp(entry, time) {
  const key = time ? `${time.at}:${time.source}` : "unavailable";
  if (entry.timestampKey === key) return;
  entry.timestampKey = key;
  const label = entry.timestamp;
  const date = time && new Date(time.at);
  if (!date || Number.isNaN(date.getTime()) || time.source !== "message") {
    label.hidden = true;
    label.textContent = "";
    for (const attribute of ["datetime", "data-timestamp-source", "title", "aria-label"]) {
      label.removeAttribute(attribute);
    }
  } else {
    label.hidden = false;
    label.dateTime = date.toISOString();
    label.dataset.timestampSource = time.source;
    label.textContent = MESSAGE_TIME_FORMAT.format(date);
    label.title = `Message time: ${MESSAGE_TIME_DETAIL_FORMAT.format(date)}`;
    label.setAttribute("aria-label", label.title);
  }
}

function renderMessageBody(entry, role) {
  if (role !== "agent") {
    if (entry.renderFrame && globalThis.window?.cancelAnimationFrame) {
      window.cancelAnimationFrame(entry.renderFrame);
    }
    entry.renderFrame = null;
    entry.body.classList.add("plain-text");
    entry.body.textContent = entry.text;
    return;
  }

  const renderMarkdown = globalThis.CodexMarkdown?.render;
  if (typeof renderMarkdown !== "function") {
    entry.body.classList.add("plain-text");
    entry.body.textContent = entry.text;
    return;
  }

  const commit = () => {
    const shouldFollow = shouldFollowMessages();
    entry.renderFrame = null;
    entry.body.classList.remove("plain-text");
    if (globalThis.CodexMarkdown?.renderInto) globalThis.CodexMarkdown.renderInto(entry.body, entry.text);
    else entry.body.replaceChildren(renderMarkdown(entry.text));
    presentContentChanged(shouldFollow);
  };
  if (state.renderTarget || typeof window.requestAnimationFrame !== "function") {
    commit();
    return;
  }
  if (entry.renderFrame) window.cancelAnimationFrame(entry.renderFrame);
  entry.renderFrame = window.requestAnimationFrame(commit);
}

function syncResponseToolbar(entry) {
  const shouldShow = entry.role === "agent" && entry.phase === "final_answer";
  if (!shouldShow) {
    entry.responseToolbar?.remove();
    entry.responseToolbar = null;
    entry.forkButton = null;
    entry.forkButtonLabel = null;
    return;
  }
  if (entry.responseToolbar) return;

  const responseToolbar = document.createElement("div");
  responseToolbar.className = "message-toolbar";
  responseToolbar.setAttribute("role", "toolbar");
  responseToolbar.setAttribute("aria-label", "Codex response actions");
  responseToolbar.hidden = true;
  const forkButton = document.createElement("button");
  forkButton.className = "message-action message-fork";
  forkButton.type = "button";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M12 22v-4m0 0A10 10 0 0 1 2 8V3m10 15A10 10 0 0 0 22 8V3M2 3h.01M22 3h.01M12 22h.01");
  icon.append(path);
  const forkButtonLabel = document.createElement("span");
  forkButtonLabel.textContent = "Fork";
  forkButton.append(icon, forkButtonLabel);
  responseToolbar.append(forkButton);
  entry.node.append(responseToolbar);
  entry.responseToolbar = responseToolbar;
  entry.forkButton = forkButton;
  entry.forkButtonLabel = forkButtonLabel;
  forkButton.addEventListener("click", () => forkFromResponse(entry));
}

function upsertMessage(
  id,
  role,
  text,
  append = false,
  threadId = state.threadId,
  turnId = null,
  attachments = null,
  phase = null,
  messageTime = undefined,
) {
  const shouldFollow = shouldFollowMessages();
  removeEmpty();
  const itemKey = renderedItemKey(id, threadId, turnId);
  let entry = state.items.get(itemKey);
  if (!entry || entry.kind !== "message") {
    const node = document.createElement("article");
    node.className = `message ${role}`;
    const header = document.createElement("div");
    header.className = "message-header";
    const label = document.createElement("span");
    label.className = "role";
    label.textContent = role === "user" ? "You" : "Codex";
    const timestamp = document.createElement("time");
    timestamp.className = "message-timestamp";
    header.append(label, timestamp);
    const modelLabel = role === "agent" ? document.createElement("span") : null;
    if (modelLabel) {
      modelLabel.className = "message-model";
      header.append(modelLabel);
    }
    const body = document.createElement("div");
    body.className = "body";
    const attachmentList = document.createElement("div");
    attachmentList.className = "message-attachments";
    attachmentList.hidden = true;
    node.append(header, body, attachmentList);
    appendMessageNode(node);
    entry = {
      kind: "message",
      node,
      role,
      itemKey,
      phase,
      timestamp,
      modelLabel,
      responseToolbar: null,
      forkButton: null,
      forkButtonLabel: null,
      body,
      attachmentList,
      attachments: [],
      text: "",
      renderFrame: null,
      itemId: String(id),
      threadId,
      turnId,
    };
    state.items.set(itemKey, entry);
  }
  if (phase !== null && phase !== undefined) entry.phase = phase;
  renderMessageTimestamp(entry, messageTime === undefined ? itemMessageTime(id, threadId, turnId) : messageTime);
  renderMessageModel(entry);
  syncResponseToolbar(entry);
  entry.text = append ? entry.text + (text || "") : (text || "");
  if (attachments !== null) {
    entry.attachments = normalizeMessageAttachments(attachments);
    renderMessageAttachments(entry);
  }
  renderMessageBody(entry, role);
  updateResponseForkButton(entry);
  presentContentChanged(shouldFollow);
  return entry.node;
}

function upsertToolActivity(id, title, text, append, threadId, turnId, messageTime = undefined) {
  return upsertActivity(id, title, text, append, threadId, turnId, true, messageTime);
}

function upsertActivity(
  id,
  title,
  text,
  append = false,
  threadId = state.threadId,
  turnId = null,
  toolActivity = false,
  messageTime = undefined,
) {
  const shouldFollow = shouldFollowMessages();
  removeEmpty();
  const itemKey = renderedItemKey(id, threadId, turnId);
  let entry = state.items.get(itemKey);
  if (!entry || entry.kind !== "activity") {
    const node = document.createElement("details");
    node.className = toolActivity ? "activity tool-activity" : "activity";
    node.hidden = toolActivity && !toolActivityIsVisible(threadId);
    const summary = document.createElement("summary");
    const summaryTitle = document.createElement("span");
    summaryTitle.className = "activity-title";
    const timestamp = document.createElement("time");
    timestamp.className = "message-timestamp";
    summary.append(summaryTitle, document.createTextNode(" "), timestamp);
    const body = document.createElement("pre");
    node.append(summary, body);
    appendMessageNode(node);
    entry = {
      kind: "activity",
      node,
      summary,
      summaryTitle,
      timestamp,
      body,
      text: "",
      totalChars: 0,
      itemId: String(id),
      threadId,
      turnId,
    };
    state.items.set(itemKey, entry);
  }
  entry.summaryTitle.textContent = title;
  renderMessageTimestamp(entry, messageTime === undefined ? itemMessageTime(id, threadId, turnId) : messageTime);
  const incoming = typeof text === "string" ? text : (text == null ? "" : String(text));
  if (append) {
    entry.totalChars += incoming.length;
    const remaining = MAX_ACTIVITY_CHARS - entry.text.length;
    if (remaining > 0) entry.text += incoming.slice(0, remaining);
  } else {
    entry.totalChars = incoming.length;
    entry.text = incoming.slice(0, MAX_ACTIVITY_CHARS);
  }
  const omitted = entry.totalChars - entry.text.length;
  entry.body.textContent = omitted > 0
    ? `${entry.text}\n\n… ${omitted.toLocaleString()} characters omitted`
    : entry.text;
  entry.body.hidden = entry.totalChars === 0;
  presentContentChanged(shouldFollow);
  return entry.node;
}

function inputText(content = []) {
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (part?.type === "text") return part.text || "";
      if (part?.type === "localImage") {
        const name = String(part.path || "image").split(/[\\/]/).at(-1);
        return `[Image: ${name}]`;
      }
      if (part?.type === "image") return `[Image: ${part.url || "remote image"}]`;
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function splitAttachedFileReferences(value) {
  const text = String(value || "");
  const marker = `${ATTACHED_FILES_HEADING}\n`;
  const markerIndex = text.lastIndexOf(marker);
  if (markerIndex < 0) return { text, attachments: [] };
  const prefix = text.slice(0, markerIndex);
  if (prefix && !prefix.endsWith("\n\n")) return { text, attachments: [] };

  const lines = text.slice(markerIndex + marker.length).split(/\r?\n/);
  if (!lines.length || lines.some((line) => !line)) {
    return { text, attachments: [] };
  }
  const attachments = [];
  for (const line of lines) {
    const match = /^- (.*): (\/[^\r\n]+)$/.exec(line);
    if (!match) return { text, attachments: [] };
    attachments.push({
      image: false,
      name: match[1] || attachmentNameFromPath(match[2]),
      path: match[2],
    });
  }

  let visibleText = prefix.endsWith("\n\n") ? prefix.slice(0, -2) : prefix;
  const syntheticPrompt = `Please inspect the attached file${attachments.length === 1 ? "" : "s"}.`;
  if (visibleText === syntheticPrompt) visibleText = "";
  return { text: visibleText, attachments };
}

function userMessagePresentation(content = []) {
  if (!Array.isArray(content)) return { text: "", attachments: [] };
  const textParts = [];
  const localImages = [];
  for (const part of content) {
    if (part?.type === "text") {
      textParts.push(part.text || "");
    } else if (part?.type === "localImage") {
      const path = String(part.path || "");
      if (path) {
        localImages.push({
          image: true,
          name: attachmentNameFromPath(path, "image"),
          path,
        });
      }
    } else if (part?.type === "image") {
      textParts.push(`[Image: ${part.url || "remote image"}]`);
    }
  }

  const parsed = splitAttachedFileReferences(textParts.filter(Boolean).join("\n"));
  const attachments = normalizeMessageAttachments([
    ...parsed.attachments,
    ...localImages,
  ]);
  return { text: parsed.text, attachments };
}

function setThreadPromptHistory(thread) {
  if (!thread?.id) return;
  const prompts = [];
  const indexes = new Map();
  for (const turn of thread.turns || []) {
    for (const item of turn.items || []) {
      if (item?.type !== "userMessage") continue;
      const text = inputText(item.content).trim();
      if (!text) continue;
      if (item.id) indexes.set(String(item.id), prompts.length);
      prompts.push(text);
    }
  }
  state.promptHistoryByThread.set(thread.id, prompts);
  state.promptHistoryIndexesByThread.set(thread.id, indexes);
  if (thread.id === state.threadId) resetPromptHistoryNavigation();
}

function rememberThreadPrompt(threadId, item) {
  if (!threadId || item?.type !== "userMessage") return;
  const text = inputText(item.content).trim();
  if (!text) return;
  const prompts = state.promptHistoryByThread.get(threadId) || [];
  const indexes = state.promptHistoryIndexesByThread.get(threadId) || new Map();
  const itemId = item.id ? String(item.id) : "";
  const existingIndex = itemId ? indexes.get(itemId) : undefined;
  if (existingIndex === undefined) {
    if (itemId) indexes.set(itemId, prompts.length);
    prompts.push(text);
  } else {
    prompts[existingIndex] = text;
  }
  state.promptHistoryByThread.set(threadId, prompts);
  state.promptHistoryIndexesByThread.set(threadId, indexes);
}

function currentPromptHistory() {
  if (!state.threadId) return [];
  return state.promptHistoryByThread.get(state.threadId) || [];
}

function showPromptHistoryValue(value) {
  ui.prompt.value = value;
  saveComposerDraft();
  updateComposerAction();
  ui.prompt.setSelectionRange?.(value.length, value.length);
}

function navigatePromptHistory(event) {
  if (
    event.isComposing
    || event.altKey
    || event.ctrlKey
    || event.metaKey
    || event.shiftKey
  ) return false;
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return false;

  const prompts = currentPromptHistory();
  if (!prompts.length) {
    resetPromptHistoryNavigation();
    return false;
  }

  if (event.key === "ArrowUp") {
    if (state.promptHistoryIndex === null) {
      if (ui.prompt.value !== "") return false;
      state.promptHistoryDraft = ui.prompt.value;
      state.promptHistoryIndex = prompts.length;
    }
    state.promptHistoryIndex = Math.max(0, state.promptHistoryIndex - 1);
    showPromptHistoryValue(prompts[state.promptHistoryIndex]);
    return true;
  }

  if (state.promptHistoryIndex === null) return false;
  const nextIndex = state.promptHistoryIndex + 1;
  if (nextIndex < prompts.length) {
    state.promptHistoryIndex = nextIndex;
    showPromptHistoryValue(prompts[nextIndex]);
  } else {
    const draft = state.promptHistoryDraft;
    resetPromptHistoryNavigation();
    showPromptHistoryValue(draft);
  }
  return true;
}

function reasoningText(summary) {
  if (!Array.isArray(summary)) return typeof summary === "string" ? summary : "";
  return summary
    .map((part) => typeof part === "string" ? part : (part?.text || ""))
    .filter(Boolean)
    .join("\n");
}

function fileChangeText(item) {
  return (item.changes || []).map((change) => {
    const path = change.path || change.movePath || "file";
    return `${change.kind || "change"}: ${path}`;
  }).join("\n");
}

function renderItem(item, completed, threadId = state.threadId, turnId = null) {
  if (!item?.id || !item.type) return;
  const itemId = resolvedThreadItemId(threadId, turnId, item.id);
  const messageTime = itemMessageTime(itemId, threadId, turnId, item);
  switch (item.type) {
    case "userMessage":
      if (pendingUserMatches(state.pendingUser, item, threadId, turnId)) {
        state.pendingUser.node?.remove();
        state.items.delete(state.pendingUser.id);
        state.pendingUser = null;
      }
      {
        const presentation = userMessagePresentation(item.content);
        upsertMessage(
          itemId,
          "user",
          presentation.text,
          false,
          threadId,
          turnId,
          presentation.attachments,
          null,
          messageTime,
        );
      }
      break;
    case "agentMessage":
      upsertMessage(
        itemId,
        "agent",
        item.text || "",
        false,
        threadId,
        turnId,
        null,
        item.phase,
        messageTime,
      );
      break;
    case "plan":
      upsertActivity(itemId, "plan", item.text || "", false, threadId, turnId, false, messageTime);
      break;
    case "reasoning": {
      const summary = reasoningText(item.summary);
      if (summary) {
        upsertActivity(itemId, "reasoning summary", summary, false, threadId, turnId, false, messageTime);
      }
      break;
    }
    case "commandExecution": {
      const status = completed ? item.status : `${item.status || "running"}…`;
      upsertToolActivity(
        itemId,
        `$ ${item.command} · ${status}`,
        item.aggregatedOutput || "",
        false,
        threadId,
        turnId,
        messageTime,
      );
      break;
    }
    case "fileChange":
      upsertToolActivity(
        itemId,
        `files · ${item.status || "pending"}`,
        fileChangeText(item),
        false,
        threadId,
        turnId,
        messageTime,
      );
      break;
    case "mcpToolCall":
      upsertToolActivity(
        itemId,
        `${item.server}/${item.tool} · ${item.status}`,
        JSON.stringify(item.result || item.error || item.arguments || {}, null, 2),
        false,
        threadId,
        turnId,
        messageTime,
      );
      break;
    case "dynamicToolCall":
      upsertToolActivity(
        itemId,
        `${item.tool} · ${item.status}`,
        JSON.stringify(item.contentItems || item.arguments || {}, null, 2),
        false,
        threadId,
        turnId,
        messageTime,
      );
      break;
    case "webSearch":
      upsertToolActivity(
        itemId,
        `search · ${item.query}`,
        "",
        false,
        threadId,
        turnId,
        messageTime,
      );
      break;
    case "contextCompaction":
      if (completed) {
        upsertActivity(itemId, "Context compacted",
          "Codex summarized earlier messages to make room for the conversation to continue.",
          false, threadId, turnId, false, messageTime);
      }
      break;
    default:
      if (completed) {
        upsertToolActivity(
          itemId,
          item.type,
          JSON.stringify(item, null, 2),
          false,
          threadId,
          turnId,
          messageTime,
        );
      }
  }
}

function newHistoryState() {
  return {
    cursor: "", fragment: "", initialized: false, loading: null,
    error: "", retryLatest: false, persistedItems: new Set(),
  };
}

async function fetchHistoryChunk(threadId, cursor = "") {
  const response = await fetch("/api/history", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ threadId, cursor }), cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || `History download failed (${response.status})`);
  }
  return {
    text: await response.text(),
    cursor: response.headers.get("X-Codex-History-Cursor") || "",
    reset: response.headers.get("X-Codex-History-Reset") === "1",
  };
}

function historySnapshotIds(entry) {
  return {
    turns: new Set((entry.thread.turns || []).map((turn) => turn.id)),
    items: new Set((entry.thread.turns || []).flatMap((turn) => (
      (turn.items || []).map((item) => renderedItemKey(item.id, entry.thread.id, turn.id))
    ))),
  };
}

function applyHistoryChunk(entry, page, older = false, fragment = "", beforeRequest = null) {
  const lines = ((page.reset ? "" : fragment) + page.text).split("\n");
  const remainder = lines.pop();
  if (!page.cursor && remainder) throw new Error("Incomplete history response. Try again.");
  const turns = [];
  for (const line of lines) {
    if (!line) continue;
    const record = JSON.parse(line);
    if (record.turn) {
      turns.unshift({ ...record.turn, items: [] });
    } else if (record.item && record.turnId) {
      let turn = turns.find((candidate) => candidate.id === record.turnId);
      if (!turn) {
        const known = entry.thread.turns?.find((candidate) => candidate.id === record.turnId);
        if (!known) throw new Error("History turn metadata is missing. Reopen this conversation.");
        turn = { ...known, items: [] };
        turns.unshift(turn);
      }
      turn.items.unshift(record.item);
    } else {
      throw new Error("Invalid history response. Try again.");
    }
  }
  const history = entry.history;
  const merge = (source, cached) => {
    if (!cached) return source;
    let items = cached.items || [];
    const preceding = new Set(items.filter((item) => (
      (beforeRequest?.items || history.persistedItems).has(renderedItemKey(item.id, entry.thread.id, source.id))
    )).map((item) => item.id));
    if (!older) {
      // Only live-only IDs can be aliases. Equal text in two saved messages
      // must remain two messages when adjacent pages meet.
      canonicalizeStreamedItems(source.items, items.filter((item) => (
        !history.persistedItems.has(renderedItemKey(item.id, entry.thread.id, source.id))
        && source.items.some((saved) => threadItemMatchScore(saved, item) > 0)
      )), (canonical, streamed) => rememberCachedItemAlias(entry, source.id, canonical, streamed));
      for (const id of [...preceding]) preceding.add(resolvedCachedItemId(entry, source.id, id));
      items = items.map((item) => ({ ...item, id: resolvedCachedItemId(entry, source.id, item.id) }));
    }
    const merged = mergeTurnSnapshot(source, { ...cached, items }, null, false);
    if (!older) {
      const recent = mergeOrderedById(source.items, items.filter((item) => !preceding.has(item.id)), mergeThreadItem);
      merged.items = orderTurnItems(mergeOrderedById(items.filter((item) => preceding.has(item.id)), recent,
        (live, saved) => saved ? mergeThreadItem(saved, live) : live));
    }
    return merged;
  };
  if (older) {
    entry.thread.turns = mergeOrderedById(turns, entry.thread.turns, merge);
  } else {
    const known = beforeRequest?.turns || new Set((entry.thread.turns || []).map((turn) => turn.id));
    const recent = mergeOrderedById(turns, (entry.thread.turns || []).filter((turn) => !known.has(turn.id)), merge);
    entry.thread.turns = mergeOrderedById((entry.thread.turns || []).filter((turn) => known.has(turn.id)), recent,
      (cached, source) => source ? merge(source, cached) : cached);
  }
  for (const turn of turns) {
    for (const item of turn.items) {
      history.persistedItems.add(renderedItemKey(item.id, entry.thread.id, turn.id));
    }
  }
  reconcileSteersFromThread(entry.thread);
  reconcileRequestsFromThread(entry.thread);
  rememberThreadQuestions(entry.thread, Boolean(page.cursor));
  renderThreads(state.threads);
  return remainder;
}

function historyViewportAnchor() {
  const top = ui.messages.getBoundingClientRect().top;
  for (const [key, item] of state.items) {
    const rect = item.node.getBoundingClientRect();
    if (rect.height && rect.bottom > top) return { key, top: rect.top };
  }
  return null;
}

function renderHistoryUpdate(entry, preservePosition = true) {
  const anchor = preservePosition && !state.followPresent ? historyViewportAnchor() : null;
  const oldHeight = ui.messages.scrollHeight;
  saveCurrentThreadView();
  renderCachedThread(entry);
  if (!entry.followPresent && preservePosition) {
    const node = anchor && state.items.get(anchor.key)?.node;
    ui.messages.scrollTop += node
      ? node.getBoundingClientRect().top - anchor.top
      : ui.messages.scrollHeight - oldHeight;
    rememberMessagesScrollTop();
    saveCurrentThreadView();
  }
}

function renderHistoryControl() {
  ui.messages.querySelector(".history-control")?.remove();
  const history = cachedThread(state.threadId, false)?.history;
  if (!history || (!history.cursor && history.initialized && !history.error)) return;
  const button = document.createElement("button");
  button.className = "history-control";
  button.type = "button";
  button.disabled = Boolean(history.loading) || (!history.initialized && !history.error) || !state.ready;
  button.textContent = history.loading ? "Loading history…"
    : history.error ? "Retry loading history"
      : !history.initialized ? "Loading history…" : "Load older messages";
  button.title = history.error || "Load the previous part of this conversation";
  button.setAttribute("aria-controls", "messages");
  button.addEventListener("click", () => {
    stopFollowingPresent();
    if (history.initialized && !history.retryLatest) void loadOlderHistory();
    else void refreshPagedHistory(state.threadId).catch(() => {});
  });
  ui.messages.prepend(button);
}

async function loadOlderHistory(threadId = state.threadId) {
  const entry = cachedThread(threadId, false);
  const history = entry?.history;
  if (!state.ready || !history || history.loading || !history.initialized || !history.cursor) return false;
  const generation = state.connectionGeneration;
  if (ui.notice.textContent === history.error) notice("");
  history.error = "";
  history.loading = (async () => {
    const page = await fetchHistoryChunk(threadId, history.cursor);
    if (generation !== state.connectionGeneration || cachedThread(threadId, false)?.history !== history) return false;
    const current = cachedThread(threadId, false);
    history.fragment = applyHistoryChunk(current, page, true, history.fragment);
    history.cursor = page.cursor;
    if (state.threadId === threadId) renderHistoryUpdate(current);
    return true;
  })().catch((error) => {
    history.error = error.message;
    if (state.threadId === threadId) notice(error.message);
    return false;
  }).finally(() => {
    history.loading = null;
    if (state.threadId === threadId) renderHistoryControl();
  });
  if (state.threadId === threadId) renderHistoryControl();
  return history.loading;
}

function refreshPagedHistory(threadId) {
  const running = state.historyRefreshes.get(threadId);
  if (running?.generation === state.connectionGeneration) return running.promise;
  const refresh = { generation: state.connectionGeneration, promise: null };
  refresh.promise = refreshPagedHistoryOnce(threadId).catch((error) => {
    const entry = cachedThread(threadId, false);
    if (entry?.history && refresh.generation === state.connectionGeneration) {
      entry.history.error = error.message;
      entry.history.retryLatest = true;
      if (state.threadId === threadId) {
        if (!entry.history.initialized) renderCachedThread(entry);
        else renderHistoryControl();
        notice(error.message);
      }
    }
    throw error;
  }).finally(() => {
    if (state.historyRefreshes.get(threadId) === refresh) state.historyRefreshes.delete(threadId);
  });
  state.historyRefreshes.set(threadId, refresh);
  return refresh.promise;
}

async function refreshPagedHistoryOnce(threadId) {
  const generation = state.connectionGeneration;
  const previous = cachedThread(threadId, false);
  const fresh = !previous?.history || previous.generation !== generation;
  if (fresh) {
    // Reconnect starts a contiguous recent window. Retaining a stale older
    // window could leave an unreachable gap across missed notifications.
    const entry = cacheThreadSnapshot({ ...previous?.thread, id: threadId, turns: [] });
    entry.history = newHistoryState();
    entry.followPresent = true;
    entry.scrollTop = 0;
  }
  const expectedHistory = cachedThread(threadId, false)?.history;
  if (!expectedHistory) return null;
  const result = await rpc("thread/resume", { threadId, excludeTurns: true });
  if (generation !== state.connectionGeneration || !state.ready
    || cachedThread(threadId, false)?.history !== expectedHistory) return null;
  let entry = mergeThreadSnapshot({ ...threadWithModel(result), turns: [] });
  const history = entry.history;
  if (ui.notice.textContent === history.error) notice("");
  if (history.loading) await history.loading;
  if (generation !== state.connectionGeneration || cachedThread(threadId, false)?.history !== history) return null;
  const beforeRequest = historySnapshotIds(cachedThread(threadId, false));
  const page = await fetchHistoryChunk(threadId);
  if (generation !== state.connectionGeneration || cachedThread(threadId, false)?.history !== history) return null;
  entry = cachedThread(threadId, false);
  const fragment = applyHistoryChunk(entry, page, false, "", beforeRequest);
  if (!history.initialized) {
    history.cursor = page.cursor;
    history.fragment = fragment;
    history.initialized = true;
  }
  history.error = "";
  history.retryLatest = false;
  if (state.threadId === threadId) {
    if (fresh) renderCachedThread(entry);
    else renderHistoryUpdate(entry);
  }
  return entry;
}

function renderThreadHistory(thread) {
  setThreadPromptHistory(thread);
  clearMessages();
  const turns = thread.turns || [];
  const fragment = document.createDocumentFragment();
  state.renderTarget = fragment;
  try {
    for (const turn of turns) {
      rememberTurnModel(thread.id, turn.id, turn.model);
      for (const item of turn.items || []) renderItem(item, true, thread.id, turn.id);
    }
  } finally {
    state.renderTarget = null;
  }
  appendMessageNode(fragment);
  if (!state.items.size) {
    const empty = document.createElement("p");
    empty.className = "empty";
    const history = cachedThread(thread.id, false)?.history;
    empty.textContent = history && (!history.initialized || history.fragment)
      ? "Load more history to read this conversation." : "No turns yet.";
    appendMessageNode(empty);
  }
  const activeTurn = [...turns].reverse().find((turn) => turn.status === "inProgress");
  const liveStatus = state.liveThreadStatuses.get(thread.id);
  const active = liveStatus ? liveStatus.type === "active"
    : thread.status?.type === "active" || activeTurn;
  if (active) {
    const liveTurnId = liveStatus ? state.activeTurns.get(thread.id) : null;
    state.activeTurns.set(thread.id, liveTurnId || activeTurn?.id || null);
  } else if (!state.submittingThreads.has(thread.id)) {
    state.activeTurns.delete(thread.id);
  }
  renderThreads(state.threads);
  updateControls();
  renderHistoryControl();
  jumpToPresent();
}

function renderCachedThread(entry) {
  const thread = entry.thread;
  if (thread.forkedFromId) state.threadForks.set(thread.id, true);
  ui.title.textContent = threadLabel(thread);
  renderWorkingFolder();
  renderThreadHistory(thread);
  if (!entry.followPresent) {
    state.followPresent = false;
    ui.messages.scrollTop = entry.scrollTop;
    rememberMessagesScrollTop();
    ui.jumpPresent.hidden = messagesAtPresent();
  }
  if (entry.pendingUser) {
    const pending = entry.pendingUser;
    const node = upsertMessage(
      pending.id,
      "user",
      pending.text,
      false,
      pending.threadId,
      pending.turnId,
      pending.attachments || [],
    );
    state.pendingUser = { ...pending, node };
  }
  for (const pending of state.pendingSteers.values()) {
    if (pending.threadId === thread.id) renderPendingSteer(pending);
  }
}

function threadLabel(thread) {
  return thread.name || thread.preview || "Untitled thread";
}

function threadActivityTimestamp(thread) {
  for (const value of [thread?.recencyAt, thread?.updatedAt, thread?.createdAt]) {
    const timestamp = Number(value);
    if (Number.isFinite(timestamp) && timestamp > 0) return timestamp;
  }
  return 0;
}

function legacyPinnedThreads() {
  try {
    const stored = JSON.parse(localStorage.getItem(PINNED_THREADS_STORAGE_KEY) || "[]");
    return Array.isArray(stored)
      ? [...new Set(stored.filter((id) => typeof id === "string" && id.trim() === id
        && id.length > 0 && id.length <= 256 && !/[\x00-\x1f]/.test(id)))] : [];
  } catch {
    return [];
  }
}

function renderPinnedThreads() {
  state.pinnedThreads = new Set(state.serverPinnedThreads);
  for (const [threadId, pinned] of state.pinsPending) {
    if (pinned) state.pinnedThreads.add(threadId);
    else state.pinnedThreads.delete(threadId);
  }
  renderThreads(state.threads);
}

function applyPinnedThreads(snapshot) {
  if (!snapshot || typeof snapshot.storeId !== "string" || !snapshot.storeId
    || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0
    || !Array.isArray(snapshot.threadIds)
    || !snapshot.threadIds.every((id) => typeof id === "string" && id.length > 0)) {
    throw new Error("Invalid pinned conversation response");
  }
  if (snapshot.storeId === state.pinsStoreId && snapshot.revision < state.pinsRevision) return false;
  const changed = snapshot.threadIds.length !== state.serverPinnedThreads.size
    || snapshot.threadIds.some((id) => !state.serverPinnedThreads.has(id));
  state.pinsStoreId = snapshot.storeId;
  state.pinsRevision = snapshot.revision;
  state.pinsLoaded = true;
  state.serverPinnedThreads = new Set(snapshot.threadIds);
  renderPinnedThreads();
  return changed;
}

async function pinRequest(method = "GET", body, path = "/api/pins") {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(path, {
      method, cache: "no-store", signal: controller.signal,
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    return await response.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

function loadPinnedThreads(refresh = true) {
  if (state.pinsSyncPromise) return state.pinsSyncPromise;
  state.pinsSyncPromise = (async () => {
    try {
      const legacy = legacyPinnedThreads();
      const snapshot = legacy.length
        ? await pinRequest("POST", { threadIds: legacy }, "/api/pins/migrate")
        : await pinRequest();
      const changed = applyPinnedThreads(snapshot);
      // Retain the old list until the server confirms its import. Imports are
      // idempotent even if storage is blocked or the response was lost.
      try { localStorage.removeItem(PINNED_THREADS_STORAGE_KEY); } catch { /* Storage is optional. */ }
      if (changed && refresh) void refreshThreads();
      return true;
    } catch (error) {
      notice(`Unable to sync pinned chats: ${error.message}. Reconnect or reload to retry.`);
      return false;
    } finally {
      state.pinsSyncPromise = null;
    }
  })();
  return state.pinsSyncPromise;
}

async function setThreadPinned(threadId, pinned) {
  if (!state.pinsLoaded || state.pinsPending.has(threadId)) return;
  state.pinsPending.set(threadId, pinned);
  renderPinnedThreads();
  try {
    applyPinnedThreads(await pinRequest("PUT", { threadId, pinned }));
  } catch (error) {
    notice(`Unable to save pinned chat: ${error.message}. Please try again.`);
  } finally {
    state.pinsPending.delete(threadId);
    renderPinnedThreads();
  }
  // Also recover from a lost response after a successful server commit.
  void loadPinnedThreads();
}

function refreshPinnedThreadsWhenVisible() {
  if (!document.hidden) void loadPinnedThreads();
}

function sortThreadsByActivity(threads) {
  if (!Array.isArray(threads)) return [];
  // Native sort is stable: equally active threads keep their incoming order.
  return [...threads].sort((left, right) => (
    threadActivityTimestamp(right) - threadActivityTimestamp(left)
  ));
}

function threadIdFromSearch(search = "") {
  try {
    const threadId = new URLSearchParams(search).get(THREAD_QUERY_PARAM)?.trim();
    return threadId || null;
  } catch {
    return null;
  }
}

function threadHref(threadId) {
  const params = new URLSearchParams({ [THREAD_QUERY_PARAM]: String(threadId) });
  return `/?${params.toString()}`;
}

function replaceThreadLocation(threadId) {
  if (typeof globalThis.window?.history?.replaceState !== "function") return;
  try {
    window.history.replaceState(null, "", threadId ? threadHref(threadId) : "/");
  } catch {
    // Navigation still works if browser history is unavailable.
  }
}

function plainPrimaryClick(event) {
  return !event.defaultPrevented
    && (event.button ?? 0) === 0
    && !event.altKey
    && !event.ctrlKey
    && !event.metaKey
    && !event.shiftKey;
}

function renderThreads(threads, reconcileActivity = false) {
  const sortedThreads = sortThreadsByActivity(threads);
  for (const thread of sortedThreads) {
    if (thread.forkedFromId) state.threadForks.set(thread.id, true);
    const status = state.liveThreadStatuses.get(thread.id) || thread.status;
    if (reconcileActivity) {
      if (status?.type === "active" && !state.activeTurns.has(thread.id)) {
        state.activeTurns.set(thread.id, null);
      } else if (status?.type !== "active" && !state.submittingThreads.has(thread.id)
        && !state.activeTurns.get(thread.id)) {
        // A known in-progress turn from thread/resume also outranks thread/list.
        state.activeTurns.delete(thread.id);
        state.threadQuestionTurns.delete(thread.id);
      }
    }
  }
  const pendingQuestions = new Set(sortedThreads.filter(threadHasPendingQuestions).map((thread) => thread.id));
  sortedThreads.sort((left, right) => (
    Number(pendingQuestions.has(right.id)) - Number(pendingQuestions.has(left.id))
    || Number(state.pinnedThreads.has(right.id)) - Number(state.pinnedThreads.has(left.id))
  ));
  state.threads = sortedThreads;
  const focused = ui.threads.contains(document.activeElement) ? document.activeElement : null;
  const nextNodes = new Map();
  for (const thread of sortedThreads) {
    const status = state.liveThreadStatuses.get(thread.id) || thread.status;
    const running = status?.type === "active"
      || state.activeTurns.has(thread.id)
      || state.submittingThreads.has(thread.id);
    const item = state.threadNodes.get(thread.id) || createThreadRow(thread.id);
    const { row, link, title, meta, pin, question } = item;
    question.hidden = !pendingQuestions.has(thread.id);
    const pinned = state.pinnedThreads.has(thread.id);
    row.classList.toggle("pinned", pinned);
    link.className = `thread${thread.id === state.threadId ? " active" : ""}${running ? " running" : ""}`;
    link.setAttribute("href", threadHref(thread.id));
    link.setAttribute("aria-busy", String(running));
    if (thread.id === state.threadId) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    title.textContent = threadLabel(thread);
    const activityTimestamp = threadActivityTimestamp(thread);
    const timestamp = activityTimestamp
      ? new Date(activityTimestamp * 1000).toLocaleString()
      : "Unknown time";
    meta.textContent = `${timestamp} · ${running ? "active" : (status?.type || "unknown")}`;
    pin.setAttribute("aria-pressed", String(pinned));
    pin.disabled = !state.pinsLoaded;
    pin.setAttribute("aria-disabled", String(!state.pinsLoaded || state.pinsPending.has(thread.id)));
    pin.setAttribute("aria-busy", String(state.pinsPending.has(thread.id)));
    nextNodes.set(thread.id, item);
    ui.threads.append(row);
  }
  for (const [threadId, item] of state.threadNodes) {
    if (!nextNodes.has(threadId)) item.row.remove();
  }
  state.threadNodes = nextNodes;
  renderForkIndicators();
  if (focused && document.activeElement !== focused && ui.threads.contains(focused)) {
    focused.focus({ preventScroll: true });
  }
}

function createThreadRow(threadId) {
  const row = document.createElement("div");
  row.className = "thread-row";
  const link = document.createElement("a");
  const title = document.createElement("strong");
  const meta = document.createElement("small");
  const heading = document.createElement("span");
  heading.className = "thread-heading";
  const fork = ui.threadFork.cloneNode(true);
  const question = document.createElement("span");
  question.className = "thread-question";
  question.textContent = "?";
  question.setAttribute("role", "img");
  question.setAttribute("aria-label", "Question awaiting your reply");
  question.title = "Question awaiting your reply";
  question.hidden = true;
  heading.append(fork, title, question);
  link.append(heading, meta);
  link.addEventListener("click", (event) => {
    if (!plainPrimaryClick(event)) return;
    event.preventDefault();
    setSidebarOpen(false, false);
    setSearchOpen(false, false);
    openThread(threadId);
  });
  const pin = document.createElement("button");
  pin.className = "thread-pin";
  pin.type = "button";
  pin.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m16 3 5 5-4 1-4 4-1 4-5-5 4-1 4-4z"></path><path d="m2 22 7-7"></path></svg>';
  pin.addEventListener("click", () => setThreadPinned(threadId, !state.pinnedThreads.has(threadId)));
  row.append(link, pin);
  return { row, link, title, meta, pin, question, fork };
}

function renderForkIndicators() {
  ui.threadFork.hidden = !state.threadForks.get(state.threadId);
  for (const [id, { fork, pin, title }] of state.threadNodes) {
    fork.hidden = !state.threadForks.get(id);
    const action = state.pinnedThreads.has(id) ? "Unpin" : "Pin";
    const pinLabel = `${action} ${fork.hidden ? "" : "forked "}conversation: ${title.textContent}`;
    pin.setAttribute("aria-label", pinLabel);
    pin.title = pinLabel;
  }
}

async function refreshThreadForks(threadIds) {
  if (!state.threadListHttp) return;
  // A null list field is inconclusive. Resolve visible rows in the background
  // and remember confirmed results across list updates and chat switches.
  const missing = threadIds.filter((id) => !state.threadForks.has(id) && !state.pendingForkChecks.has(id));
  for (const id of missing) state.pendingForkChecks.add(id);
  try {
    for (let i = 0; i < missing.length; i += THREAD_LIST_PARAMS.limit) {
      const batch = missing.slice(i, i + THREAD_LIST_PARAMS.limit);
      const response = await fetch("/api/thread-forks", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadIds: batch }), cache: "no-store", priority: "low",
      });
      if (!response.ok) return;
      const forks = await response.json();
      for (const id of batch) {
        if (typeof forks?.[id] === "boolean" && !state.threadForks.get(id)) {
          state.threadForks.set(id, forks[id]);
        }
      }
      renderForkIndicators();
    }
  } catch {
    // Keep known markers. A later list refresh retries unavailable metadata.
  } finally {
    for (const id of missing) state.pendingForkChecks.delete(id);
  }
}

function showStartedThread(thread) {
  // Ephemeral threads never enter the saved-chat list, so they cannot be confirmed.
  if (!thread?.id || thread.ephemeral === true) return false;
  state.provisionalThreads.set(thread.id, thread);
  renderThreads([
    thread,
    ...state.threads.filter((candidate) => candidate.id !== thread.id),
  ]);
  return true;
}

function mergeProvisionalThreads(threads) {
  const listed = Array.isArray(threads) ? threads : [];
  const listedIds = new Set(listed.map((thread) => thread?.id).filter(Boolean));
  for (const threadId of listedIds) state.provisionalThreads.delete(threadId);
  return [
    ...listed,
    ...[...state.provisionalThreads.values()].filter(
      (thread) => !listedIds.has(thread.id),
    ),
  ];
}

async function fetchThreadListPage(cursor = null) {
  if (!state.threadListHttp) {
    return rpc("thread/list", { ...THREAD_LIST_PARAMS, ...(cursor ? { cursor } : {}) });
  }
  const response = await fetch("/api/threads", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cursor }), cache: "no-store", priority: "high",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load conversations.");
  return result;
}

async function refreshThreads() {
  if (!state.ready && !state.threadListHttp) return;
  const refreshId = ++state.threadRefreshId;
  try {
    const result = await fetchThreadListPage();
    if (refreshId !== state.threadRefreshId) return;
    if (!Array.isArray(result?.data)) throw new Error("Unable to load conversations.");
    const recent = result.data;
    for (const thread of recent) rememberChatModel(thread.id, thread.model);
    const foundIds = new Set(recent.map((thread) => thread.id));
    const pins = new Map(state.threads
      .filter((thread) => state.pinnedThreads.has(thread.id) && !foundIds.has(thread.id)
        && !state.provisionalThreads.has(thread.id))
      .map((thread) => [thread.id, thread]));
    const render = () => {
      renderThreads(mergeProvisionalThreads([
        ...recent,
        ...[...pins.values()].filter((thread) => state.pinnedThreads.has(thread.id)),
      ]), true);
      void refreshThreadForks(state.threads.map((thread) => thread.id));
    };
    render();
    updateControls();
    void refreshThreadQuestions(state.threads);
    let cursor = result?.nextCursor;
    const seenCursors = new Set();
    // Older pins must remain available beyond the recent-chat page.
    while (cursor != null && [...state.pinnedThreads].some((id) => (
      !foundIds.has(id) && !state.provisionalThreads.has(id)
    ))) {
      if (typeof cursor !== "string" || !cursor || seenCursors.has(cursor)) {
        throw new Error("Unable to load pinned conversations: invalid history cursor.");
      }
      seenCursors.add(cursor);
      const page = await fetchThreadListPage(cursor);
      if (refreshId !== state.threadRefreshId) return;
      if (!Array.isArray(page?.data)) throw new Error("Unable to load pinned conversations.");
      for (const thread of page.data) {
        rememberChatModel(thread.id, thread.model);
        if (state.pinnedThreads.has(thread.id) && !foundIds.has(thread.id)) pins.set(thread.id, thread);
        foundIds.add(thread.id);
      }
      render();
      cursor = page.nextCursor;
    }
    // A listing can lag behind another device. Only an explicit unpin or a
    // confirmed archive/delete event may remove a shared pin on the server.
    render();
    updateControls();
    void refreshThreadQuestions(state.threads);
    return true;
  } catch (error) {
    if (refreshId === state.threadRefreshId) notice(error.message);
    return false;
  }
}

async function openThread(threadId, showErrors = true) {
  closeSettingsForChatChange(threadId);
  if (!state.ready && !state.threadListHttp) return;
  saveCurrentThreadView();
  saveComposerDraft();
  const selectionId = ++state.selectionId;
  state.threadId = threadId;
  state.composerKey = threadComposerKey(threadId, selectionId);
  restoreComposerDraft();
  replaceThreadLocation(threadId);
  renderChatSettings();
  notice("");
  const cached = cachedThread(threadId);
  if (cached) {
    renderCachedThread(cached);
  } else {
    ui.title.textContent = "Loading…";
    clearMessages();
    const loading = document.createElement("p");
    loading.className = "empty";
    loading.textContent = "Loading conversation…";
    appendMessageNode(loading);
  }
  renderThreads(state.threads);
  void refreshThreadForks([threadId]);
  updateControls();
  // The HTTP sidebar may be ready before the live socket. Remember the
  // selection now; connection initialization opens the latest selected chat.
  if (!state.ready) return;
  if (cached?.generation === state.connectionGeneration) {
    await reconcileThreadHistory(threadId);
    if (selectionId !== state.selectionId || state.threadId !== threadId) return;
    await refreshPermissionProfiles();
    return;
  }
  try {
    if (state.historyChunkBytes) {
      await refreshPagedHistory(threadId);
      if (selectionId !== state.selectionId || state.threadId !== threadId) return;
      await refreshPermissionProfiles();
      return;
    }
    const result = await rpc("thread/resume", { threadId });
    const thread = threadWithModel(result);
    const refreshed = mergeThreadSnapshot(thread);
    if (selectionId !== state.selectionId || state.threadId !== threadId) return;
    renderCachedThread(refreshed);
    await refreshPermissionProfiles();
  } catch (error) {
    if (showErrors && selectionId === state.selectionId && state.threadId === threadId) {
      notice(error.message);
    }
  }
}

function cachedMessageTurn(entry) {
  return cachedThread(entry?.threadId, false)?.thread.turns?.find(
    (turn) => String(turn.id) === String(entry.turnId),
  ) || null;
}

function canForkResponse(entry) {
  const thread = cachedThread(entry?.threadId, false)?.thread;
  const turn = cachedMessageTurn(entry);
  if (
    entry?.role !== "agent"
    || entry.phase !== "final_answer"
    || !entry.forkButton
    || !state.ready
  ) return false;
  if (!thread || thread.ephemeral || !turn || !entry.itemId) return false;
  if (entry.threadId !== state.threadId || state.forkingThreads.has(entry.threadId)) return false;
  if (selectedThreadSubmitting() || state.uploading) return false;
  // App-server only accepts an inclusive lastTurnId after a Codex turn has ended.
  return turn.status !== "inProgress";
}

function updateResponseForkButton(entry) {
  if (entry?.kind !== "message" || entry.role !== "agent" || !entry.forkButton) return;
  const selected = entry.threadId === state.threadId;
  const working = selected
    && state.forkingResponseKey === entry.itemKey
    && state.forkingThreads.has(entry.threadId);
  entry.responseToolbar.hidden = !selected || !entry.turnId;
  entry.forkButton.disabled = !canForkResponse(entry);
  entry.forkButtonLabel.textContent = working ? "Forking…" : "Fork";
  entry.forkButton.setAttribute("aria-busy", String(working));
  entry.forkButton.setAttribute(
    "aria-label",
    `${working ? "Forking from" : "Fork from"} this Codex response`,
  );
  entry.forkButton.title = cachedMessageTurn(entry)?.status === "inProgress"
    ? "Available when Codex finishes this turn"
    : "Create a separate chat through this completed turn";
}

function updateResponseForkControls() {
  for (const entry of state.items.values()) updateResponseForkButton(entry);
}

async function forkFromResponse(entry) {
  if (!canForkResponse(entry)) return;
  const turn = cachedMessageTurn(entry);
  if (!turn) return;
  const sourceId = entry.threadId;
  const selectionId = state.selectionId;
  const settings = { ...currentChatSettings() };
  state.forkingThreads.add(sourceId);
  state.forkingResponseKey = entry.itemKey;
  notice("");
  updateControls();
  try {
    const result = await rpc("thread/fork", {
      threadId: sourceId,
      lastTurnId: turn.id,
      // A copied goal must wait for explicit input in the new chat.
      deferGoalContinuation: true,
      ...(state.historyChunkBytes ? { excludeTurns: true } : {}),
    });
    const thread = threadWithModel(result);
    if (!thread?.id || thread.id === sourceId) {
      throw new Error("The server did not return a separate chat.");
    }
    state.threadForks.set(thread.id, true);
    state.settingsByThread.set(thread.id, settings);
    persistChatSettings();
    mergeThreadSnapshot(thread);
    showStartedThread(thread);
    // A late response must not pull the user away from another chat or search.
    if (selectionId === state.selectionId && state.threadId === sourceId && !state.searchOpen) {
      if (state.attachments.length) {
        state.composerAttachmentDrafts.set(state.composerKey, [...state.attachments]);
      }
      state.attachments = [];
      renderAttachments();
      await openThread(thread.id);
      if (state.threadId === thread.id && !state.searchOpen) ui.prompt.focus();
    } else {
      void refreshThreads();
    }
  } catch (error) {
    if (selectionId === state.selectionId && state.threadId === sourceId && !state.searchOpen) {
      notice(`Unable to fork from response: ${error.message}`);
    }
  } finally {
    state.forkingThreads.delete(sourceId);
    if (state.forkingResponseKey === entry.itemKey) state.forkingResponseKey = null;
    updateControls();
  }
}

function beginNewThread() {
  closeSettingsForChatChange(null);
  saveCurrentThreadView();
  saveComposerDraft();
  setSearchOpen(false, false);
  state.selectionId += 1;
  state.threadId = null;
  state.composerKey = threadComposerKey(null, state.selectionId);
  restoreComposerDraft();
  replaceThreadLocation(null);
  state.attachments = [];
  renderAttachments();
  notice("");
  ui.title.textContent = "New thread";
  renderChatSettings();
  clearMessages();
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.textContent = "Send a request to start a thread.";
  appendMessageNode(empty);
  renderThreads(state.threads);
  refreshThreads();
  refreshPermissionProfiles();
  updateControls();
}

function renderLocalPrompt(id, text, threadId, selectionId, attachments = []) {
  jumpToPresent();
  const node = upsertMessage(
    id,
    "user",
    text,
    false,
    threadId,
    null,
    attachments,
  );
  const pending = {
    id,
    text,
    attachments,
    threadId,
    selectionId,
    turnId: null,
  };
  state.pendingUser = { ...pending, node };
  setCachedPendingUser(threadId, pending);
  return node;
}

async function submitPrompt(event) {
  event.preventDefault();
  const draftText = ui.prompt.value;
  const text = draftText.trim();
  const attachments = [...state.attachments];
  const input = buildTurnInput(text, attachments);
  if (!input.length || !state.ready || selectedThreadSubmitting() || state.uploading
    || selectedThreadForking()
    || state.interruptingTurns.has(selectedTurnId())) return;
  const inputRequest = selectedInputRequest();
  if (inputRequest) {
    submitUserInput(inputRequest, text);
    return;
  }
  if (selectedThreadBusy()) {
    const turnId = selectedTurnId();
    if (turnId) await submitSteer({ draftText, text, attachments, input, turnId });
    return;
  }
  const selectionId = state.selectionId;
  const submissionComposerKey = state.composerKey;
  let targetComposerKey = submissionComposerKey;
  const cwd = currentWorkingFolder();
  const chatSettingOverrides = { ...currentChatSettings() };
  const chatSettings = effectiveChatSettings(chatSettingOverrides);
  const turnParams = turnSettingsParams(chatSettings);
  // Omission uses the server's sticky model, including changes from another
  // device since this page opened. Only an explicit choice overrides it.
  if (state.threadId && !chatSettingOverrides.model) delete turnParams.model;
  if (state.modelsLoaded && chatSettings.model && !modelForSettings(chatSettings)) {
    notice("This model is unavailable. Open chat settings to refresh models or choose another model.");
    return;
  }
  let targetThreadId = state.threadId;
  clearComposerDraft(submissionComposerKey);
  state.attachments = [];
  renderAttachments();
  notice("");
  state.submittingViews.add(selectionId);
  if (targetThreadId) state.submittingThreads.add(targetThreadId);
  renderThreads(state.threads);
  updateControls();

  const pendingId = globalThis.crypto?.randomUUID?.()
    || `pending-${Date.now()}-${selectionId}`;
  const pendingText = pendingPromptText(text);
  const pendingNode = renderLocalPrompt(
    pendingId,
    pendingText,
    targetThreadId,
    selectionId,
    attachments,
  );

  try {
    if (!targetThreadId) {
      const started = await rpc("thread/start", {
        cwd,
        ...threadSettingsParams(chatSettings),
      });
      targetThreadId = started.thread.id;
      targetComposerKey = threadComposerKey(targetThreadId, selectionId);
      moveComposerDraft(submissionComposerKey, targetComposerKey);
      cacheThreadSnapshot(threadWithModel(started));
      const pending = {
        id: pendingId,
        text: pendingText,
        attachments,
        threadId: targetThreadId,
        selectionId,
        turnId: null,
      };
      setCachedPendingUser(targetThreadId, pending);
      if (state.pendingUser?.id === pendingId) {
        state.pendingUser.threadId = targetThreadId;
      }
      state.settingsByThread.set(targetThreadId, chatSettingOverrides);
      persistChatSettings();
      state.submittingThreads.add(targetThreadId);
      if (
        selectionId === state.selectionId
        && state.threadId === null
        && state.composerKey === submissionComposerKey
      ) {
        state.threadId = targetThreadId;
        state.composerKey = targetComposerKey;
        ui.title.textContent = threadLabel(started.thread);
        replaceThreadLocation(targetThreadId);
        renderChatSettings();
      }
      showStartedThread(started.thread);
    }
    const result = await rpc("turn/start", {
      threadId: targetThreadId,
      input,
      cwd,
      clientUserMessageId: pendingId,
      ...turnParams,
    });
    if (turnParams.model) {
      rememberChatModel(targetThreadId, turnParams.model);
      const settings = state.settingsByThread.get(targetThreadId);
      if (settings?.model === chatSettingOverrides.model) settings.model = "";
      persistChatSettings();
      if (state.threadId === targetThreadId) renderChatSettings();
    }
    if (result.turn) cacheTurnUpdate(targetThreadId, result.turn);
    if (result.turn?.id) setPendingUserTurn(targetThreadId, result.turn.id);
    if (result.turn?.status === "inProgress") {
      setThreadActivity(targetThreadId, result.turn.id);
    } else {
      clearThreadActivity(targetThreadId);
    }
    refreshThreads();
  } catch (error) {
    if (targetThreadId) {
      setCachedPendingUser(targetThreadId, null);
      state.submittingThreads.delete(targetThreadId);
      if (state.activeTurns.get(targetThreadId) === null) {
        state.activeTurns.delete(targetThreadId);
      }
    }
    if (selectionId === state.selectionId) {
      pendingNode.remove();
      if (state.pendingUser?.id === pendingId) state.pendingUser = null;
      state.items.delete(pendingId);
      if (!state.composerDrafts.has(targetComposerKey)) {
        state.composerDrafts.set(targetComposerKey, draftText);
      }
      if (state.composerKey === targetComposerKey) {
        restoreComposerDraft(targetComposerKey);
        ui.prompt.setSelectionRange?.(ui.prompt.value.length, ui.prompt.value.length);
      }
      state.attachments = attachments;
      renderAttachments();
      notice(error.message);
    } else {
      if (!state.composerDrafts.has(targetComposerKey)) {
        state.composerDrafts.set(targetComposerKey, draftText);
      }
      notice(`Background turn failed: ${error.message}`);
    }
  } finally {
    state.submittingViews.delete(selectionId);
    if (targetThreadId) state.submittingThreads.delete(targetThreadId);
    renderThreads(state.threads);
    updateControls();
  }
}

function renderPendingSteer(pending) {
  pending.node = upsertMessage(
    pending.id, "user", pending.text, false,
    pending.threadId, pending.turnId, pending.attachments,
  );
}

function removePendingSteer(pending) {
  state.pendingSteers.delete(pending.id);
  pending.node?.remove();
  if (state.threadId === pending.threadId) {
    state.items.delete(renderedItemKey(pending.id, pending.threadId, pending.turnId));
  }
}

function reconcileRequestsFromThread(thread) {
  for (const [id, card] of state.requestCards) {
    if (card.requestParams.threadId !== thread?.id) continue;
    const turn = (thread.turns || []).find((entry) => entry.id === card.requestParams.turnId);
    const terminal = turn?.status && turn.status !== "inProgress";
    const disconnectedIdle = card.requestDisconnected && thread.status?.type === "idle"
      && !(thread.turns || []).some((entry) => entry.status === "inProgress");
    if (terminal || disconnectedIdle) removeRequest(id);
  }
}

function steerInputKey(content) {
  return JSON.stringify((content || []).map((part) => ({
    type: part.type, text: part.text, path: part.path, url: part.url,
  })));
}

function reconcilePendingSteer(threadId, turnId, item) {
  if (item?.type !== "userMessage" || item.id == null) return;
  const pending = [...state.pendingSteers.values()].filter((entry) => (
    entry.threadId === threadId && entry.turnId === turnId
  ));
  const match = pending.find((entry) => String(item.id) === entry.id)
    || pending.find((entry) => (
      ![...entry.knownUserIds].some((id) => (
        String(item.id) === String(resolvedThreadItemId(threadId, turnId, id))
      ))
      && steerInputKey(item.content) === steerInputKey(entry.input)
    ));
  // A started/completed pair or repeated snapshot must not consume a second
  // identical reply. Existing messages in this turn are never reply echoes.
  for (const entry of pending) entry.knownUserIds.add(String(item.id));
  if (match) removePendingSteer(match);
}

function reconcileSteersFromThread(thread) {
  for (const turn of thread?.turns || []) {
    for (const item of turn.items || []) {
      reconcilePendingSteer(thread.id, turn.id, item);
    }
  }
}

async function submitSteer({ draftText, text, attachments, input, turnId }) {
  const threadId = state.threadId;
  const composerKey = state.composerKey;
  const id = globalThis.crypto?.randomUUID?.()
    || `reply-${Date.now()}-${state.nextId++}`;
  const turn = findCachedTurn(cachedThread(threadId, false), turnId);
  const pending = {
    id, threadId, turnId, text, attachments, input,
    asyncQuestionIds: pendingAsyncQuestions(threadId).map((question) => question.id),
    knownUserIds: new Set((turn?.items || []).filter((item) => item.type === "userMessage").map((item) => String(item.id))),
  };
  state.pendingSteers.set(id, pending);
  state.steeringThreads.add(threadId);
  clearComposerDraft(composerKey);
  state.attachments = [];
  renderAttachments();
  notice("");
  jumpToPresent();
  renderPendingSteer(pending);
  updateControls();
  try {
    await rpc("turn/steer", {
      threadId, expectedTurnId: turnId, input, clientUserMessageId: id,
    });
    pending.accepted = true;
    // Receipt does not mean the input has been consumed. In particular, do not
    // mark a turn active here: completion may already have arrived.
    void reconcileThreadHistory(threadId);
  } catch (error) {
    if (state.pendingSteers.has(id)) {
      removePendingSteer(pending);
      const currentDraft = state.composerDrafts.get(composerKey) || "";
      state.composerDrafts.set(composerKey, currentDraft ? `${draftText}\n\n${currentDraft}` : draftText);
      if (state.threadId === threadId && state.composerKey === composerKey) {
        restoreComposerDraft(composerKey);
        state.attachments = [...attachments, ...state.attachments];
        renderAttachments();
      } else if (attachments.length) {
        state.composerAttachmentDrafts.set(composerKey, attachments);
      }
      notice(`Reply not confirmed: ${error.message}. Your reply was kept as a draft; it was not sent again.`);
    } else {
      notice(`The reply is in the conversation, but confirmation failed: ${error.message}`);
    }
    // A stale expectedTurnId can mean work ended just before the reply. Refresh
    // state and leave resubmission to the user instead of starting another task.
    if (state.ready) void reconcileThreadHistory(threadId);
  } finally {
    state.steeringThreads.delete(threadId);
    renderThreads(state.threads);
    updateControls();
  }
}

async function stopTurn() {
  const threadId = state.threadId;
  const turnId = selectedTurnId();
  if (!state.ready || !threadId || !turnId || selectedThreadSubmitting()
    || state.interruptingTurns.has(turnId)) return;
  notice("");
  state.interruptingTurns.add(turnId);
  updateControls();
  try {
    await rpc(
      "turn/interrupt",
      { threadId, turnId },
      60000,
      "composer_stop_button",
    );
  } catch (error) {
    notice(`Could not stop the task: ${error.message}`);
  } finally {
    state.interruptingTurns.delete(turnId);
    updateControls();
  }
}

function removeRequest(id) {
  const card = state.requestCards.get(String(id));
  if (card) card.remove();
  state.requestCards.delete(String(id));
  renderThreads(state.threads);
  updateControls();
}

function renderRequests() {
  const inputRequest = selectedInputRequest();
  for (const card of state.requestCards.values()) {
    if (card.requestKind === "input") {
      if (card === inputRequest) renderInputQuestion(card);
      continue;
    }
    card.hidden = card.requestParams.threadId !== state.threadId;
    for (const button of card.requestActions) {
      button.disabled = !state.ready || card.requestDisconnected;
    }
    card.requestConnectionNotice.hidden = !card.requestDisconnected;
  }
}

function removeRequestsForTurn(threadId, turnId = null) {
  for (const [id, card] of state.requestCards) {
    const params = card.requestParams;
    if (params.threadId !== threadId) continue;
    if (turnId && params.turnId && params.turnId !== turnId) continue;
    card.remove();
    state.requestCards.delete(id);
  }
  updateControls();
}

function clearRequests() {
  for (const card of state.requestCards.values()) card.remove();
  state.requestCards.clear();
  updateControls();
}

function disconnectRequests() {
  const cards = [...state.requestCards.entries()];
  state.requestCards.clear();
  for (const [id, card] of cards) {
    card.requestDisconnected = true;
    // The new connection may reuse an old request ID for a different question.
    // Keep stale cards under separate keys until their own request is replayed.
    state.requestCards.set(`disconnected:${state.connectionGeneration}:${id}`, card);
  }
  updateControls();
}

function actionButton(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function sendRequestResponse(card, result = null, error = null) {
  if (state.requestCards.get(String(card.requestId)) !== card) return;
  try {
    if (!state.ready || card.requestDisconnected) {
      throw new Error("Codex is reconnecting");
    }
    respond(card.requestId, result, error);
    removeRequest(card.requestId);
  } catch (sendError) {
    let alert = card.querySelector(".request-error");
    if (!alert) {
      alert = document.createElement("p");
      alert.className = "request-error";
      alert.setAttribute("role", "alert");
      card.append(alert);
    }
    alert.textContent = `${sendError.message}. Your answer has not been sent. Try again when connected.`;
  }
}

function approvalRequest(message, kind) {
  const params = message.params || {};
  const card = document.createElement("article");
  card.className = "request";
  const title = document.createElement("strong");
  title.textContent = kind === "command" ? "Command approval" : "File-change approval";
  const reason = document.createElement("p");
  reason.textContent = params.reason || "Codex requests approval.";
  const detail = document.createElement("pre");
  detail.textContent = params.command || params.cwd || params.grantRoot || params.itemId || "";
  const actions = document.createElement("div");
  actions.className = "actions";

  const decide = (decision) => {
    sendRequestResponse(card, { decision });
  };
  actions.append(
    actionButton("Allow", () => decide("accept")),
    actionButton("Allow session", () => decide("acceptForSession")),
    actionButton("Decline", () => decide("decline")),
    actionButton("Cancel turn", () => decide("cancel")),
  );
  card.append(title, reason, detail, actions);
  addRequest(message.id, card, params, "approval", message.method);
}

function userInputRequest(message) {
  // Keep the native request's lifecycle metadata, but render no separate form.
  const request = document.createElement("div");
  request.inputIndex = 0;
  request.inputAnswers = {};
  request.inputMessageId = `user-input:${state.connectionGeneration}:${message.id}`;
  addRequest(message.id, request, message.params || {}, "input", message.method);
}

function selectedInputRequest() {
  return [...state.requestCards.values()].find((request) => (
    request.requestKind === "input" && request.requestParams.threadId === state.threadId
  ));
}

function renderInputMessage(request, role, text) {
  const { threadId, turnId } = request.requestParams;
  const id = `${request.inputMessageId}:${request.inputIndex}:${role}`;
  const key = renderedItemKey(id, threadId, turnId);
  if (state.items.has(key)) return;
  const item = role === "agent"
    ? { id, type: "agentMessage", phase: "commentary", text }
    : { id, type: "userMessage", content: [{ type: "text", text }] };
  cacheItemUpdate({ threadId, turnId, item });
  upsertMessage(id, role, text, false, threadId, turnId);
}

function renderInputQuestion(request) {
  const questions = request.requestParams.questions || [];
  const question = questions[request.inputIndex];
  if (!question) return;
  const progress = questions.length > 1 ? `Question ${request.inputIndex + 1} of ${questions.length}\n\n` : "";
  renderInputMessage(request, "agent", `${progress}${inputQuestionText(question)}`);
}

function submitUserInput(request, text) {
  if (!text || request.requestDisconnected || !state.ready
    || state.requestCards.get(String(request.requestId)) !== request) return;
  const questions = request.requestParams.questions || [];
  const question = questions[request.inputIndex];
  if (!question) return;
  const answers = { ...request.inputAnswers, [question.id]: { answers: [text] } };
  const complete = request.inputIndex === questions.length - 1;
  try {
    if (complete) respond(request.requestId, { answers });
  } catch (error) {
    notice(`${error.message}. Your answer is still in the text box; it has not been sent again.`);
    return;
  }
  renderInputMessage(request, "user", question.isSecret ? "[Private answer sent]" : text);
  request.inputAnswers = answers;
  request.inputIndex += 1;
  clearComposerDraft(state.composerKey);
  notice("");
  if (complete) removeRequest(request.requestId);
  else updateControls();
}

function unsupportedRequest(message) {
  const card = document.createElement("article");
  card.className = "request";
  const title = document.createElement("strong");
  title.textContent = `Unsupported request: ${message.method}`;
  const detail = document.createElement("pre");
  detail.textContent = JSON.stringify(message.params || {}, null, 2);
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(actionButton("Reject", () => {
    sendRequestResponse(card, null, { code: -32601, message: `Unsupported by Codex Web: ${message.method}` });
  }));
  card.append(title, detail, actions);
  addRequest(message.id, card, message.params || {}, "unsupported", message.method);
}

function requestParamsForMessage(params) {
  const threadId = params.threadId ?? params.conversationId ?? state.threadId;
  return {
    ...params,
    threadId,
    turnId: params.turnId ?? state.activeTurns.get(threadId) ?? null,
  };
}

function addRequest(id, card, params, kind, method) {
  const previous = state.requestCards.get(String(id));
  if (previous) previous.remove();
  card.requestParams = requestParamsForMessage(params);
  card.requestKind = kind;
  card.requestMethod = method;
  card.requestId = id;
  card.requestDisconnected = false;
  card.requestActions = Array.from(card.querySelector(".actions")?.children || []);
  const connectionNotice = document.createElement("p");
  connectionNotice.className = "request-connection";
  connectionNotice.textContent = kind === "input"
    ? "Reconnecting question… Your answer is saved here."
    : "Reconnecting request…";
  card.requestConnectionNotice = connectionNotice;
  card.append(connectionNotice);
  state.requestCards.set(String(id), card);
  if (kind !== "input") ui.requests.append(card);
  renderThreads(state.threads);
  updateControls();
}

function handleServerRequest(message) {
  const params = requestParamsForMessage(message.params || {});
  for (const [id, card] of state.requestCards) {
    if (card.requestMethod !== message.method) continue;
    const previous = card.requestParams;
    if (previous.threadId !== params.threadId || previous.turnId !== params.turnId) continue;
    if (card.requestDisconnected) {
      // Request IDs belong to a connection. Only a replay of the same tool
      // request can make a saved answer safe to send on the new connection.
      const itemId = params.itemId || params.callId;
      if (!itemId || itemId !== (previous.itemId || previous.callId)) continue;
    } else if (id !== String(message.id)) {
      continue;
    }
    if (JSON.stringify(previous.questions) !== JSON.stringify(params.questions)) continue;
    if (JSON.stringify(previous.command) !== JSON.stringify(params.command)) continue;
    if (previous.reason !== params.reason || previous.isBlocking !== params.isBlocking) continue;
    const replaced = state.requestCards.get(String(message.id));
    if (replaced && replaced !== card) replaced.remove();
    state.requestCards.delete(id);
    card.requestId = message.id;
    card.requestParams = params;
    card.requestDisconnected = false;
    const previousError = card.querySelector(".request-error");
    if (previousError) previousError.remove();
    state.requestCards.set(String(message.id), card);
    updateControls();
    return;
  }
  switch (message.method) {
    case "item/commandExecution/requestApproval":
    case "execCommandApproval":
      approvalRequest(message, "command");
      break;
    case "item/fileChange/requestApproval":
    case "applyPatchApproval":
      approvalRequest(message, "file");
      break;
    case "item/tool/requestUserInput":
      userInputRequest(message);
      break;
    default:
      unsupportedRequest(message);
  }
}

async function boot() {
  loadUsageLimitWarning();
  const requestedThreadId = threadIdFromSearch(globalThis.location?.search || "");
  if (requestedThreadId) {
    state.threadId = requestedThreadId;
    state.composerKey = threadComposerKey(requestedThreadId);
    restoreComposerDraft();
  }
  loadStoredChatSettings();
  void loadPinnedThreads(false);
  renderChatSettings();
  try {
    const response = await fetch("/api/config", { cache: "no-store" });
    if (!response.ok) throw new Error(`Unable to load configuration (${response.status})`);
    const config = await response.json();
    globalThis.CodexMarkdown?.configure?.({
      workspaceRoot: config.workspaceRoot,
    });
    state.defaultCwd = config.defaultCwd || state.defaultCwd;
    state.chatDefaults = normalizeChatSettings(config.chatDefaults);
    state.chatDefaults.toolActivity = config.showToolActivity === false ? "hide" : "show";
    state.uploadLimits = config.uploads || null;
    state.historyChunkBytes = config.historyChunkBytes || 0;
    state.threadListHttp = config.threadListHttp === true;
    renderChatSettings();
  } catch (error) {
    notice(`Configuration error: ${error.message}`);
    // Do not download unbounded history when its configuration is unavailable.
    return;
  }
  // The sidebar can load before the live connection finishes initialization.
  // Reuse this request when the socket opens instead of downloading it twice.
  if (state.threadListHttp) state.startupThreadList = loadPinnedThreads(false).then(refreshThreads);
  connect();
}

function promptKeydown(event) {
  if (navigatePromptHistory(event)) {
    event.preventDefault();
    return;
  }
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  ui.composer.requestSubmit();
}

if (globalThis.CODEX_WEB_TEST) {
  globalThis.CodexWebTest = {
    MAX_ACTIVITY_CHARS,
    PRESENT_THRESHOLD_PX,
    THREAD_CACHE_LIMIT,
    THREAD_LIST_PARAMS,
    PINNED_THREADS_STORAGE_KEY,
    DEFAULT_SIDEBAR_WIDTH,
    MIN_SIDEBAR_WIDTH,
    MAX_SIDEBAR_WIDTH,
    SIDEBAR_WIDTH_STORAGE_KEY,
    SIDEBAR_COLLAPSED_STORAGE_KEY,
    SIDEBAR_SWIPE_OPEN_DISTANCE,
    THREAD_QUERY_PARAM,
    attachmentDownloadUrl,
    attachmentPreviewUrl,
    buildTurnInput,
    clearComposerDraft,
    currentPromptHistory,
    handlePromptInput,
    inputText,
    splitAttachedFileReferences,
    userMessagePresentation,
    navigatePromptHistory,
    pendingPromptText,
    promptKeydown,
    rememberThreadPrompt,
    resetPromptHistoryNavigation,
    restoreComposerDraft,
    saveComposerDraft,
    setThreadPromptHistory,
    threadComposerKey,
    threadHref,
    threadIdFromSearch,
    defaultChatSettingOption,
    effectiveChatSettings,
    normalizeChatSettings,
    renderChatSettings,
    loadChatSettingsCatalog,
    saveChatSettingsFromControls,
    setSettingsOpen,
    threadSettingsParams,
    turnSettingsParams,
    beginNewThread,
    canForkResponse,
    forkFromResponse,
    updateResponseForkControls,
    openThread,
    loadOlderHistory,
    refreshPagedHistory,
    applyHistoryChunk,
    newHistoryState,
    cacheItemUpdate,
    cacheThreadSnapshot,
    cacheTurnUpdate,
    cachedThread,
    mergeOrderedById,
    mergeProvisionalThreads,
    mergeThreadSnapshot,
    renderedItemKey,
    handleNotification,
    handleMessagesScroll,
    handleMessagesTouchEnd,
    handleMessagesTouchMove,
    handleMessagesTouchStart,
    handleMessagesWheel,
    isSearchSelectionCurrent,
    jumpToPresent,
    renderThreadHistory,
    renderThinkingIndicator,
    renderLocalPrompt,
    renderThreads,
    loadPinnedThreads,
    applyPinnedThreads,
    legacyPinnedThreads,
    setThreadPinned,
    refreshPinnedThreadsWhenVisible,
    refreshThreads,
    renderThemeControl,
    selectedThreadBusy,
    selectedThreadSubmitting,
    selectedTurnId,
    setThreadActivity,
    showStartedThread,
    submitPrompt,
    handleMessage,
    handleServerRequest,
    renderRequests,
    setQuestionsExpanded,
    removeRequest,
    removeRequestsForTurn,
    clearRequests,
    disconnectRequests,
    cancelSidebarSwipe,
    cancelSidebarResize,
    clampSidebarWidth,
    applyPreferredSidebarWidth,
    finishSidebarResize,
    finishSidebarSwipe,
    handleSidebarCaptureLoss,
    handleSidebarScrimClick,
    handleSidebarScrimPointerDown,
    handleSidebarSwipeCaptureLoss,
    initializeSidebarLayout,
    moveSidebarResize,
    moveSidebarSwipe,
    resizeSidebarFromKeyboard,
    setSidebarCollapsed,
    setSidebarOpen,
    setSidebarWidth,
    sidebarMaxWidth,
    startSidebarResize,
    startSidebarSwipe,
    syncSidebarBreakpoint,
    syncSidebarVisibility,
    toggleSidebar,
    setSearchOpen,
    setPreferencesOpen,
    normalizeSearchResponse,
    parseSearchDate,
    performSearch,
    renderSearchResults,
    validateSearchDates,
    sortThreadsByActivity,
    state,
    threadActivityTimestamp,
    ui,
    updateControls,
    USAGE_LIMIT_STORAGE_KEY,
    applyUsageLimits,
    refreshUsageLimits,
    loadUsageLimitWarning,
    handleUsageLimitStorage,
    observeUsageLimitError,
    notice,
    upsertMessage,
  };
} else {
  window.addEventListener("focus", refreshPinnedThreadsWhenVisible);
  document.addEventListener("visibilitychange", refreshPinnedThreadsWhenVisible);
  window.setInterval(refreshPinnedThreadsWhenVisible, 30000);
  window.addEventListener("storage", handleUsageLimitStorage);
  window.addEventListener("focus", refreshUsageLimitsWhenVisible);
  document.addEventListener("visibilitychange", refreshUsageLimitsWhenVisible);
  ui.composer.addEventListener("submit", submitPrompt);
  renderThemeControl();
  globalThis.CodexTheme?.subscribe(renderThemeControl);
  ui.preferencesToggle.addEventListener("click", () => setPreferencesOpen(true));
  ui.preferencesClose.addEventListener("click", () => setPreferencesOpen(false));
  for (const button of [ui.themeSystem, ui.themeLight, ui.themeDark]) {
    button.addEventListener("click", () => {
      globalThis.CodexTheme?.setPreference(button.dataset.themePreference);
    });
  }
  ui.preferencesDialog.addEventListener("close", () => {
    if (ui.preferencesToggle.getAttribute("aria-expanded") === "true") {
      ui.preferencesToggle.setAttribute("aria-expanded", "false");
      focusPreferencesReturnTarget();
    }
  });
  ui.messages.addEventListener("scroll", handleMessagesScroll, { passive: true });
  ui.messages.addEventListener("wheel", handleMessagesWheel, { passive: true });
  ui.messages.addEventListener("touchstart", handleMessagesTouchStart, { passive: true });
  ui.messages.addEventListener("touchmove", handleMessagesTouchMove, { passive: true });
  ui.messages.addEventListener("touchend", handleMessagesTouchEnd, { passive: true });
  ui.messages.addEventListener("touchcancel", handleMessagesTouchEnd, { passive: true });
  ui.jumpPresent.addEventListener("click", jumpToPresent);
  ui.pendingQuestionsToggle.addEventListener("click", () => {
    setQuestionsExpanded(ui.pendingQuestionsContent.hidden);
  });
  ui.send.addEventListener("click", () => {
    if (ui.send.type === "button") void stopTurn();
  });
  ui.settingsToggle.addEventListener("click", () => setSettingsOpen(!state.settingsOpen));
  ui.refreshModels.addEventListener("click", () => { void loadChatSettingsCatalog(); });
  ui.settingsClose.addEventListener("click", () => setSettingsOpen(false));
  ui.settingsDialog.addEventListener("close", () => {
    if (state.settingsOpen) setSettingsOpen(false);
  });
  for (const select of ui.settingsFields.querySelectorAll("select[data-setting]")) {
    select.addEventListener("change", saveChatSettingsFromControls);
  }
  ui.cwd.addEventListener("input", saveWorkingFolder);
  ui.cwd.addEventListener("change", () => {
    ui.cwd.value = ui.cwd.value.trim();
    saveWorkingFolder();
    renderChatSettings();
    void refreshPermissionProfiles();
  });
  ui.menu.addEventListener("click", toggleSidebar);
  ui.searchMenu.addEventListener("click", toggleSidebar);
  ui.sidebarToggle.addEventListener("click", () => {
    setSidebarCollapsed(!state.sidebarCollapsed);
  });
  ui.closeSidebar.addEventListener("click", () => {
    if (sidebarIsMobile()) setSidebarOpen(false);
    else setSidebarCollapsed(true);
  });
  ui.sidebarScrim.addEventListener("pointerdown", handleSidebarScrimPointerDown);
  ui.sidebarScrim.addEventListener("click", handleSidebarScrimClick);
  ui.sidebarSwipeEdge.addEventListener("pointerdown", startSidebarSwipe);
  ui.sidebarSwipeEdge.addEventListener("pointermove", moveSidebarSwipe);
  ui.sidebarSwipeEdge.addEventListener("pointerup", finishSidebarSwipe);
  ui.sidebarSwipeEdge.addEventListener("pointercancel", finishSidebarSwipe);
  ui.sidebarSwipeEdge.addEventListener(
    "lostpointercapture",
    handleSidebarSwipeCaptureLoss,
  );
  ui.sidebarResizer.addEventListener("pointerdown", startSidebarResize);
  ui.sidebarResizer.addEventListener("pointermove", moveSidebarResize);
  ui.sidebarResizer.addEventListener("pointerup", finishSidebarResize);
  ui.sidebarResizer.addEventListener("pointercancel", finishSidebarResize);
  ui.sidebarResizer.addEventListener(
    "lostpointercapture",
    handleSidebarCaptureLoss,
  );
  ui.sidebarResizer.addEventListener("keydown", resizeSidebarFromKeyboard);
  ui.searchChats.addEventListener("click", () => {
    setSidebarOpen(false, false);
    setSearchOpen(true);
  });
  ui.searchForm.addEventListener("submit", performSearch);
  ui.searchClear.addEventListener("click", (event) => {
    event.preventDefault();
    clearSearch();
  });
  for (const control of [ui.searchFrom, ui.searchTo, ui.searchSort]) {
    control.addEventListener("change", () => {
      if (ui.searchQuery.value.trim()) performSearch();
      else validateSearchDates();
    });
  }
  ui.newThread.addEventListener("click", () => {
    setSidebarOpen(false, false);
    beginNewThread();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (ui.preferencesDialog.open || ui.settingsDialog.open) return;
    if (sidebarIsMobile() && state.sidebarOpen) setSidebarOpen(false);
    else if (state.searchOpen) setSearchOpen(false);
  });
  const mobileLayout = window.matchMedia("(max-width: 760px)");
  if (mobileLayout.addEventListener) {
    mobileLayout.addEventListener("change", syncSidebarBreakpoint);
  } else {
    mobileLayout.addListener(syncSidebarBreakpoint);
  }
  window.addEventListener("resize", applyPreferredSidebarWidth, { passive: true });
  window.addEventListener("blur", () => {
    cancelSidebarResize(true);
    cancelSidebarSwipe();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker?.register("/service-worker.js", { scope: "/" })
      .catch((error) => globalThis.console?.warn?.("Service worker registration failed:", error));
  }, { once: true });
  initializeSidebarLayout();
  setSearchOpen(false, false);
  setSettingsOpen(false, false);
  ui.fileInput.addEventListener("change", () => uploadFiles(ui.fileInput.files));
  ui.prompt.addEventListener("input", handlePromptInput);
  ui.prompt.addEventListener("keydown", promptKeydown);
  ui.prompt.addEventListener("paste", (event) => {
    const files = [...(event.clipboardData?.files || [])];
    if (!files.length) return;
    event.preventDefault();
    uploadFiles(files);
  });
  for (const eventName of ["dragenter", "dragover"]) {
    ui.composer.addEventListener(eventName, (event) => {
      event.preventDefault();
      if (!ui.fileInput.disabled) ui.composer.classList.add("drop-target");
    });
  }
  ui.composer.addEventListener("dragleave", (event) => {
    if (!ui.composer.contains(event.relatedTarget)) {
      ui.composer.classList.remove("drop-target");
    }
  });
  ui.composer.addEventListener("drop", (event) => {
    event.preventDefault();
    ui.composer.classList.remove("drop-target");
    uploadFiles(event.dataTransfer?.files || []);
  });

  let followAfterMath = false;
  let mathAnchor = null;
  document.addEventListener("codex:before-math-render", () => {
    followAfterMath = shouldFollowMessages();
    mathAnchor = followAfterMath ? null : historyViewportAnchor();
  });
  document.addEventListener("codex:after-math-render", () => {
    const node = mathAnchor && state.items.get(mathAnchor.key)?.node;
    if (node) {
      ui.messages.scrollTop += node.getBoundingClientRect().top - mathAnchor.top;
      rememberMessagesScrollTop();
    }
    presentContentChanged(followAfterMath);
  });
  boot();
}
