import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Shell } from "./Shell";
import { invoke } from "@tauri-apps/api/core";

// Wrap Shell with the routes it expects to render via <Outlet />
import { Routes, Route } from "react-router-dom";

function renderShell(initialPath = "/ingest") {
  return render(
    <MemoryRouter
      initialEntries={[initialPath]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route element={<Shell />}>
          <Route path="/ingest" element={<div>Ingest Page</div>} />
          <Route path="/wiki" element={<div>Wiki Page</div>} />
          <Route path="/generate" element={<div>Generate Page</div>} />
          <Route path="/settings" element={<div>Settings Page</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("Shell", () => {
  beforeEach(() => {
    vi.mocked(invoke).mockResolvedValue(undefined);
  });

  it("renders all four sidebar nav items", () => {
    renderShell();

    expect(screen.getByRole("link", { name: "Ingest" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Wiki" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Generate" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
  });

  it("navigates to Ingest page by default", () => {
    renderShell("/ingest");
    expect(screen.getByText("Ingest Page")).toBeInTheDocument();
  });

  it("navigates to Wiki page when Wiki link is clicked", async () => {
    const user = userEvent.setup();
    renderShell("/ingest");

    await user.click(screen.getByRole("link", { name: "Wiki" }));
    expect(screen.getByText("Wiki Page")).toBeInTheDocument();
  });

  it("navigates to Generate page when Generate link is clicked", async () => {
    const user = userEvent.setup();
    renderShell("/ingest");

    await user.click(screen.getByRole("link", { name: "Generate" }));
    expect(screen.getByText("Generate Page")).toBeInTheDocument();
  });

  it("navigates to Settings page when Settings link is clicked", async () => {
    const user = userEvent.setup();
    renderShell("/ingest");

    await user.click(screen.getByRole("link", { name: "Settings" }));
    expect(screen.getByText("Settings Page")).toBeInTheDocument();
  });

  it("calls setup_regista_dir on mount", () => {
    renderShell();
    expect(invoke).toHaveBeenCalledWith("setup_regista_dir");
  });

  it("renders the Regista logo in the sidebar", () => {
    renderShell();
    expect(screen.getByText("Regista")).toBeInTheDocument();
  });
});
