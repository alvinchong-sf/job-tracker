import { createBrowserRouter } from "react-router";
import { AppLayout } from "./app-layout";
import { LoginPage } from "@/features/auth/login-page";
import { BoardPage } from "@/features/board/board-page";
import { ArchivePage } from "@/features/archive/archive-page";
import { JobDrawer } from "@/features/jobs/job-drawer";
import { VaultPage } from "@/features/vault/vault-page";

// The drawer is a child route, so /jobs/:jobId is a real URL: back button, refresh and
// bookmarks all work, and the board stays rendered underneath.
export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { element: <BoardPage />, children: [{ index: true, element: null }, { path: "jobs/:jobId", element: <JobDrawer closeTo="/" /> }] },
      { path: "vault", element: <VaultPage /> },
      { path: "archive", element: <ArchivePage />, children: [{ path: "jobs/:jobId", element: <JobDrawer closeTo="/archive" /> }] },
    ],
  },
]);
