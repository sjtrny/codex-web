# Codex Web

Use Codex from a terminal, this web UI, or both. Clients connected to the same
app-server share conversations.

![Codex CLI and Codex Web share an app-server and workspace through a Unix socket.](docs/architecture.png)

![Codex Web in a browser window receives the same conversation updates as Codex CLI in a terminal window.](docs/sync-demo.gif)

## Chat tables

Tables use extra space on wide screens and scroll horizontally when needed.
The scroll hint and edge shadows show when more columns are available. Select
**Expand** to read a table in a larger view with a fixed header. **Close** or
Escape returns to the same place in the chat. Keyboard users can focus a
scrolling table and use the arrow keys. New response text keeps the table's
horizontal position and also updates an open expanded view.

## Setup

### 1. App server

Run the app-server where Codex should access files and tools: the host OS, a VS 
Codedevelopment container, or another container. That environment is where Codex
does the work.

Install and sign in to [Codex CLI](https://developers.openai.com/codex/cli) in
the work environment. App-server is included with the CLI.

```bash
mkdir -p /absolute/shared/path
chmod 700 /absolute/shared/path
rm -f /absolute/shared/path/app.sock
codex app-server --listen unix:///absolute/shared/path/app.sock
```

Keep it running with a service manager. The socket directory must be visible to
each client. [`codex app-server` is experimental and unsupported for production
workloads.](https://developers.openai.com/codex/app-server)

### 2. Terminal (optional)

Connect from any shell:

```bash
codex --remote unix:///absolute/shared/path/app.sock
```

So that codex CLI connects to the socket, add this to `~/.bashrc`:

```bash
export CODEX_APP_SERVER_SOCKET=/absolute/shared/path/app.sock
source /absolute/path/to/codex-web/codex-remote.bash
```

`codex`, `resume`, `fork`, `archive`, `delete`, and `unarchive` use app-server.
Other subcommands and `codex-local` use the local executable.

### 3. Web (optional)

A minimal `compose.yaml` using the published image is:

```yaml
services:
  codex-web:
    image: ghcr.io/sjtrny/codex-web:latest
    user: "${CODEX_WEB_UID:-1000}:${CODEX_WEB_GID:-1000}"
    environment:
      CODEX_DEFAULT_CWD: /absolute/path/to/projects
      CODEX_WORKSPACE_ROOT: /absolute/path/to/projects
      CODEX_UPLOAD_HOST_DIR: /absolute/path/to/codex-web/uploads
    ports:
      - "8765:8000"
    volumes:
      - /absolute/shared/path:/run/codex:ro
      - /absolute/path/to/projects:/absolute/path/to/projects:ro
      - ./uploads:/uploads
```

Start it with the host user's UID and GID so the container can access the
app-server socket and upload directory:

```bash
CODEX_WEB_UID="$(id -u)" CODEX_WEB_GID="$(id -g)" docker compose up -d
```

See the provided [`compose.yaml`](compose.yaml) for all configuration options;
[`.env.example`](.env.example) lists the corresponding environment values.

Open `http://HOST_IP:8765`.

### Shared model limits (optional)

For a shared instance, the [native model policy](patches/model-policy/README.md)
can restrict models, reasoning levels and service tiers across the web UI,
attached terminals and subagents. It uses a custom patch to Codex 0.159.1 and
keeps ChatGPT sign-in. Administrators choose the allowed settings through
environment variables on the backend process. The source patch, build
instructions and configuration reference are included. These limits require
the patched backend; frontend defaults alone do not enforce them.

### Backend response size

`CODEX_BACKEND_MAX_MESSAGE_BYTES` sets the maximum size of a single WebSocket
message received from Codex app-server. It applies to Unix sockets and remote
WebSocket connections, including history reads, searches, and streamed events.
The default is `16777216` bytes (16 MiB). For larger conversation histories,
set it to `67108864` (64 MiB) in `.env` for Docker Compose or export it for a
direct run, then restart the web service.

Values must be positive integers in bytes. Empty values use the default;
invalid values prevent the web service from starting. This setting does not
change the browser-input or attachment-upload limits.

### Account sign-in and recovery

Open **Settings → OpenAI account** to sign in with ChatGPT or switch accounts.
Select **Sign in with ChatGPT** or **Switch account**, open the sign-in page,
and enter the displayed code. Keep Codex Web open while you authorize the account.
The page checks the connected account after sign-in completes. Device-code login
must be enabled in the account's security settings or workspace permissions.

An authentication error also shows a **Sign in** button above the conversation.
These controls call the app-server directly, so they work when authentication
prevents the chat agent from responding. The app-server saves and loads the new
credentials; no terminal command or server restart is needed. This requires a
Codex version that supports `account/login/start` with `chatgptDeviceCode`.

The account applies to every user connected to the same app-server. Sign-in does
not change the website's own access controls or create separate user accounts.
Closing Settings leaves a pending login active. Use **Cancel sign-in** to stop
it. The temporary code is kept in this tab's session storage until completion,
cancellation or expiry; access and refresh tokens never enter the web UI.

Run `npm run test:account` and `npm run test:browser:account` to check the login
flow with simulated accounts and no real authentication changes.

### Agent instructions

Codex Web bundles [`codex-web-instructions.md`](codex-web-instructions.md) in
the application image and adds it to `thread/start`, `thread/resume`, and
`thread/fork` requests as app-server developer instructions. These instructions
teach Codex how to retrieve a referenced previous conversation without
resuming it and how this UI renders links to local files and inline local
images.

The bundled file is stored under `/app` in the image. The normal workspace bind
mount targets `/workspaces`, so mounting a user's projects does not replace the
instructions. Project-level `AGENTS.md` files remain separate and are still
discovered by the app-server from each thread's working directory.

Without Docker:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
mkdir -p uploads && chmod 700 uploads
ROOT=/absolute/path/to/projects
CODEX_APP_SERVER_SOCKET=/absolute/shared/path/app.sock \
CODEX_DEFAULT_CWD="$ROOT" CODEX_WORKSPACE_ROOT="$ROOT" \
CODEX_UPLOAD_DIR="$PWD/uploads" CODEX_UPLOAD_HOST_DIR="$PWD/uploads" \
HOST=0.0.0.0 PORT=8765 .venv/bin/python app.py
```

### Reply while Codex works

Messages and activity entries show a date and time in your browser's local time
zone only when an exact per-message timestamp can be recovered. Hover over it
for the full date and time zone. This browser keeps up to 2,000 recovered message
timestamps across reloads. Messages without an exact timestamp show no time
information; task times, conversation times, and browser receipt times are omitted.

Codex response headers also show the model used for their turn beside the time.
The browser remembers up to 2,000 server-confirmed turn models across reloads.
Changing the selected model does not relabel previous responses. When an older
turn has no recorded model, its header shows **Model unavailable**; the current
conversation model and next-turn preference are never used as a substitute.

During an active task, the composer button shows **Stop** when the text box is
empty. Type a message or attach a file to switch it to **Reply**. Send an answer,
correction, or additional instruction without stopping the task. Pressing Enter
in an empty text box does not stop the task.

Open **Model and chat settings** beside the paperclip (**Attach**) to change the model,
reasoning, and other chat options in a modal. Existing chats use **Chat model**:
the most recently used model saved by the server, shared across devices. Old
browser choices and instance defaults do not override it. Select another model
to change the next new turn; once the server accepts that turn, it remembers the
choice for subsequent turns. An unsent model choice lasts only in the current
tab. New chats still use the instance default or your explicit selection.
Other settings are saved in the browser. Replies use the current task's settings.

The thinking indicator shows **Thinking. model reasoning …** on one line,
using values reported by the server, with animated dots at the end. Above the message box, a single
line shows the model and reasoning for your next new turn. The
settings dialog also shows the active model and reasoning. Changing the selection
does not change a running turn. When idle, the thinking line is hidden and settings
shows **No active turn**. Missing model information shows **Unavailable**, and
missing active reasoning shows **unknown**. Open settings to retry the read.

**Working folder** is the folder on the Codex server where commands start and
project files are found. It replaces the old `cwd` header input. The field shows
the current path, uses the chat's folder by default, and keeps your changes with
that chat. Clear it to return to the chat's default folder. Changing it does not
move files or affect a task already running.

Settings, Attach, and Send/Reply/Stop are stacked vertically to the right of the text box.

Unanswered questions are grouped in a persistent area just above the message
box, so they stay visible while Codex continues working or you scroll through
the conversation. Collapse the area to its question count when you need more
space; new questions expand it again. Long question lists scroll separately.
The original messages stay in chronological order in the conversation.

Chats with unanswered questions show an amber **?** beside their title in the
chat list and move above all other chats, including pinned chats. Within each
group, pinned chats come first, followed by recent activity order. The indicator
clears when you answer or the task ends. Active chats are checked on reload,
including chats you have not opened. The browser downloads only a compact
question status for these checks. The proxy uses read-only pagination of the
latest turn; it does not send background conversation history to the browser.

Answer using the same text box and **Reply** button; there are no separate
answer controls. Accepted replies clear the pending questions. Failed replies
keep both the questions and your draft. Questions are scoped to the current
chat, restored when reconnecting, and cleared when the task ends.
The status distinguishes **Waiting for your answer** from **Working — question
pending**. For a native structured request with several questions, the area
shows all remaining questions; answer question 1 in the text box, then continue
with the next question. Chat drafts survive chat switching and temporary
disconnections.

If a task ends before a reply is accepted, the reply remains a draft for you to
send again. Codex Web does not automatically start a new task. Mid-task replies
require an app-server that supports `turn/steer`.

### Interruption audit log

When the composer **Stop** button sends `turn/interrupt`, the proxy writes two
structured `audit_event` records to the normal application log. The first has
an outcome of `received`; the second records `succeeded`, `backend_error`, or
`connection_closed` (or `invalid_request_id`/`request_id_reused` for malformed
clients). Each record includes an ISO 8601 UTC timestamp, thread ID,
turn ID, JSON-RPC request ID, an opaque ID for the browser WebSocket connection,
and the source `composer_stop_button`. The pair also shares a unique audit ID,
and the terminal record includes elapsed milliseconds.

The proxy removes its private audit metadata before it forwards the request to
app-server. Audit events do not include prompt text, response bodies, or backend
error messages. Interrupt requests made without recognized source metadata are
recorded as `unattributed_client`.

These events use the configured process log destination; Codex Web does not
write them to an application database. With Docker Compose, inspect them with:

```bash
docker compose logs codex-web | grep 'audit_event='
```

For an isolated desktop/mobile browser check, install the demo's Playwright
dependencies and Chromium with `demo/setup.sh`, then run
`npm run test:browser:questions`. This check uses simulated app-server events
and does not start Codex tasks or change the running service.

Run `npm run test:browser:sidebar` with the same browser dependencies to check
sidebar activity with delayed history responses, background tasks, and reconnects.

### Fork a chat

Each saved final **Codex** response has a compact action toolbar below it. Select
**Fork** to open a separate chat that includes the response's completed turn and
omits later turns. A branch icon marks forked chats in the sidebar. Opening a
fork shows the same icon and a **Forked** badge beside its title. There is
no fork action on user messages or Codex commentary and progress messages.

App-server stores fork boundaries by turn, not by individual response item. The
fork button on a final response remains visible but disabled until that turn
finishes. The original conversation, unsent draft, and attachments stay on the
original chat. Chat settings are copied and can then be changed separately.

A fork does not send a message, start a task, or stop work in the original chat.
Any copied goal waits for your next message. Both chats use the same working
folder and files; this does not create a Git branch or copy the workspace. This
requires an app-server that supports `thread/fork`, `lastTurnId`, and
`deferGoalContinuation`.

Run `npm run test:browser:fork` with the demo's Playwright dependencies for an
isolated desktop/mobile check.

### Embedded images

Select a workspace or host image embedded in a Codex message to open the
rendered image in a new browser tab or window. An image with an explicit
Markdown link keeps that link.
Run `npm run test:browser:images` for an isolated Chromium check of this behavior.

### Search chat history

Open **Search chats** to find matching messages. Conversations appear as the
search checks your history, with a running count. You can open a result before
the search finishes. Date filters and oldest/newest sorting still apply.

Submit another query, change a filter, or select **Clear** to cancel the previous
search. Opening a conversation also stops the remaining scan. If the search is
interrupted, results already found stay visible.

The browser requests newline-delimited JSON from `POST /api/search` using
`Accept: application/x-ndjson`. Each record contains a bounded, sorted result
snapshot and progress; the final record has `done: true`. Clients that request
ordinary JSON still receive one complete response.

Run `npm run test:browser:search` with the demo's Playwright dependencies for an
isolated desktop/mobile streaming check.

### Pin conversations

Hover over a conversation in the sidebar to reveal its grey pin, then select
the pin to keep it above recent chats. Pinned conversations keep a visible blue
pin; select it again to unpin. Keyboard focus also reveals the control, and pins
remain visible on touch devices. Both groups follow recent activity order, and
pinned conversations remain available even outside the 50 most recent chats.
Chats with pending questions take priority over pins.

Pins are saved on the server and shared across browsers and devices that use
this Codex Web instance. Connected browsers receive changes immediately; opening,
reconnecting or returning to a tab also refreshes pins. Visible tabs check every
30 seconds as a fallback. Confirmed archive and delete events remove the pin.
The pin controls support keyboard access and mobile touch input.

Existing browser pins are imported automatically when that browser next opens
the updated site. Imports add pins without replacing existing server choices.
An explicit unpin is remembered so a stale browser cannot restore it. Clearing
browser storage after migration does not remove server pins. Failed saves show
an error and restore the last confirmed state.

The database is `pins.sqlite3` in `CODEX_WEB_STATE_DIR`. By default this is
`.codex-web` inside `CODEX_UPLOAD_DIR` (`/uploads/.codex-web` in Docker), so the
existing persistent uploads mount also preserves pins across container
recreation. A custom state directory must be absolute, writable by the service,
and mounted on persistent storage. Back up this directory with the instance.
All clients of one instance share the same pins, just as they share conversations;
independent instances must use separate state directories.

The recent conversation list loads through a separate, compressed HTTP request.
It can appear while the live connection is still initializing. Responses contain
only sidebar metadata and use `no-store`. Opening a chat reuses the displayed
list; chat changes and live notifications still refresh it. Older pinned chats
retain the same pagination and ordering.

Run `npm run test:browser:pins` with the demo's Playwright dependencies for an
isolated desktop/mobile check.
Run `npm run test:browser:sidebar-questions` to check question indicators,
priority ordering, replies, reloads, and mobile layouts.
Run `PERF_CHECK_BUDGET=1 npm run test:browser:list-loading` for a 50-chat sidebar
and large-history mobile scenario. It counts HTTP and WebSocket bytes, checks
that startup requests the list once, and holds the live connection to verify
that the sidebar loads independently. Chromium throttles both HTTP and WebSocket
traffic. The synthetic backend adds a fixed processing delay; the measurements
do not represent real backend load or a physical mobile device.

### Conversation history downloads

While Codex summarizes earlier messages, the chat status reads **Compacting
context…**. When it finishes, a **Context compacted** entry appears in the
transcript. You can also see these entries when you reopen a chat, including
when tool activity is hidden.

Set `CODEX_WEB_HISTORY_CHUNK_BYTES` to the maximum history data size per download:

```dotenv
CODEX_WEB_HISTORY_CHUNK_BYTES=1000000
```

The default is **1 MB** (1,000,000 bytes, or 8,000,000 bits). Use a positive integer byte count;
an unset or empty value uses the default. Invalid values stop startup.
Set it in `.env` for Docker Compose, or export it when running directly.
Recreate the web service after a Compose change, then reload open browser tabs.

Selecting or switching to a conversation downloads its newest history chunk.
Scroll upwards near the start of the loaded messages to download another older
chunk with the same limit. **Load older messages** also works with a keyboard
or when the loaded content is shorter than the screen. Older messages are
inserted in order, keeping your reading position. Previously loaded messages
stay cached while switching chats; reconnecting starts a fresh recent window.

The limit counts the serialized, uncompressed history response body, including
JSON escaping. It is enforced by the server before transfer to the browser.
A single message larger than the limit is assembled across chunks and shown
once complete; its content is not truncated. HTTP headers, thread metadata,
live updates, and separately loaded images/files are outside this history budget.
Opening a search result can load several bounded chunks to reach its message.

This requires an app-server with `thread/resume`'s `excludeTurns` option and
`thread/turns/list` and `thread/items/list` pagination. History failures offer
a retry. There is no full-history fallback for an unsupported backend.
`CODEX_BACKEND_MAX_MESSAGE_BYTES` remains the separate app-server transport
limit; it must still accommodate an individual backend item response.

Run `npm run test:history` and `npm run test:browser:history` for the history
checks. The browser check uses a temporary local Python server and synthetic
history; set `PYTHON` and `PLAYWRIGHT_MODULE` for existing installations.

### Chat settings defaults

When the account reaches a usage limit, a warning stays below the chat title
in every conversation, including new chats. It remains visible while scrolling,
switching chats, reconnecting and reloading, and synchronizes between browser tabs.
The warning shows an expected reset time when the backend supplies one. Usage is
checked on connection, while the page is visible, and when the page regains focus.
Only confirmed backend availability clears the warning; a failed check or an
elapsed reset time does not dismiss it. Temporary request throttling and chat
context or session-budget limits do not trigger the account warning.

Unset chat settings use these instance defaults. Set them in `.env` for Docker
Compose, or export them when running directly.

| Environment variable | Built-in default |
| --- | --- |
| `CODEX_DEFAULT_MODEL` | `gpt-6-astra` |
| `CODEX_DEFAULT_REASONING_EFFORT` | `medium` |
| `CODEX_DEFAULT_SERVICE_TIER` | empty (standard service) |
| `CODEX_DEFAULT_PERSONALITY` | `none` |
| `CODEX_DEFAULT_REASONING_SUMMARY` | `auto` |
| `CODEX_DEFAULT_APPROVAL_POLICY` | `on-request` |
| `CODEX_DEFAULT_PERMISSION_PROFILE` | `:workspace` |

Example: Sol, max reasoning, Fast, never ask, and full access:

```dotenv
CODEX_DEFAULT_MODEL=gpt-5.6-sol
CODEX_DEFAULT_REASONING_EFFORT=max
CODEX_DEFAULT_SERVICE_TIER=priority
CODEX_DEFAULT_APPROVAL_POLICY=never
CODEX_DEFAULT_PERMISSION_PROFILE=:danger-full-access
```

Values are app-server protocol IDs. Restart the web service after changing them.
The model picker is populated by the app-server's `model/list` response, so keep
Codex CLI current to make newly available models selectable.

Open **Model and chat settings** and use **Refresh models** to reload all pages
of the available catalog. Model descriptions and reasoning/speed descriptions
come from that catalog. A failed refresh keeps the previous choices and saved
settings. A saved model that is no longer available remains visible; select an
available model before sending another task.

**Speed** offers **Instance default**, **Standard**, and the selected model's
advertised tiers, such as **Fast** or **Ultrafast**. Standard explicitly turns
off an inherited Fast setting for this chat. Extra tiers are not offered when
the backend does not advertise them for the selected model and account. Ultra
reasoning is separate from Ultrafast speed; its catalog description explains
the behavior. Model changes do not change the instance defaults.

If the selected model cannot use the instance's reasoning effort or speed,
the picker shows the effective model fallback: the catalog's default reasoning
effort or Standard speed. The same values are used on the next new turn. Active
turn replies keep their current model/settings.

### Tool activity visibility

Set `CODEX_WEB_SHOW_TOOL_ACTIVITY=false` in `.env` for Docker Compose, or export
it when running directly, to hide the grey tool-activity boxes:

```dotenv
CODEX_WEB_SHOW_TOOL_ACTIVITY=false
```

The default is `true` (visible). Boolean values are case-insensitive: `true`,
`1`, `yes`, and `on` show activity; `false`, `0`, `no`, and `off` hide it.
An unset or empty value uses the default. Other values are rejected.

This instance-wide display default applies to live updates and loaded history.
It hides commands and their output, file changes, tool calls, searches, and
other execution details. It does not stop tool use or remove saved history.
Chat messages (including progress updates), plans, reasoning summaries,
questions, approvals, and the thinking indicator are unaffected. Reasoning
summaries have their own `CODEX_DEFAULT_REASONING_SUMMARY` setting.

In each conversation's **Model and chat settings** modal, **Tool activity** offers
**Instance default**, **Show**, and **Hide**. The default option shows the
effective instance value and follows `CODEX_WEB_SHOW_TOOL_ACTIVITY`; an explicit
choice overrides it for that conversation. The choice is saved in this browser,
like the other per-chat settings, and survives reloads and conversation switches.
Existing conversations without an override use the instance default. You can
also set the choice on **New thread** before sending its first message; that
new-thread preference is retained, like the other new-thread settings.

Visibility changes immediately, including during an active turn. Showing tools
again restores existing tool details; it does not rerun them or send a model
setting to the app-server. Other conversations' choices remain unchanged.

Recreate the web service after changing its Compose environment, then reload
open browser tabs to fetch the new default. Explicit per-chat choices remain.

Run `npm run test:browser:tools` with the demo's Playwright installation and a
Python environment containing `requirements.txt`. Set `PLAYWRIGHT_MODULE` or
`PYTHON` to use installations outside this checkout. The check starts temporary
loopback web servers and uses simulated app-server traffic; it changes no saved
conversation or running service.

## Attachment retention

Uploaded files remain in `CODEX_UPLOAD_STORAGE_DIR` (Docker Compose) or
`CODEX_UPLOAD_DIR` (direct runs), and each attachment in chat history links back
to that retained copy. Retained images also render as inline previews that link
to the original download. Keep this directory when upgrading or recreating the
web service if historical downloads and previews should remain available.

## Security

The UI is unauthenticated by default and listens on all interfaces. Keep it
behind a VPN, firewall, or authenticated reverse proxy.

The optional [website session login](docs/session-login.md) adds a normal sign-in
form and persistent browser cookies in front of an existing Basic Auth gateway.
It covers HTTP and WebSocket requests without repeated browser password prompts.
It protects access to a shared workspace; it does not create separate Codex
accounts or change the OpenAI account used by the app-server.

## Development

Use Python 3.12 and Node 22 (22.13 or later). CI uses these release lines.
Other supported Node versions are listed in `package.json`.

```bash
npm ci
npm test
npm run build
.venv/bin/python -m unittest discover --start-directory tests --pattern "test_*.py"
```

Install Python dependencies in a virtual environment as shown above. The DOM
tests use jsdom and the real page markup; the browser checks described above cover
layout, focus, and interaction in Chromium.

### Mobile loading and asset builds

`npm run build` produces the production page and minified assets in
`static/vendor/`. Run it after changing the frontend, page or styles. The server
uses the generated page when available and falls back to the source page before
the first build. Docker performs this build automatically.

The production page references content-fingerprinted assets with a one-year
immutable cache lifetime. Each JavaScript/CSS asset and the page have prebuilt
Brotli and gzip representations; the server negotiates the supported encoding.
Unversioned UI files require revalidation. The page, configuration, conversations,
uploads and workspace files retain `no-store`; the service worker does not cache
private data. The maths renderer and its styles/fonts load only when a message
can contain maths. Failed maths downloads leave readable source and can retry on
a later render. Message images use browser lazy loading.

The selected conversation loads alongside settings and the sidebar. History
downloads use negotiated compression while preserving the configured limit on
decoded bytes, pagination cursors and `no-store` policy.

With the demo's Playwright dependencies installed, run `npm run
test:browser:loading` for slow settings, delayed/failed maths, sanitization and
retry checks. `npm run test:browser:performance` measures three cold and warm
mobile navigations at 500 kbit/s download, 128 kbit/s upload, 150 ms latency and
4× CPU slowdown. It starts the real proxy with a synthetic backend; no real
conversations are accessed. Set `PYTHON` and `PLAYWRIGHT_MODULE` if needed,
`ARTIFACT_DIR` to save results, and `PERF_CHECK_BUDGET=1` to enforce the ordinary
chat transfer budget. `PERF_SCENARIO=empty` or `math` checks those entry paths.
The default `plain` scenario includes a short Markdown conversation; image-heavy
histories and actual backend response times will vary.
