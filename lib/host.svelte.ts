import { resolvedLanguage, t } from './i18n.svelte';
import { contextBlocks, imageBlocks, largeFiles, sharedTabBlock, type Attachment } from './attachments';
import { cancelPick, describePicked, pickElement, type PickedElement } from './element-picker';
import { describeBookmark, describeTab, describeTarget, isAgentTab, isErrorPageTab, isReadableUrl, readExcerpt, runBrowserTool } from './page-tools';
import { recallQuestions, rememberQuestion, siteOf } from './site-memory';
import { queryBrowserTabs } from './ui-mode';
import { cleanTitle, loadSessionRecords, saveSessionRecords, titleFrom, type SessionRecord } from './sessions.svelte';
import { HOST_NAME, type AgentQuestion, type ClientMessage, type ConfigChange, type ConfigPreview, type ConfigScope, type ConfigSnapshot, type ContextUsage, type Effort, type CommandInfo, type HistoryItem, type HostInfo, type HostMessage, type McpServerInput, type McpStatus, type ModelOption, type PermissionMode, type SkillDetail, type SkillScope, type ToolArgs, type ToolName } from './protocol';

export type TurnOutcome = 'done' | 'interrupted' | 'failed';
/** A user message opens a turn; the turn's clock and verdict live on it. */
export type UserItem = { role: 'user'; text: string; elements?: PickedElement[]; /** Last message before this turn: where a fork rewinds to. */ parentUuid?: string; attachments?: Attachment[]; /** The active tab that was being shared when this was sent. */ sharedTab?: { name: string; url: string }; /** Attachment blocks of a restored prompt. */ extras?: number; startedAt?: number; endedAt?: number; outcome?: TurnOutcome };
export type AssistantItem = { role: 'assistant'; text: string };
/** `endedAt` unset means still streaming; the span gives "Thought for 3s". */
export type ThinkingItem = { role: 'thinking'; text: string; startedAt: number; endedAt?: number };
/** `images` are data URLs of what the tool returned (a screenshot), shown under the step. */
export type ToolItem = { role: 'tool'; name: ToolName; status: 'running' | 'done' | 'error'; args?: ToolArgs; detail?: string; images?: string[] };
/** A tool the agent ran itself, such as an MCP server's. `callId` pairs the result with the call. */
export type McpItem = { role: 'mcp'; callId?: string; name: string; status: 'running' | 'done' | 'error'; input?: string; detail?: string };
/** The user's answer to a permission request, kept in the transcript as a one-line record. */
export type DecisionItem = { role: 'decision'; tool: string; allow: boolean; forChat: boolean };
export type ChatMessage = UserItem | AssistantItem | ThinkingItem | ToolItem | McpItem | DecisionItem;
export type QueuedMessage = { text: string; elements?: PickedElement[]; attachments: Attachment[]; target?: SendTarget };
export type HostStatus = 'connecting' | 'ready' | 'disconnected';
/** Runs arbitrary JavaScript in the page, so it is confirmed every time: "allow for this chat" does not apply. */
const ALWAYS_ASK = 'mcp__browser__evaluate';
const PREFERENCE_KEY = 'pangolin.modelPreference';
const PROJECT_KEY = 'pangolin.project';
const USAGE_KEY = 'pangolin.contextUsage';
const MAX_RECENT_PROJECTS = 8;

export type PageTab = { id: number; title: string; url: string; favIconUrl?: string; loading: boolean; error?: boolean };
type SendTarget = { sharing: boolean; tab: PageTab | null };
export type PermissionPrompt = {
  requestId: string;
  tool: string;
  input: Record<string, unknown>;
  /** What the call acts on, looked up now: the element for click/type/select, the tab for close_tab, the bookmark for removing one. `null` when it is gone. */
  target?: { tag: string; text: string } | null;
  /** An explicit ask rule in Claude's settings forces this prompt; it cannot be remembered for the chat. */
  askRule?: boolean;
};

type HostState = {
  leaderId: string;
  status: HostStatus;
  error: string | null;
  messages: ChatMessage[];
  busy: boolean;
  permission: PermissionPrompt | null;
  question: { requestId: string; questions: AgentQuestion[] } | null;
  models: ModelOption[];
  modelsLoaded: boolean;
  commands: CommandInfo[];
  hostVersion: string | null;
  info: HostInfo | null;
  permissionMode: PermissionMode;
  modelsError: string | null;
  model: string | null;
  effort: Effort | null;
  activeModelId: string | null;
  contextUsage: ContextUsage | null;
  project: string | null;
  recentProjects: string[];
  sessions: SessionRecord[];
  sessionsLoaded: boolean;
  currentSessionId: string | null;
  loadingSession: boolean;
  queue: QueuedMessage[];
  sessionId?: string;
  lastUuid?: string;
  firstPrompt: string;
  allowedTools: string[];
  /** One per entry of `messages` / `queue`: which of the leader's objects it is. */
  messageIds: string[];
  queueIds: string[];
};

/** Bring `target` to `source` in place, writing only the fields that changed. */
function patch(target: object, source: object) {
  const to = target as Record<string, unknown>;
  const from = source as Record<string, unknown>;
  for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
  for (const [key, value] of Object.entries(from)) {
    const old = to[key];
    if (old === value) continue;
    if (typeof old === 'object' && old !== null && typeof value === 'object' && value !== null && JSON.stringify(old) === JSON.stringify(value)) continue;
    to[key] = value;
  }
}

type RemoteMethod =
  | 'send'
  | 'removeQueued'
  | 'restoreQueued'
  | 'retry'
  | 'edit'
  | 'cancel'
  | 'newChat'
  | 'answerPermission'
  | 'answerQuestion'
  | 'setModel'
  | 'setEffort'
  | 'setPermissionMode'
  | 'chooseProject'
  | 'pickFolder'
  | 'openSession'
  | 'renameSession'
  | 'deleteSession'
  | 'suggest'
  | 'readConfig'
  | 'readMcpStatus'
  | 'readSkill'
  | 'testMcpServer'
  | 'previewConfig'
  | 'applyConfig';

type SyncMessage =
  | { type: 'pangolin.hello'; from: string }
  | { type: 'pangolin.leaderLeft'; leaderId: string }
  | { type: 'state'; from: string; to?: string; state: HostState }
  | { type: 'rpc'; from: string; to: string; id: string; method: RemoteMethod; args: unknown[] }
  | { type: 'rpc-result'; from: string; to: string; id: string; ok: boolean; value?: unknown; error?: string };

/**
 * Connects the Side Panel directly to the native host (a service worker would be suspended mid-stream).
 * Every tab's floating panel uses this class, so one panel owns the host and the others mirror its state.
 */
export class HostConnection {
  status = $state<HostStatus>('connecting');
  error = $state<string | null>(null);
  messages = $state<ChatMessage[]>([]);
  busy = $state(false);
  permission = $state<PermissionPrompt | null>(null);
  /** Questions the agent is waiting on; shown as a form. */
  question = $state<{ requestId: string; questions: AgentQuestion[] } | null>(null);
  /** The tab the agent can see: the active tab, until the user stops sharing it. */
  tab = $state<PageTab | null>(null);
  sharing = $state(true);
  /** The elements the user clicked on the page, in order; attached to the next prompt. */
  picked = $state<PickedElement[]>([]);
  picking = $state(false);
  models = $state<ModelOption[]>([]);
  modelsLoaded = $state(false);
  commands = $state<CommandInfo[]>([]);
  hostVersion = $state<string | null>(null);
  info = $state<HostInfo | null>(null);
  /** Claude Code's permission mode for the current folder; `bypassPermissions` is full access. */
  permissionMode = $state<PermissionMode>('default');
  modelsError = $state<string | null>(null);
  /** `null` follows the local Claude Code setting. */
  model = $state<string | null>(null);
  /** `null` uses the model's own default effort. */
  effort = $state<Effort | null>(null);
  /** Model id reported by the last run, so "Default" can say what it resolves to. */
  activeModelId = $state<string | null>(null);
  /** Context-window use reported by the last completed run of this chat. */
  contextUsage = $state<ContextUsage | null>(null);
  /** Project folder of the current chat, and of the next new one. `null` is the home folder. */
  project = $state<string | null>(null);
  /** Folders used before, newest first, for quick switching. */
  recentProjects = $state<string[]>([]);
  /** Past chats of this extension, newest first. */
  sessions = $state<SessionRecord[]>([]);
  sessionsLoaded = $state(false);
  /** The chat being shown; set once the host reports a session or a restored one has loaded. */
  currentSessionId = $state<string | null>(null);
  loadingSession = $state(false);
  /** Messages sent while a run is open; they go out one by one as runs finish. */
  queue = $state<QueuedMessage[]>([]);

  #port: chrome.runtime.Port | null = null;
  #configPending = new Map<
    string,
    { resolve: (message: Extract<HostMessage, { type: 'config' }>) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  #folderPending = new Map<string, { resolve: (path: string | null) => void; reject: (error: Error) => void }>();
  #suggestPending = new Map<string, { resolve: (items: string[]) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  /** Suggestions per language and URL, so switching tabs back does not ask the model again. */
  #suggestCache = new Map<string, string[]>();
  #suggestLoading = new Map<string, Promise<string[]>>();
  #projectLoaded: Promise<void> = Promise.resolve();
  #sessionId: string | undefined;
  #activeId: string | null = null;
  #cancelled = false;
  #firstPrompt = '';
  #lastUuid: string | undefined;
  #pendingEdit: { text: string; elements?: PickedElement[]; attachments?: Attachment[]; index: number; parentUuid: string; target: SendTarget } | null = null;
  #workingTabId: number | null = null;
  #lastActiveTabId: number | null = null;
  #pickTabId: number | null = null;
  /** Tools the user allowed for the rest of this chat. Cleared by a new chat; never persisted. */
  #allowedTools = new Set<string>();
  #id = crypto.randomUUID();
  #leader = $state(false);
  #leaderId: string | null = null;
  #onRuntimeMessage: ((message: unknown, sender: chrome.runtime.MessageSender) => void) | null = null;
  #electTimer: ReturnType<typeof setInterval> | null = null;
  #releaseLeaderLock: (() => void) | null = null;
  #stopped = false;
  #syncRoot: (() => void) | null = null;
  #syncTimer: ReturnType<typeof setTimeout> | null = null;
  #rpcPending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  /**
   * Ids of the message and queue objects. The leader keeps one object per entry and edits it in place, and the
   * transcript is keyed by those objects; with the ids, the other pages keep theirs the same way.
   */
  #itemIds = new WeakMap<object, string>();

  /** Whether this page holds the host connection; the other chat pages mirror it. */
  get leader() {
    return this.#leader;
  }

  connect(): () => void {
    const stopWatching = this.#watchTab();
    this.#startSync();
    const cleanup = () => {
      if (this.#stopped) return;
      this.#stopped = true;
      // After an extension reload this page's context is dead: chrome.* is gone and its listeners died with it.
      if (chrome.runtime?.id) stopWatching();
      this.#stopSync();
      if (this.#port) {
        const port = this.#port;
        this.#port = null;
        try {
          port.disconnect();
        } catch {
          // already disconnected
        }
      }
    };
    window.addEventListener('pagehide', cleanup, { once: true });
    return () => {
      window.removeEventListener('pagehide', cleanup);
      cleanup();
    };
  }

  #startSync() {
    this.#onRuntimeMessage = (message, sender) => {
      if (sender.id === chrome.runtime.id) this.#onSyncMessage(message as SyncMessage);
    };
    chrome.runtime.onMessage.addListener(this.#onRuntimeMessage);
    void this.#elect();
    this.#electTimer = setInterval(() => {
      if (!this.#leader) void this.#elect();
    }, 15_000);
  }

  #stopSync() {
    const alive = Boolean(chrome.runtime?.id);
    if (this.#leader && alive) {
      void chrome.runtime.sendMessage({ type: 'pangolin.leave', clientId: this.#id }).catch(() => {});
    }
    if (this.#syncTimer) clearTimeout(this.#syncTimer);
    this.#syncTimer = null;
    if (this.#electTimer) clearInterval(this.#electTimer);
    this.#electTimer = null;
    this.#syncRoot?.();
    this.#syncRoot = null;
    this.#releaseLeaderLock?.();
    this.#releaseLeaderLock = null;
    if (this.#onRuntimeMessage && alive) chrome.runtime.onMessage.removeListener(this.#onRuntimeMessage);
    this.#onRuntimeMessage = null;
    for (const pending of this.#rpcPending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(t('The other chat window closed before answering.')));
    }
    this.#rpcPending.clear();
  }

  async #elect() {
    if (this.#stopped) return;
    try {
      const result = await chrome.runtime.sendMessage({ type: 'pangolin.elect', clientId: this.#id }) as
        | { leader?: boolean; leaderId?: string | null }
        | undefined;
      if (this.#stopped) return;
      if (result?.leader === true) {
        this.#becomeLeader();
        return;
      }
      if (result?.leaderId) {
        this.#leaderId = result.leaderId;
        this.#sendSync({ type: 'pangolin.hello', from: this.#id });
      }
    } catch {
    }
  }

  #sendSync(message: SyncMessage) {
    if (chrome.runtime?.id) void chrome.runtime.sendMessage(message).catch(() => {});
  }

  #becomeLeader() {
    if (this.#leader) return;
    this.#leader = true;
    this.#leaderId = this.#id;
    // Chrome does not freeze a background page that holds a Web Lock. A frozen leader would stall every chat window
    // until its tab is shown again, so hold one for as long as this page leads. The name is ours alone: nothing waits.
    void navigator.locks.request(`pangolin.chatLeader.${this.#id}`, () => new Promise<void>((resolve) => (this.#releaseLeaderLock = resolve)));
    if (this.busy) {
      const turn = this.messages.findLast((m) => m.role === 'user');
      if (turn?.role === 'user' && turn.endedAt === undefined) {
        turn.endedAt = Date.now();
        turn.outcome = 'interrupted';
      }
      this.busy = false;
      this.permission = null;
      this.question = null;
    }
    this.#connectHost();
    this.#publishState();
    this.#syncRoot = $effect.root(() => {
      $effect(() => {
        this.#snapshot();
        this.#schedulePublish();
      });
    });
  }

  #connectHost() {
    this.status = 'connecting';
    this.error = null;
    void this.#loadPreference();
    this.#projectLoaded = this.#loadProject();
    void loadSessionRecords().then((records) => {
      this.sessions = records;
      this.sessionsLoaded = true;
    });

    const port = chrome.runtime.connectNative(HOST_NAME);
    this.#port = port;

    port.onMessage.addListener((msg: HostMessage) => {
      if (msg.type === 'ready') {
        this.status = 'ready';
        this.hostVersion = msg.version;
        void this.#projectLoaded.then(() => {
          if (this.#port !== port) return;
          this.#post({ type: 'list_models', cwd: this.project ?? undefined } satisfies ClientMessage);
          return this.#restoreLatest();
        });
        return;
      }
      if (msg.type === 'info') {
        const { type: _type, ...info } = msg;
        this.info = info;
        return;
      }
      if (msg.type === 'commands') {
        this.commands = msg.commands;
        return;
      }
      if (msg.type === 'permission_mode') {
        if (msg.error) this.error = msg.error;
        else this.permissionMode = msg.mode;
        return;
      }
      if (msg.type === 'history') {
        this.#applyHistory(msg.sessionId, msg.items, msg.lastUuid, msg.error);
        return;
      }
      if (msg.type === 'context_usage') {
        if (msg.sessionId === this.#sessionId && !this.contextUsage) this.contextUsage = msg.contextUsage;
        return;
      }
      if (msg.type === 'session_titles') {
        this.#applySessionTitles(msg.titles);
        return;
      }
      if (msg.type === 'forked') {
        this.#applyFork(msg.from, msg.sessionId, msg.error);
        return;
      }
      if (msg.type === 'models') {
        this.models = msg.models;
        this.modelsError = msg.error ?? null;
        this.modelsLoaded = true;
        // A saved choice may no longer exist (model retired, different account).
        if (msg.models.length && this.model && !msg.models.some((m) => m.value === this.model)) this.setModel(null);
        return;
      }
      if (msg.type === 'folder') {
        const pending = this.#folderPending.get(msg.id);
        this.#folderPending.delete(msg.id);
        if (msg.error) pending?.reject(new Error(msg.error));
        else pending?.resolve(msg.path ?? null);
        return;
      }
      if (msg.type === 'suggestions') {
        const pending = this.#suggestPending.get(msg.id);
        this.#suggestPending.delete(msg.id);
        if (pending) {
          clearTimeout(pending.timer);
          pending.resolve(msg.items);
        }
        return;
      }
      if (msg.type === 'config') {
        const pending = this.#configPending.get(msg.id);
        if (!pending) return;
        this.#configPending.delete(msg.id);
        clearTimeout(pending.timer);
        if (msg.error) pending.reject(new Error(msg.error));
        else pending.resolve(msg);
        return;
      }
      if (msg.id !== this.#activeId) return; // late event from an obsolete run
      switch (msg.type) {
        case 'session':
          this.#sessionId = msg.sessionId;
          this.currentSessionId = msg.sessionId;
          this.#remember(msg.sessionId);
          this.activeModelId = msg.model;
          if (msg.permissionMode) this.permissionMode = msg.permissionMode;
          break;
        case 'delta': {
          this.#endThinking();
          const last = this.messages.at(-1);
          if (last?.role === 'assistant') last.text += msg.text;
          else this.messages.push({ role: 'assistant', text: msg.text });
          break;
        }
        case 'thinking': {
          const last = this.messages.at(-1);
          if (last?.role === 'thinking' && last.endedAt === undefined) last.text += msg.text;
          else this.messages.push({ role: 'thinking', text: msg.text, startedAt: Date.now() });
          break;
        }
        case 'tool_use':
          this.#endThinking();
          this.messages.push({ role: 'mcp', callId: msg.callId, name: msg.name, status: 'running', input: msg.input });
          break;
        case 'tool_end': {
          const call = this.messages.findLast((m) => m.role === 'mcp' && m.callId === msg.callId);
          if (call?.role === 'mcp') {
            call.status = msg.ok ? 'done' : 'error';
            call.detail = msg.content;
          }
          break;
        }
        case 'tool_request':
          this.#endThinking();
          void this.#runTool(msg.id, msg.callId, msg.name, msg.args);
          break;
        case 'permission_request':
          void this.#askPermission(msg.requestId, msg.tool, msg.input, msg.askRule);
          break;
        case 'question_request':
          this.#endThinking();
          this.question = { requestId: msg.requestId, questions: msg.questions };
          break;
        case 'done':
          this.#lastUuid = msg.lastUuid ?? this.#lastUuid;
          if (msg.contextUsage) {
            this.contextUsage = msg.contextUsage;
            // Other tabs' windows restoring this chat read it back instead of waiting for a slow re-measure.
            if (this.#sessionId) void chrome.storage.local.set({ [USAGE_KEY]: { sessionId: this.#sessionId, usage: $state.snapshot(msg.contextUsage) } });
          }
          this.#finish(this.#cancelled ? 'interrupted' : 'done');
          this.#sendNext();
          break;
        case 'error':
          this.#finish('failed');
          this.error = msg.message;
          break;
      }
    });

    port.onDisconnect.addListener(() => {
      if (this.#port === port) this.#port = null;
      this.status = 'disconnected';
      this.#finish('failed');
      const reason = new Error(chrome.runtime.lastError?.message ?? t('Host disconnected'));
      for (const pending of this.#configPending.values()) {
        clearTimeout(pending.timer);
        pending.reject(reason);
      }
      this.#configPending.clear();
      for (const pending of this.#folderPending.values()) pending.reject(reason);
      this.#folderPending.clear();
      for (const pending of this.#suggestPending.values()) {
        clearTimeout(pending.timer);
        pending.reject(reason);
      }
      this.#suggestPending.clear();
      this.error = reason.message;
    });

  }

  /** Send to the host if the port is still open; a lost connection is reported by onDisconnect. */
  #post(message: ClientMessage): boolean {
    if (!this.#port) return false;
    try {
      this.#port.postMessage(message);
      return true;
    } catch {
      return false;
    }
  }

  #snapshot(): HostState {
    return {
      leaderId: this.#id,
      status: this.status,
      error: this.error,
      messages: $state.snapshot(this.messages),
      busy: this.busy,
      permission: $state.snapshot(this.permission),
      question: $state.snapshot(this.question),
      models: $state.snapshot(this.models),
      modelsLoaded: this.modelsLoaded,
      commands: $state.snapshot(this.commands),
      hostVersion: this.hostVersion,
      info: $state.snapshot(this.info),
      permissionMode: this.permissionMode,
      modelsError: this.modelsError,
      model: this.model,
      effort: this.effort,
      activeModelId: this.activeModelId,
      contextUsage: $state.snapshot(this.contextUsage),
      project: this.project,
      recentProjects: $state.snapshot(this.recentProjects),
      sessions: $state.snapshot(this.sessions),
      sessionsLoaded: this.sessionsLoaded,
      currentSessionId: this.currentSessionId,
      loadingSession: this.loadingSession,
      queue: $state.snapshot(this.queue),
      sessionId: this.#sessionId,
      lastUuid: this.#lastUuid,
      firstPrompt: this.#firstPrompt,
      allowedTools: [...this.#allowedTools],
      messageIds: this.#idsOf(this.messages),
      queueIds: this.#idsOf(this.queue),
    };
  }

  #idsOf(items: readonly object[]): string[] {
    return items.map((item) => {
      let id = this.#itemIds.get(item);
      if (!id) this.#itemIds.set(item, (id = crypto.randomUUID()));
      return id;
    });
  }

  /** The leader's list, using this page's own object wherever it already has one with that id, updated in place. */
  #reuse<T extends object>(current: T[], next: T[], ids: string[]): T[] {
    const known = new Map<string, T>();
    for (const item of current) {
      const id = this.#itemIds.get(item);
      if (id) known.set(id, item);
    }
    return next.map((item, i) => {
      const id = ids[i];
      const kept = id === undefined ? undefined : known.get(id);
      if (!kept) return item;
      patch(kept, item);
      return kept;
    });
  }

  /** Remember the ids of a list just taken from the leader (its new entries are proxies only once assigned). */
  #tag(items: readonly object[], ids: string[]) {
    items.forEach((item, i) => {
      const id = ids[i];
      if (id !== undefined) this.#itemIds.set(item, id);
    });
  }

  #schedulePublish() {
    if (!this.#leader || this.#syncTimer) return;
    this.#syncTimer = setTimeout(() => {
      this.#syncTimer = null;
      this.#publishState();
    }, 40);
  }

  #publishState(to?: string) {
    if (!this.#leader) return;
    this.#sendSync({
      type: 'state',
      from: this.#id,
      ...(to ? { to } : {}),
      state: this.#snapshot(),
    } satisfies SyncMessage);
  }

  #applyState(state: HostState) {
    this.#leaderId = state.leaderId;
    this.status = state.status;
    this.error = state.error;
    // Keep the objects already shown: swapping in fresh copies would rebuild every turn on each streamed update.
    this.messages = this.#reuse(this.messages, state.messages, state.messageIds);
    this.#tag(this.messages, state.messageIds);
    this.busy = state.busy;
    this.permission = state.permission;
    this.question = state.question;
    this.models = state.models;
    this.modelsLoaded = state.modelsLoaded;
    this.commands = state.commands;
    this.hostVersion = state.hostVersion;
    this.info = state.info;
    this.permissionMode = state.permissionMode;
    this.modelsError = state.modelsError;
    this.model = state.model;
    this.effort = state.effort;
    this.activeModelId = state.activeModelId;
    this.contextUsage = state.contextUsage;
    this.project = state.project;
    this.recentProjects = state.recentProjects;
    this.sessions = state.sessions;
    this.sessionsLoaded = state.sessionsLoaded;
    this.currentSessionId = state.currentSessionId;
    this.loadingSession = state.loadingSession;
    this.queue = this.#reuse(this.queue, state.queue, state.queueIds);
    this.#tag(this.queue, state.queueIds);
    this.#sessionId = state.sessionId;
    this.#lastUuid = state.lastUuid;
    this.#firstPrompt = state.firstPrompt;
    this.#allowedTools = new Set(state.allowedTools);
  }

  #onSyncMessage(message: SyncMessage) {
    if (!message || this.#stopped) return;
    if (message.type === 'pangolin.leaderLeft') {
      if (!this.#leader && this.#leaderId === message.leaderId) void this.#elect();
      return;
    }
    if (message.type === 'pangolin.hello') {
      if (this.#leader && message.from !== this.#id) this.#publishState(message.from);
      return;
    }
    if (message.type === 'state') {
      if (this.#leader || (message.to && message.to !== this.#id)) return;
      this.#applyState(message.state);
      return;
    }
    if (message.type === 'rpc') {
      if (!this.#leader || message.to !== this.#id) return;
      void this.#answerRpc(message);
      return;
    }
    if (message.type === 'rpc-result') {
      if (message.to !== this.#id) return;
      const pending = this.#rpcPending.get(message.id);
      if (!pending) return;
      this.#rpcPending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.ok) pending.resolve(message.value);
      else pending.reject(new Error(message.error ?? t('The other chat window could not complete this action.')));
    }
  }

  #rpc(method: RemoteMethod, args: unknown[], timeoutMs = 300_000): Promise<unknown> {
    if (!this.#leaderId) return Promise.reject(new Error(t('The local host is not connected.')));
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#rpcPending.delete(id);
        reject(new Error(t('The other chat window did not respond.')));
      }, timeoutMs);
      this.#rpcPending.set(id, { resolve, reject, timer });
      try {
        this.#sendSync({ type: 'rpc', from: this.#id, to: this.#leaderId!, id, method, args });
      } catch (error) {
        clearTimeout(timer);
        this.#rpcPending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  async #answerRpc(message: Extract<SyncMessage, { type: 'rpc' }>) {
    try {
      const value = await this.#runRpc(message.method, message.args);
      this.#sendSync({ type: 'rpc-result', from: this.#id, to: message.from, id: message.id, ok: true, value });
    } catch (error) {
      this.#sendSync({
        type: 'rpc-result',
        from: this.#id,
        to: message.from,
        id: message.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      } satisfies SyncMessage);
    }
  }

  async #runRpc(method: RemoteMethod, args: unknown[]): Promise<unknown> {
    switch (method) {
      case 'send':
        this.#enqueueSend(
          args[0] as string,
          args[2] as PickedElement[] | undefined,
          args[1] as Attachment[],
          args[3] as SendTarget,
        );
        return;
      case 'removeQueued':
        this.removeQueued(args[0] as number);
        return;
      case 'restoreQueued':
        this.restoreQueued(args[0] as number, args[1] as QueuedMessage);
        return;
      case 'retry':
        return this.#retryAt(args[0] as number, args[1] as SendTarget);
      case 'edit':
        return this.#editAt(args[0] as number, args[1] as string, args[2] as SendTarget);
      case 'cancel':
        this.cancel();
        return;
      case 'newChat':
        this.newChat();
        return;
      case 'answerPermission':
        this.answerPermission(args[0] as boolean, args[1] as boolean);
        return;
      case 'answerQuestion':
        this.answerQuestion(args[0] as Record<string, string> | null);
        return;
      case 'setModel':
        this.setModel(args[0] as string | null);
        return;
      case 'setEffort':
        this.setEffort(args[0] as Effort | null);
        return;
      case 'setPermissionMode':
        this.setPermissionMode(args[0] as PermissionMode);
        return;
      case 'chooseProject':
        this.chooseProject(args[0] as string | null);
        return;
      case 'pickFolder':
        return this.pickFolder();
      case 'openSession':
        this.openSession(args[0] as string);
        return;
      case 'renameSession':
        this.renameSession(args[0] as string, args[1] as string);
        return;
      case 'deleteSession':
        this.deleteSession(args[0] as string);
        return;
      case 'suggest':
        return this.suggest(args[0] as PageTab, args[1] as string[]);
      case 'readConfig':
        return this.readConfig();
      case 'readMcpStatus':
        return this.readMcpStatus();
      case 'readSkill':
        return this.readSkill(args[0] as string, args[1] as SkillScope);
      case 'testMcpServer':
        return this.testMcpServer(args[0] as McpServerInput, args[1] as { name: string; scope: ConfigScope } | undefined);
      case 'previewConfig':
        return this.previewConfig(args[0] as ConfigChange);
      case 'applyConfig':
        return this.applyConfig(args[0] as ConfigChange, args[1] as string);
    }
  }

  /** Follow the active tab; switching tabs shares the new one again. */
  #watchTab(): () => void {
    let sequence = 0;
    let known: { key: string; error: boolean } | null = null;
    const refresh = async () => {
      const id = ++sequence;
      const [t] = await queryBrowserTabs({ active: true });
      if (id !== sequence) return;
      if (t?.id === undefined) {
        this.tab = null;
        return;
      }
      const base = { id: t.id, title: t.title ?? '', url: t.url ?? '', favIconUrl: t.favIconUrl, loading: t.status === 'loading' };
      // A new load may recover from (or land on) an error page.
      if (base.loading) known = null;
      const samePage = this.tab?.id === base.id && this.tab.url === base.url;
      const key = `${base.id}:${base.url}:${t.status}`;
      const cached = known?.key === key ? known.error : undefined;
      if (!base.loading && isReadableUrl(base.url) && cached === undefined) {
        this.tab = { ...base, error: samePage ? (this.tab?.error ?? false) : false };
        const error = await isErrorPageTab(t.id);
        if (id !== sequence) return;
        known = { key, error };
        this.tab = { ...base, error };
        return;
      }
      this.tab = { ...base, error: cached ?? (samePage ? (this.tab?.error ?? false) : false) };
    };
    const onActivated = () => {
      this.sharing = true;
      this.picked = []; // the element belongs to the page it was picked on
      void this.cancelPick();
      void refresh();
    };
    const onUpdated = (_id: number, _info: chrome.tabs.OnUpdatedInfo, t: chrome.tabs.Tab) => {
      if (t.active) void refresh();
    };
    // Switching between browser windows activates no tab; the standalone chat window follows the window in front.
    const onFocusChanged = () => void refresh();
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.windows.onFocusChanged.addListener(onFocusChanged);
    void refresh();
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.windows.onFocusChanged.removeListener(onFocusChanged);
    };
  }

  async startPick() {
    if (this.picking || !this.tab) return;
    const tabId = this.tab.id;
    this.picking = true;
    this.#pickTabId = tabId;
    try {
      const els = await pickElement(tabId, {
        pick: t('Click an element to select · Esc to cancel'),
        parent: t('Parent'),
        child: t('Child'),
        prev: t('Previous'),
        next: t('Next'),
        add: t('Add'),
        confirm: t('Confirm'),
        cancel: t('Cancel'),
      });
      if (els && this.#pickTabId === tabId) {
        const seen = new Set(this.picked.map((p) => p.selector));
        const added = els.filter((el) => !seen.has(el.selector) && (seen.add(el.selector), true));
        if (added.length) this.picked = [...this.picked, ...added];
      }
    } catch {
      // The page navigated or closed while picking; nothing to attach.
    } finally {
      if (this.#pickTabId === tabId) {
        this.picking = false;
        this.#pickTabId = null;
      }
    }
  }

  async cancelPick() {
    const tabId = this.#pickTabId;
    if (tabId === null) return;
    this.#pickTabId = null;
    this.picking = false;
    await cancelPick(tabId);
  }

  /** Send now, or queue behind the run in progress. */
  send(text: string, attachments: Attachment[] = []) {
    const elements = this.picked.length ? this.picked : undefined;
    this.picked = [];
    void this.#captureTarget().then((target) => {
      if (this.#leader) this.#enqueueSend(text, elements, attachments, target);
      else void this.#rpc('send', [text, attachments, elements, target]);
    });
  }

  removeQueued(index: number) {
    if (!this.#leader) {
      void this.#rpc('removeQueued', [index]);
      return;
    }
    this.queue.splice(index, 1);
  }

  restoreQueued(index: number, message: QueuedMessage) {
    if (!this.#leader) {
      void this.#rpc('restoreQueued', [index, message]);
      return;
    }
    this.queue.splice(Math.min(Math.max(0, index), this.queue.length), 0, message);
  }

  async #captureTarget(): Promise<SendTarget> {
    const [active] = await queryBrowserTabs({ active: true });
    return {
      sharing: this.sharing,
      tab: active?.id === undefined
        ? null
        : { id: active.id, title: active.title ?? '', url: active.url ?? '', favIconUrl: active.favIconUrl, loading: active.status === 'loading' },
    };
  }

  #enqueueSend(text: string, elements: PickedElement[] | undefined, attachments: Attachment[], target: SendTarget) {
    if (this.#activeId) this.queue.push({ text, elements, attachments, target });
    else void this.#dispatch(text, elements, attachments, target);
  }

  /** Run the next queued message; failures leave the queue for the user to look at. */
  #sendNext() {
    const next = this.queue.shift();
    if (!next) return;
    if (next.target) void this.#dispatch(next.text, next.elements, next.attachments, next.target);
    else void this.#captureTarget().then((target) => this.#dispatch(next.text, next.elements, next.attachments, target));
  }

  /** Send the turn's prompt again as a new turn. */
  retry(user: UserItem) {
    const index = this.messages.indexOf(user);
    if (index < 0) return;
    void this.#captureTarget().then((target) => {
      if (this.#leader) void this.#retryAt(index, target);
      else void this.#rpc('retry', [index, target]);
    });
  }

  async #retryAt(index: number, target: SendTarget) {
    if (this.#activeId) return;
    const user = this.messages[index];
    if (user?.role !== 'user') return;
    if (!this.#activeId) void this.#dispatch(user.text, user.elements, user.attachments ?? [], target);
  }

  /** Edit an earlier prompt: fork the chat just before it and send the new text from there. */
  edit(user: UserItem, text: string) {
    const index = this.messages.indexOf(user);
    if (index < 0) return;
    void this.#captureTarget().then((target) => {
      if (this.#leader) void this.#editAt(index, text, target);
      else void this.#rpc('edit', [index, text, target]);
    });
  }

  async #editAt(index: number, text: string, target: SendTarget) {
    if (this.#activeId || this.loadingSession) return;
    const user = this.messages[index];
    if (user?.role !== 'user') return;
    if (!user.parentUuid || !this.#sessionId) {
      this.newChat(); // the first turn has nothing before it to keep
      void this.#dispatch(text, user.elements, user.attachments ?? [], target);
      return;
    }
    this.#pendingEdit = { text, elements: user.elements, attachments: user.attachments, index, parentUuid: user.parentUuid, target };
    this.#post({ type: 'fork_session', sessionId: this.#sessionId, upToMessageId: user.parentUuid, cwd: this.project ?? undefined } satisfies ClientMessage);
  }

  #applyFork(from: string, sessionId: string, error?: string) {
    const edit = this.#pendingEdit;
    this.#pendingEdit = null;
    if (!edit || from !== this.#sessionId) return;
    if (error) {
      this.error = t('Could not edit the message: {error}', { error });
      return;
    }
    const source = this.sessions.find((r) => r.id === from);
    this.messages = this.messages.slice(0, edit.index);
    this.#sessionId = sessionId;
    this.currentSessionId = sessionId;
    this.contextUsage = null;
    this.#lastUuid = edit.parentUuid;
    this.sessions.unshift({ id: sessionId, title: source?.title ?? titleFrom(edit.text), updatedAt: Date.now(), cwd: source?.cwd });
    void saveSessionRecords(this.sessions);
    void this.#dispatch(edit.text, edit.elements, edit.attachments ?? [], edit.target);
  }

  async #dispatch(text: string, elements: PickedElement[] | undefined, attachments: Attachment[], target: SendTarget) {
    if (this.status !== 'ready' || !this.#port || this.#activeId) return;
    const id = crypto.randomUUID();
    this.#cancelled = false;
    this.#activeId = id; // claim the slot before awaiting so a second send cannot interleave
    this.error = null;
    this.busy = true;
    if (!this.#sessionId) this.#firstPrompt = text;
    this.messages.push({ role: 'user', text, elements, attachments: attachments.length ? attachments : undefined, parentUuid: this.#lastUuid, startedAt: Date.now() });
    // Browser tools act on the tab that was active in the window that sent the request, if it was sharing.
    const active = target.sharing && target.tab ? await chrome.tabs.get(target.tab.id).catch(() => null) : null;
    // Keep working in the agent's own tab while the user stays on the same tab; switching tabs shares the new one.
    const kept = active && this.#workingTabId !== null && active.id === this.#lastActiveTabId ? await chrome.tabs.get(this.#workingTabId).catch(() => null) : null;
    const tab = kept && (await isAgentTab(kept)) ? kept : active;
    this.#lastActiveTabId = active?.id ?? null;
    this.#workingTabId = tab?.id ?? null;
    const user = this.messages.findLast((m) => m.role === 'user');
    const sharedTab = tab?.url && isReadableUrl(tab.url) ? { name: tab.title || tab.url, url: tab.url } : undefined;
    if (user && sharedTab) user.sharedTab = sharedTab;
    this.#rememberQuestion(tab?.url, text);
    if (this.#activeId !== id) return; // cancelled or disconnected while looking up the tab
    const sharedContext = sharedTab && !attachments.some((a) => a.kind === 'tab' && a.url === sharedTab.url) ? [sharedTabBlock(sharedTab)] : [];
    const msg: ClientMessage = {
      type: 'prompt',
      id,
      text,
      context: [...contextBlocks(attachments), ...sharedContext, ...(elements ? [describePicked(elements)] : [])],
      images: imageBlocks(attachments),
      files: largeFiles(attachments),
      sessionId: this.#sessionId,
      model: this.model ?? undefined,
      effort: this.effort ?? undefined,
      cwd: this.project ?? undefined,
    };
    if (!this.#post(msg)) {
      this.#finish('failed');
      this.error = t('Host disconnected');
    }
  }

  /** Model-written prompt ideas for a page. `avoid` (shown or dismissed ones) asks for fresh ideas and skips the cache. */
  async suggest(tab: PageTab, avoid: string[] = []): Promise<string[]> {
    if (!this.#leader) return this.#rpc('suggest', [tab, avoid]) as Promise<string[]>;
    if (this.status !== 'ready' || !this.#port) return [];
    const language = resolvedLanguage();
    const key = `${language}\n${tab.url}`;
    if (avoid.length) return this.#fetchSuggestions(tab, avoid, language, key);
    // Every chat window watches the same active tab, so several ask for one page at once: share the one request.
    const known = this.#suggestCache.get(key) ?? this.#suggestLoading.get(key);
    if (known) return known;
    const loading = this.#fetchSuggestions(tab, avoid, language, key).finally(() => this.#suggestLoading.delete(key));
    this.#suggestLoading.set(key, loading);
    return loading;
  }

  async #fetchSuggestions(tab: PageTab, avoid: string[], language: ReturnType<typeof resolvedLanguage>, key: string): Promise<string[]> {
    const site = siteOf(tab.url);
    const [text, history] = await Promise.all([readExcerpt(tab.id), site ? recallQuestions(site) : []]);
    if (this.status !== 'ready' || !this.#port) return [];
    const id = crypto.randomUUID();
    const items = await new Promise<string[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#suggestPending.delete(id);
        reject(new Error(t('The host did not respond.')));
      }, 45_000);
      this.#suggestPending.set(id, { resolve, reject, timer });
      const sent = this.#post({
        type: 'suggest',
        id,
        page: { title: tab.title, url: tab.url, text },
        avoid,
        history,
        language: language === 'zh' ? '简体中文' : 'English',
        model: this.model ?? undefined,
        cwd: this.project ?? undefined,
      } satisfies ClientMessage);
      if (!sent) {
        clearTimeout(timer);
        this.#suggestPending.delete(id);
        reject(new Error(t('The local host is not connected.')));
      }
    });
    if (items.length) {
      if (this.#suggestCache.size >= 50) this.#suggestCache.delete(this.#suggestCache.keys().next().value!);
      this.#suggestCache.set(key, items);
    }
    return items;
  }

  /** Keep the question per site, and drop that site's cached suggestions so the next ones reflect it. */
  #rememberQuestion(url: string | undefined, text: string) {
    const site = siteOf(url);
    if (!site) return;
    void rememberQuestion(site, text);
    for (const key of this.#suggestCache.keys()) if (siteOf(key.slice(key.indexOf('\n') + 1)) === site) this.#suggestCache.delete(key);
  }

  /** Ask the host for the Claude Code skill/MCP configuration. */
  readConfig(): Promise<ConfigSnapshot> {
    if (!this.#leader) return this.#rpc('readConfig', []) as Promise<ConfigSnapshot>;
    return this.#configRequest({ type: 'config_read' }).then((msg) => {
      if (!msg.snapshot) throw new Error(t('The host returned no configuration.'));
      return msg.snapshot;
    });
  }

  /** Connect to the configured MCP servers and report their state and tools; can take several seconds. */
  readMcpStatus(): Promise<McpStatus[]> {
    if (!this.#leader) return this.#rpc('readMcpStatus', []) as Promise<McpStatus[]>;
    return this.#configRequest({ type: 'config_status' }, 25_000).then((msg) => {
      if (!msg.status) throw new Error(t('The host returned no MCP status.'));
      return msg.status;
    });
  }

  /** Read an installed skill's SKILL.md and file list. */
  readSkill(name: string, scope: SkillScope): Promise<SkillDetail> {
    if (!this.#leader) return this.#rpc('readSkill', [name, scope]) as Promise<SkillDetail>;
    return this.#configRequest({ type: 'config_skill', name, scope }).then((msg) => {
      if (!msg.skill) throw new Error(t('The host returned no skill details.'));
      return msg.skill;
    });
  }

  /** Start an unsaved server and report whether it connects and which tools it offers. */
  testMcpServer(server: McpServerInput, original?: { name: string; scope: ConfigScope }): Promise<McpStatus> {
    if (!this.#leader) return this.#rpc('testMcpServer', [server, original]) as Promise<McpStatus>;
    return this.#configRequest({ type: 'config_test', server, original }, 25_000).then((msg) => {
      if (!msg.tested) throw new Error(t('The host returned no test result.'));
      return msg.tested;
    });
  }

  /** Ask for a diff preview; nothing is written until `applyConfig` is called with its token. */
  previewConfig(change: ConfigChange): Promise<ConfigPreview> {
    if (!this.#leader) return this.#rpc('previewConfig', [change]) as Promise<ConfigPreview>;
    return this.#configRequest({ type: 'config_write', change }).then((msg) => {
      if (!msg.preview) throw new Error(t('The host returned no preview.'));
      return msg.preview;
    });
  }

  /** Write a reviewed configuration change and return the refreshed snapshot. */
  applyConfig(change: ConfigChange, token: string): Promise<ConfigSnapshot> {
    if (!this.#leader) return this.#rpc('applyConfig', [change, token]) as Promise<ConfigSnapshot>;
    return this.#configRequest({ type: 'config_write', change, token }).then((msg) => {
      if (!msg.snapshot) throw new Error(t('The host did not return the updated configuration.'));
      return msg.snapshot;
    });
  }

  #configRequest(
    message: { type: 'config_read' } | { type: 'config_status' } | { type: 'config_skill'; name: string; scope: SkillScope }
      | { type: 'config_test'; server: McpServerInput; original?: { name: string; scope: ConfigScope } }
      | { type: 'config_write'; change: ConfigChange; token?: string },
    timeoutMs = 15_000,
  ): Promise<Extract<HostMessage, { type: 'config' }>> {
    if (this.status !== 'ready' || !this.#port) return Promise.reject(new Error(t('The local host is not connected.')));
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#configPending.delete(id);
        reject(new Error(t('The host did not respond.')));
      }, timeoutMs);
      this.#configPending.set(id, { resolve, reject, timer });
      if (!this.#post({ ...message, id, cwd: this.project ?? undefined } as ClientMessage)) {
        clearTimeout(timer);
        this.#configPending.delete(id);
        reject(new Error(t('The local host is not connected.')));
      }
    });
  }

  cancel() {
    if (!this.#leader) {
      void this.#rpc('cancel', []);
      return;
    }
    const id = this.#activeId;
    if (id) this.#cancelled = true;
    if (id) this.#post({ type: 'cancel', id } satisfies ClientMessage);
  }

  setModel(value: string | null) {
    if (!this.#leader) {
      void this.#rpc('setModel', [value]);
      return;
    }
    if (this.model !== value) this.contextUsage = null;
    this.model = value;
    // Effort levels differ per model; drop a level the new model does not offer.
    const efforts = this.models.find((m) => m.value === value)?.efforts ?? [];
    if (this.effort && !efforts.includes(this.effort)) this.effort = null;
    void this.#savePreference();
  }

  setEffort(value: Effort | null) {
    if (!this.#leader) {
      void this.#rpc('setEffort', [value]);
      return;
    }
    this.effort = value;
    void this.#savePreference();
  }

  setPermissionMode(mode: PermissionMode) {
    if (!this.#leader) {
      void this.#rpc('setPermissionMode', [mode]);
      return;
    }
    if (this.status !== 'ready') return;
    if (!this.#post({ type: 'set_permission_mode', mode, cwd: this.project ?? undefined } satisfies ClientMessage)) {
      this.error = t('Host disconnected');
    }
  }

  async #loadPreference() {
    const saved = (await chrome.storage.local.get(PREFERENCE_KEY))[PREFERENCE_KEY] as { model?: string | null; effort?: Effort | null } | undefined;
    this.model = saved?.model ?? null;
    this.effort = saved?.effort ?? null;
  }

  async #savePreference() {
    await chrome.storage.local.set({ [PREFERENCE_KEY]: { model: this.model, effort: this.effort } });
  }

  async #loadProject() {
    const saved = (await chrome.storage.local.get(PROJECT_KEY))[PROJECT_KEY] as { current?: string | null; recent?: string[] } | undefined;
    this.project = saved?.current ?? null;
    this.recentProjects = saved?.recent ?? [];
  }

  /** Switch the working folder without touching the chat (used when a saved chat is opened). */
  #useProject(cwd: string | null) {
    if (cwd === this.project) return;
    this.project = cwd;
    if (cwd) this.recentProjects = [cwd, ...this.recentProjects.filter((p) => p !== cwd)].slice(0, MAX_RECENT_PROJECTS);
    void chrome.storage.local.set({ [PROJECT_KEY]: { current: this.project, recent: $state.snapshot(this.recentProjects) } });
    this.#post({ type: 'list_models', cwd: cwd ?? undefined } satisfies ClientMessage); // slash commands include the folder's skills
  }

  /** Work in another folder: a chat belongs to one folder, so this starts a new chat there. */
  chooseProject(cwd: string | null) {
    if (!this.#leader) {
      void this.#rpc('chooseProject', [cwd]);
      return;
    }
    if (cwd === this.project && !this.currentSessionId && this.messages.length === 0) return;
    this.newChat();
    this.#useProject(cwd);
  }

  /** Open the system folder dialog on this computer. Resolves to `null` when it is closed without a choice. */
  pickFolder(): Promise<string | null> {
    if (!this.#leader) return this.#rpc('pickFolder', []) as Promise<string | null>;
    if (this.status !== 'ready' || !this.#port) return Promise.reject(new Error(t('The local host is not connected.')));
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      this.#folderPending.set(id, { resolve, reject });
      if (!this.#post({ type: 'pick_folder', id } satisfies ClientMessage)) {
        this.#folderPending.delete(id);
        reject(new Error(t('The local host is not connected.')));
      }
    });
  }

  /** Start a fresh conversation: stop any run, drop its late events, forget the Claude session. */
  newChat() {
    if (!this.#leader) {
      void this.#rpc('newChat', []);
      return;
    }
    this.queue = [];
    this.#pendingEdit = null;
    this.#lastUuid = undefined;
    this.cancel();
    this.#finish(); // clearing the active id makes the stopped run's remaining events obsolete
    this.#sessionId = undefined;
    this.currentSessionId = null;
    this.contextUsage = null;
    this.loadingSession = false;
    this.#allowedTools.clear();
    this.messages = [];
    this.error = null;
  }

  answerPermission(allow: boolean, forChat = false) {
    if (!this.#leader) {
      void this.#rpc('answerPermission', [allow, forChat]);
      return;
    }
    const prompt = this.permission;
    if (!prompt) return;
    this.permission = null;
    this.messages.push({ role: 'decision', tool: prompt.tool, allow, forChat });
    if (allow && forChat && prompt.tool !== ALWAYS_ASK && !prompt.askRule) this.#allowedTools.add(prompt.tool);
    this.#post({ type: 'permission_reply', requestId: prompt.requestId, allow } satisfies ClientMessage);
  }

  /** `answers` maps each question's text to the chosen labels (comma-joined) or the typed text; `null` dismisses the form. */
  answerQuestion(answers: Record<string, string> | null) {
    if (!this.#leader) {
      void this.#rpc('answerQuestion', [answers]);
      return;
    }
    const prompt = this.question;
    if (!prompt) return;
    this.question = null;
    this.#post({ type: 'question_reply', requestId: prompt.requestId, ...(answers ? { answers } : {}) } satisfies ClientMessage);
  }

  async #askPermission(requestId: string, tool: string, input: Record<string, unknown>, askRule = false) {
    if (!askRule && this.#allowedTools.has(tool) && tool !== ALWAYS_ASK) {
      this.#post({ type: 'permission_reply', requestId, allow: true } satisfies ClientMessage);
      return;
    }
    let target: PermissionPrompt['target'];
    const selector = input.selector;
    if (/^mcp__browser__(click|type|select)$/.test(tool) && typeof selector === 'string') {
      target = await describeTarget(this.#workingTabId, selector).catch(() => null);
    } else if (tool === 'mcp__browser__close_tab' && typeof input.tabId === 'number') {
      target = await describeTab(input.tabId);
    } else if (tool === 'mcp__browser__manage_bookmarks' && input.action === 'remove' && typeof input.id === 'string') {
      target = await describeBookmark(input.id);
    }
    if (this.status !== 'ready') return;
    this.permission = { requestId, tool, input, target, ...(askRule ? { askRule: true } : {}) };
  }

  async #runTool(runId: string, callId: string, name: ToolName, args?: ToolArgs) {
    this.messages.push({ role: 'tool', name, status: 'running', args });
    const entry = this.messages.at(-1)!;
    let reply: ClientMessage;
    try {
      const content = await runBrowserTool(name, this.#workingTabId, args, (tabId) => (this.#workingTabId = tabId));
      if (entry.role === 'tool') {
        entry.status = 'done';
        entry.detail = content.map((c) => (c.type === 'text' ? c.text : '[image]')).join('\n');
        const images = content.flatMap((c) => (c.type === 'image' ? [`data:${c.mimeType};base64,${c.data}`] : []));
        if (images.length) entry.images = images;
      }
      reply = { type: 'tool_result', callId, ok: true, content };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      if (entry.role === 'tool') {
        entry.status = 'error';
        entry.detail = error;
      }
      reply = { type: 'tool_result', callId, ok: false, error };
    }
    if (this.#activeId === runId) this.#post(reply); // the run may have ended meanwhile
  }

  /** Record a chat the first time the host reports it, and bump it on later runs. */
  #remember(sessionId: string) {
    const existing = this.sessions.find((r) => r.id === sessionId);
    if (existing) existing.updatedAt = Date.now();
    else this.sessions.unshift({ id: sessionId, title: titleFrom(this.#firstPrompt), updatedAt: Date.now(), cwd: this.project ?? undefined });
    this.sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    void saveSessionRecords(this.sessions);
  }

  /** On first connect, pick up where the last chat left off. */
  async #restoreLatest() {
    this.sessions = await loadSessionRecords();
    this.sessionsLoaded = true;
    if (this.status !== 'ready') return;
    if (this.sessions.length) {
      this.#post({
        type: 'sync_session_titles',
        sessions: this.sessions.map((record) => ({ sessionId: record.id, cwd: record.cwd })),
      } satisfies ClientMessage);
    }
    const latest = this.sessions[0];
    if (latest && this.messages.length === 0 && !this.#sessionId) this.openSession(latest.id);
  }

  openSession(sessionId: string) {
    if (!this.#leader) {
      void this.#rpc('openSession', [sessionId]);
      return;
    }
    if (sessionId === this.#sessionId && !this.loadingSession) return;
    this.newChat(); // stops any run and drops its late events
    this.#sessionId = sessionId;
    this.currentSessionId = sessionId;
    this.loadingSession = true;
    const cwd = this.sessions.find((r) => r.id === sessionId)?.cwd;
    this.#useProject(cwd ?? null); // the chat runs where it started, so the page and commands follow it
    this.#post({ type: 'load_session', sessionId, cwd } satisfies ClientMessage);
  }

  #applyHistory(sessionId: string, items: HistoryItem[], lastUuid: string | undefined, error?: string) {
    if (sessionId !== this.#sessionId || !this.loadingSession) return; // switched away meanwhile
    this.loadingSession = false;
    this.#lastUuid = lastUuid;
    void chrome.storage.local.get(USAGE_KEY).then((r) => {
      const saved = r[USAGE_KEY] as { sessionId: string; usage: ContextUsage } | undefined;
      if (saved?.sessionId === sessionId && sessionId === this.#sessionId && !this.contextUsage) this.contextUsage = saved.usage;
    });
    if (error) {
      this.error = t('Could not load the chat: {error}', { error });
      return;
    }
    this.messages = items.map((item): ChatMessage =>
      item.role === 'user'
        ? { role: 'user', text: item.text, parentUuid: item.parentUuid, extras: item.extras, outcome: 'done' }
        : item.role === 'thinking'
          ? { role: 'thinking', text: item.text, startedAt: 0, endedAt: 0 }
          : item,
    );
  }

  /** Plain text for a bug report: versions and states only, no paths, account identity or chat content. */
  diagnostics(): string {
    const i = this.info;
    return [
      `Extension: ${chrome.runtime.getManifest().version}`,
      `Host: ${this.status}${this.hostVersion ? ` (v${this.hostVersion})` : ''}`,
      `Claude Code: ${i?.claudeCodeVersion ?? 'unknown'}${i?.claudeCodeSource ? ` ${i.claudeCodeSource}` : ''} (Agent SDK ${i?.sdkVersion ?? 'unknown'})`,
      `Sign-in: ${i?.account ? (i.account.signedIn ? `signed in (${i.account.provider ?? 'unknown'}${i.account.plan ? `, ${i.account.plan}` : ''})` : 'not signed in') : 'unknown'}`,
      `Node: ${i?.node ?? 'unknown'}`,
      `Platform: ${i?.platform ?? 'unknown'}`,
      `Models: ${this.modelsError ? `failed to load (${this.modelsError})` : `${this.models.length} available`}`,
      `Chats: ${this.sessions.length}`,
      this.error ? `Last error: ${this.error}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n')
      .replace(/[A-Za-z]:\\Users\\[^\\\s]+|\/Users\/[^/\s]+/gi, '<user-dir>'); // the user name can appear in error text (Windows, macOS)
  }

  renameSession(sessionId: string, title: string) {
    if (!this.#leader) {
      void this.#rpc('renameSession', [sessionId, title]);
      return;
    }
    const record = this.sessions.find((r) => r.id === sessionId);
    if (!record || !title.trim()) return;
    record.title = title.trim();
    record.renamed = true;
    // Keep Claude Code's own session list in step, so the chat has one name everywhere.
    this.#post({ type: 'rename_session', sessionId, title: record.title, cwd: record.cwd } satisfies ClientMessage);
    void saveSessionRecords(this.sessions);
  }

  #applySessionTitles(titles: { sessionId: string; title: string }[]) {
    let changed = false;
    for (const item of titles) {
      const record = this.sessions.find((r) => r.id === item.sessionId);
      const title = cleanTitle(item.title);
      if (!record || record.renamed || !title || record.title === title) continue;
      record.title = title;
      changed = true;
    }
    if (changed) void saveSessionRecords(this.sessions);
  }

  /** Removes only the extension's record; Claude's own session file stays. */
  deleteSession(sessionId: string) {
    if (!this.#leader) {
      void this.#rpc('deleteSession', [sessionId]);
      return;
    }
    this.sessions = this.sessions.filter((r) => r.id !== sessionId);
    void saveSessionRecords(this.sessions);
    if (sessionId === this.currentSessionId) this.newChat();
  }

  #endThinking() {
    const last = this.messages.at(-1);
    if (last?.role === 'thinking' && last.endedAt === undefined) last.endedAt = Date.now();
  }

  #finish(outcome: TurnOutcome = 'done') {
    this.#endThinking();
    const turn = this.messages.findLast((m) => m.role === 'user');
    if (this.#activeId && turn?.role === 'user' && turn.endedAt === undefined) {
      turn.endedAt = Date.now();
      turn.outcome = outcome;
    }
    this.#activeId = null;
    this.busy = false;
    this.permission = null;
    this.question = null;
  }
}
