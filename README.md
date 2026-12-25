# Study Desk — Student Learning Assistant

A notes-aware learning assistant for students. Ask a question in the browser or from the terminal and get a clear, streamed explanation grounded in a local knowledge base, with cited notes and a one-click PDF download of the answer.

Built with Next.js, React, TypeScript, and the Groq API.

![Study Desk home screen](docs/screenshots/home-desktop.png)

## Features

- **Notes-grounded answers** — Retrieves the most relevant entries from `data/knowledge.json` and supplies them as context to the model.
- **Streaming chat** — Answers stream token by token over an NDJSON endpoint, with stop, retry, and regenerate controls.
- **Source transparency** — Answers show which local notes were used, with collapsible source cards; answers with no matching notes say so explicitly.
- **Answer-only PDF export** — Downloads the rendered answer as an A4 PDF using a timestamped file name without including chat chrome, sources, or buttons.
- **Luxury study-desk design** — Emerald, champagne, and ivory palette with Playfair Display and Inter typography, responsive layout, and mobile sidebar.
- **CLI mode** — The same assistant and retrieval pipeline is available in the terminal.
- **Accessible interactions** — Keyboard-friendly controls, ARIA live announcements, visible focus states, and reduced-motion support.
- **Tested** — 40 Vitest tests cover retrieval, validation, streaming parsing, assistant prompting, and PDF pagination.

### More views

| Answer with actions | Exported PDF |
| --- | --- |
| ![Answer with copy and PDF actions](docs/screenshots/answer-actions-desktop.png) | ![First page of the exported PDF](docs/screenshots/pdf-page-1.png) |

![Mobile answer view](docs/screenshots/answer-mobile.png)

## Tech stack

- **Framework:** Next.js 16 (App Router) with React 19 and TypeScript
- **AI:** Groq SDK (`groq-sdk`) using `openai/gpt-oss-120b` by default
- **Markdown:** `react-markdown` with `remark-gfm` (tables, task lists, strikethrough)
- **PDF export:** lazy-loaded `html2canvas-pro` + `jspdf`
- **Validation:** hand-written request validation in `lib/chat-validation.ts`
- **Testing:** Vitest
- **CLI:** `tsx` with Node's `--import` loader support

## Getting started

### Prerequisites

- Node.js **22 or newer**
- A free [Groq API key](https://console.groq.com/keys)

### Setup

```bash
git clone https://github.com/rayho30/student-learning-assistant.git
cd student-learning-assistant
npm install
cp .env.example .env
```

Open `.env` and set your key:

```env
GROQ_API_KEY=your_real_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-120b
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GROQ_API_KEY` | Yes | — | Server-side Groq API key. Without it, `/api/chat` returns `503` and the CLI exits with a configuration error. |
| `GROQ_MODEL` | No | `openai/gpt-oss-120b` | Model ID sent to Groq. |

`.env` is git-ignored. `.env.example` is safe to commit and contains placeholders only.

## Usage

### Web app

1. Ask a question from the composer, or pick one of the starter prompts on the empty state.
2. Read the streamed answer. Expand **From your notes** to see the local entries used.
3. Use **Copy answer** or **Download PDF** once the response finishes or is stopped.
4. Use the sidebar for **New chat**, starter prompts, and clickable topics from your notes.

### CLI

```bash
npm run cli
# or
node index.js
```

Type questions at the `Student:` prompt and type `exit` to quit. The CLI keeps a rolling history (up to 8 messages) and prints the retrieved topics after each answer.

## How it works

### Request flow

1. The browser sends `POST /api/chat` with `{ message, history }` (`components/ChatShell.tsx` → `runAssistant`).
2. `app/api/chat/route.ts` enforces a 32 KB body limit, parses JSON, and validates the payload with `parseChatRequest`.
3. `lib/assistant.ts` prepares the prompt:
   - `retrieveKnowledge` tokenizes the question, drops stop words, normalizes simple plurals, and scores each note (topic matches weigh 4, content matches weigh 1). The top 3 notes are returned.
   - If a message looks like a follow-up ("explain more", "why?", "give an example"), retrieval also incorporates the previous user message so context carries over.
   - The system prompt and trimmed history are combined with the retrieved notes and the user's question.
4. `streamAssistant` calls the Groq chat completions API with `stream: true` and yields `ChatStreamEvent`s.
5. The route serializes each event as a newline-delimited JSON (NDJSON) line.
6. `readChatStream` in `lib/stream-client.ts` parses the NDJSON chunks and updates React state: `references` attaches sources, `delta` appends text, `done` finalizes the message, and `error` surfaces a retryable error card.

### Stream events

| Event | Shape | Meaning |
| --- | --- | --- |
| `references` | `{ type: "references", references: RetrievedReference[] }` | Sent first with the retrieved local notes (may be empty). |
| `delta` | `{ type: "delta", text: string }` | Incremental answer text. |
| `done` | `{ type: "done" }` | Stream completed successfully. |
| `error` | `{ type: "error", message: string }` | Stream failed after headers were sent. |

### PDF export

`exportAnswerPdf` in `lib/answer-pdf.ts`:

- Lazily imports `html2canvas-pro` and `jspdf` only when the user clicks **Download PDF**.
- Clones the answer card off-screen at a fixed capture width with a white background, wrapping long code lines and fixing table widths.
- Rasterizes the card at 2× scale, finds blank rows near page boundaries to avoid slicing through text, and places the slices on A4 pages with 12 mm side and 14 mm top/bottom margins.
- Saves as `study-desk-answer-YYYY-MM-DD-HHmm.pdf` (local time).

The PDF is image-based rather than selectable text. This keeps the rendered Markdown styling (code blocks, tables, headings) visually consistent without duplicating the renderer, at the cost of larger files and non-selectable text.

### Knowledge base

Notes live in `data/knowledge.json` as an array of `{ "topic": string, "content": string }` entries. The file is read once per server process and cached. Add or edit entries and restart the server to pick up changes.

The five starter notes cover Artificial Intelligence, Machine Learning, JavaScript, Python, and Neural Networks. The assistant still answers questions outside the notes; when no local note matches, it labels the answer as general knowledge.

### API

`POST /api/chat`

Request:

```json
{
  "message": "Explain neural networks in simple terms.",
  "history": [
    { "role": "user", "content": "What is machine learning?" },
    { "role": "assistant", "content": "Machine learning is..." }
  ]
}
```

- `message` (required): non-empty string, up to 2000 characters after trimming.
- `history` (optional): array of `{ role: "user" | "assistant", content: string }`. The server keeps the most recent 8 messages within an 8000-character total budget.
- Request body must be valid JSON under 32 KB.

Responses:

- **Success:** `200` with `Content-Type: application/x-ndjson; charset=utf-8`, one JSON event per line (see [Stream events](#stream-events)).
- **Errors before streaming:** JSON `{ "error": string }` with status `400` for malformed or invalid input, `413` for an oversized body, or `503` when `GROQ_API_KEY` is not configured.
- **Errors during streaming:** an `{ "type": "error", "message": string }` event, then the stream closes.

`lib/assistant.ts` caches the Groq client and rebuilds it if the API key changes.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on `http://localhost:3000`. |
| `npm run build` | Create a production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run ESLint across the repository. |
| `npm run typecheck` | Run `tsc --noEmit`. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run cli` | Start the interactive terminal assistant via `tsx`. |

## Project structure

```text
student-learning-assistant/
├─ app/
│  ├─ api/chat/route.ts      # Streaming POST /api/chat endpoint (NDJSON)
│  ├─ globals.css            # Design tokens, reset, shared utilities
│  ├─ layout.tsx             # Metadata, fonts, root layout
│  └─ page.tsx               # Loads knowledge topics, renders ChatShell
├─ components/
│  ├─ ChatMessage.tsx        # Markdown answer, sources, copy/PDF actions, retry
│  ├─ ChatShell.tsx          # Chat state, streaming, abort, history, layout
│  ├─ Composer.tsx           # Auto-growing input with send/stop controls
│  ├─ EmptyState.tsx         # Welcome screen with starter prompts
│  ├─ Icons.tsx              # Inline SVG icon set
│  ├─ Sidebar.tsx            # Study tools, topics, prompt shortcuts
│  └─ *.module.css           # Scoped component styles
├─ data/
│  └─ knowledge.json         # Local notes: [{ topic, content }]
├─ docs/
│  └─ screenshots/           # README screenshots
├─ lib/
│  ├─ answer-pdf.ts          # Client-side A4 PDF export
│  ├─ assistant.ts           # Groq client, system prompt, retrieval, streaming
│  ├─ chat-validation.ts     # Request validation and history trimming
│  ├─ knowledge.ts           # JSON loading, keyword tokenization and scoring
│  ├─ starter-prompts.ts     # Empty-state prompt suggestions
│  ├─ stream-client.ts       # NDJSON chunk parser
│  └─ types.ts               # Shared TypeScript types
├─ scripts/
│  └─ cli.ts                 # Interactive terminal assistant
├─ tests/                    # Vitest suites
├─ index.js                  # Spawns the CLI with the tsx loader
├─ .env.example              # Environment variable template
├─ eslint.config.mjs         # ESLint configuration
├─ next.config.ts            # Next.js configuration
├─ tsconfig.json             # TypeScript configuration
├─ vitest.config.ts          # Vitest configuration
└─ package.json              # Scripts, dependencies, Node engine
```

## Design system

The interface uses a small set of CSS custom properties defined in `app/globals.css`:

| Token | Value | Role |
| --- | --- | --- |
| `--primary` | `#064E3B` | Primary emerald brand color |
| `--primary-hover` | `#043F30` | Hover / pressed state |
| `--secondary` | `#0F766E` | Teal accent |
| `--gold` | `#D4AF77` | Champagne metallic accent |
| `--gold-soft` | `#F2E8D5` | Soft gold highlight |
| `--on-gold` | `#241B12` | Text on gold surfaces |
| `--bg` | `#F8F6F0` | Page background (ivory) |
| `--surface` | `#FFFFFF` | Cards and panels |
| `--surface-soft` | `#F1F3ED` | Secondary surfaces |
| `--border` | `#E4E7DF` | Hairline borders |
| `--text` | `#1C2923` | Primary text |
| `--text-muted` | `#64746B` | Secondary text |
| `--on-primary` | `#FFFFFF` | Text on primary surfaces |

Typography uses **Playfair Display** for display headings and **Inter** for interface and body text, loaded through `next/font` in `app/layout.tsx`.

## Testing

```bash
npm test
npm run typecheck
npm run lint
```

The Vitest suites cover:

- `tests/answer-pdf.test.ts` — file naming and safe page slicing.
- `tests/assistant.test.ts` — reference resolution, follow-up context, prompt construction, streaming events.
- `tests/chat-validation.test.ts` — payload validation and history trimming limits.
- `tests/knowledge.test.ts` — JSON validation, token normalization, scoring and ranking.
- `tests/stream-client.test.ts` — chunked and multi-line NDJSON parsing.

## Deployment notes

- Set `GROQ_API_KEY` (and optionally `GROQ_MODEL`) in your hosting provider's environment settings. Do not commit `.env`.
- `data/knowledge.json` is read from `process.cwd()` at runtime rather than embedded at build time. Make sure it is included with the deployed app files so the page and chat route can load the notes.
- The app has no database or user accounts; conversations live in browser memory only and are cleared on reload or **New chat**.
- The chat endpoint runs on the Node.js runtime and streams responses without buffering.

## Security notes

- The Groq API key is only read server-side in `lib/assistant.ts`; it is never sent to the browser.
- User messages are length-limited and history is trimmed before being sent to the model; the request body is capped at 32 KB.
- External links in Markdown open with `rel="noopener noreferrer"`.
- If you deploy publicly, add rate limiting in front of `/api/chat` to protect your Groq quota.
