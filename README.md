# rt-chat

Real-time chat application with servers, channels, direct messages, and friends built with **Bun**, **Hono** (with Server-Sent Events), **Vite+**, **React 19**, **TanStack** (Router, Query, Form), **Drizzle ORM** (PostgreSQL), **Better Auth**, and **shadcn/ui** (`Tailwind CSS v4`).

## Features

- **Real-time Events (`/api/chat/events`)**: Server-Sent Events (SSE) powered by Hono `streamSSE` and an in-memory `chatBroker` for live message, channel, and server updates.
- **Servers & Channels (`server/modules/chat/`)**: Create, edit, and delete servers and channels, join via invite codes, regenerate invite codes, manage member roles, kick members, transfer ownership, and edit/delete messages.
- **Friends & Direct Messages (`server/modules/friends/`)**: Send, accept, decline, and remove friend requests, block/unblock users, and exchange direct messages with edit/delete support.
- **Authentication & Account (`server/auth.ts`, `src/routes/_auth/`, `src/routes/_authenticated/account.tsx`)**: Better Auth with PostgreSQL Drizzle adapter, email & password sign-in/sign-up, email verification, password reset, and user profile management.
- **End-to-End Typed RPC**: `export type AppType = typeof api` consumed by `hc<AppType>` in `src/lib/api.ts`.
- **UI & Theming**: Tailwind CSS v4, shadcn/ui, `next-themes` light/dark toggle, and `sonner` toasts.

## Getting Started

1. **Install dependencies**

   ```bash
   bun install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Set `BETTER_AUTH_SECRET` to a random 32+ character string (e.g. `openssl rand -base64 32`).

3. **Start PostgreSQL and push the schema**

   ```bash
   podman compose up -d   # or: docker compose up -d
   bun run db:push
   ```

4. **Run the development server**

   ```bash
   bun run dev
   ```

## Scripts

- `bun run dev` — Start Vite+ dev server with Hono API
- `bun run build` — Build client and server bundles into `dist/`
- `bun run start` — Run the production server (`dist/index.js`)
- `vp lint` — Run Oxlint + TypeScript typecheck
- `vp test run` — Run Vitest test suite
- `bun run db:generate` / `bun run db:migrate` / `bun run db:push` / `bun run db:studio` — Drizzle Kit commands

## License

[MIT](LICENSE)
