# @jt/web

React 19 + Vite + TypeScript, Tailwind v4 with shadcn-style components (`src/components/ui`,
plain source you own), TanStack Query for server state, React Router for URLs, Pragmatic
drag and drop (Atlassian's library behind Jira/Trello boards) for the board.

```
src/
  components/ui/     button, dialog, sheet (drawer), dropdown-menu, ... (shadcn structure)
  features/
    auth/            login page, session + demo login hooks
    board/           board page, columns, cards, drag/drop -> move API
    jobs/            add-job dialog (paste -> Claude -> review), job drawer, query hooks
    archive/         closed jobs, paginated
  lib/               api client, query client, keys, utils
  routes/            router + signed-in layout
```

- `pnpm dev` (port 5173) proxies `/api` to the API, so cookies are same-origin.
- Add more shadcn components with `npx shadcn add <name>` (components.json is set up).
- Moves are optimistic: the card moves instantly and snaps back if the API refuses.
