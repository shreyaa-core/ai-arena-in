import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../client/src/game3d/LobbyScene3D.jsx", () => ({
  LobbyScene3D: ({ loadout }) => (
    <div data-testid="lobby-3d-canvas" data-archetype={loadout?.characterArchetype} />
  ),
}));

vi.mock("../../client/src/game3d/ArenaWorld3D.jsx", () => ({
  ArenaWorld3D: ({ mode, paused, unlockedTaskIds }) => (
    <div
      data-testid="arena-3d-world"
      data-mode={mode}
      data-paused={String(paused)}
      data-unlocked={unlockedTaskIds.join(",")}
    />
  ),
}));

import App from "../../client/src/App.jsx";

describe("AI Arena 3D Lobby, Customization & Match HUD", () => {
  it("renders professional AAA tactical lobby without technical backend status leak", () => {
    localStorage.clear();
    render(<App />);

    expect(screen.getByRole("heading", { name: /^AI ARENA$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Play Solo Survival/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Customize/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Missions/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Inventory/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Leaderboard/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Controls/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Settings/i })).toBeInTheDocument();

    const bodyText = document.body.textContent || "";
    expect(bodyText).not.toMatch(/Groq|Gemini|API key|PostgreSQL|Simulation Mode|AEI Rating|AI Efficiency/i);
  });

  it("allows selecting Female Sentinel character inside Customize menu", async () => {
    localStorage.clear();
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Customize/i }));
    fireEvent.click(await screen.findByText(/Capt\. Ananya Nair \(Female\)/i));
    expect(screen.getByRole("group", { name: /Scope Optic Selector/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /4x Bharat ACOG/i }));
    fireEvent.click(screen.getByRole("button", { name: /Close Menu/i }));

    expect(screen.getByTestId("lobby-3d-canvas")).toHaveAttribute("data-archetype", "female-sentinel");
    expect(screen.getByText(/4x Bharat ACOG/i)).toBeInTheDocument();
  });

  it("shows all navigations and lets players change avatars directly inside Settings", async () => {
    localStorage.clear();
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Settings/i }));

    const navRegion = await screen.findByRole("region", { name: /All Navigations/i });
    expect(navRegion).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Avatar Selection/i })).toBeInTheDocument();
    expect(screen.getByText(/Punch \(CQC\): P/i)).toBeInTheDocument();
    expect(screen.getByText(/Kick \(Heavy\): K/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Capt\. Ananya Nair \(Female\)/i));
    expect(screen.getByTestId("lobby-3d-canvas")).toHaveAttribute("data-archetype", "female-sentinel");

    fireEvent.click(screen.getByRole("button", { name: /Lobby Hangar/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("deploys into 3D Solo Survival mode and renders minimal combat HUD controls", async () => {
    localStorage.clear();
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Play Solo Survival/i }));

    expect(await screen.findByTestId("arena-3d-world")).toHaveAttribute("data-mode", "solo-survival");
    expect(screen.getByLabelText(/Tactical Mini-Map/i)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Weapon Slots/i })).toBeInTheDocument();
    const scopeGroup = screen.getByRole("group", { name: /Scope Options/i });
    expect(scopeGroup).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /8x/i }));
    fireEvent.click(screen.getByRole("button", { name: /Cycle Scope Option/i }));
    const runBtn = screen.getByRole("button", { name: /\[Z\] Run/i });
    expect(runBtn).toBeInTheDocument();
    fireEvent.click(runBtn);
    fireEvent.click(screen.getByRole("button", { name: /\[V\] Scope/i }));
    expect(screen.getByRole("button", { name: /\[F\] Shoot/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\[V\] Scope/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\[P\] Punch/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\[K\] Kick/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\[R\] Reload/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open Full Map/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open Controls Guide/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Open Controls Guide/i }));
    expect(await screen.findByRole("region", { name: /Controls Key Guide/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close Controls Guide/i }));
    expect(screen.queryByRole("region", { name: /Controls Key Guide/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Toggle Touch Navigation/i }));
    expect(screen.getByTestId("touch-match-controls")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Touch Move Joystick/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Touch Camera Look Pad/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Jump$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Crouch$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Fire$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Open Full Map/i }));
    expect(await screen.findByRole("dialog", { name: /Tactical Sector Map/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Full Map Zoom In/i }));
    expect(screen.getByText(/Zoom: 1\.5x/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close Tactical Map/i }));
    expect(screen.queryByRole("dialog", { name: /Tactical Sector Map/i })).not.toBeInTheDocument();
    expect(screen.getByText(/HEALTH/i)).toBeInTheDocument();
    expect(screen.getByText(/SHIELD/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Pause Game/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Return to Lobby/i }));
    expect(await screen.findByRole("button", { name: /Play Solo Survival/i })).toBeInTheDocument();
  });

  it("opens Multiplayer Rooms modal with Create, Join Code, and Open Public Rooms sections", async () => {
    localStorage.clear();
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /^Rooms$/i }));
    expect(await screen.findByText(/Create Combat Room/i)).toBeInTheDocument();
    expect(screen.getByText(/Join Existing Room/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create Room/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Quick Matchmake/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Join Code/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Play Without Room/i })).toBeInTheDocument();
  });

  it("lets user play AI Battle Royale directly without requiring a room", async () => {
    localStorage.clear();
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /AI Battle Royale/i }));
    fireEvent.click(screen.getByRole("button", { name: /Play AI Battle Royale/i }));
    expect(await screen.findByTestId("arena-3d-world")).toHaveAttribute("data-mode", "battle-royale");
  });
});
