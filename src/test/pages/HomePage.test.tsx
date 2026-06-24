import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

const testMocks = vi.hoisted(() => ({
  mockAxiosGet: vi.fn(),
  mockNavigate: vi.fn(),
  mockSockJS: vi.fn(),
  mockClients: [] as MockClientShape[],
}));

type SubscriptionCallback = (message: { body: string }) => void;

type MockClientShape = {
  activate: ReturnType<typeof vi.fn>;
  connected: boolean;
  deactivate: ReturnType<typeof vi.fn>;
  onConnect?: () => void;
  onStompError?: () => void;
  onWebSocketClose?: () => void;
  onWebSocketError?: () => void;
  publish: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  subscriptions: Record<string, SubscriptionCallback>;
};

vi.mock("axios", () => ({
  default: {
    get: testMocks.mockAxiosGet,
  },
}));

vi.mock("@stomp/stompjs", () => ({
  Client: class implements MockClientShape {
    public connected = false;
    public activate: ReturnType<typeof vi.fn>;
    public deactivate = vi.fn();
    public publish = vi.fn();
    public subscribe = vi.fn(
      (destination: string, callback: SubscriptionCallback) => {
        this.subscriptions[destination] = callback;
        return { unsubscribe: vi.fn() };
      },
    );
    public onConnect?: () => void;
    public onStompError?: () => void;
    public onWebSocketError?: () => void;
    public onWebSocketClose?: () => void;
    public subscriptions: Record<string, SubscriptionCallback> = {};

    public constructor(config?: { webSocketFactory?: () => unknown }) {
      this.activate = vi.fn(() => {
        config?.webSocketFactory?.();
      });
      testMocks.mockClients.push(this);
    }
  },
}));

vi.mock("sockjs-client", () => ({
  default: class {
    public url: string;

    public constructor(url: string) {
      this.url = url;
      testMocks.mockSockJS(url);
    }
  },
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );

  return {
    ...actual,
    useNavigate: () => testMocks.mockNavigate,
  };
});

import HomePage from "../../pages/HomePage";

const renderHomePage = (ui: ReactNode = <HomePage />) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

describe("HomePage", () => {
  beforeEach(() => {
    testMocks.mockAxiosGet.mockReset();
    testMocks.mockAxiosGet.mockResolvedValue({
      data: {
        playerId: "player-123",
        playerName: "StoredName",
      },
    });
    testMocks.mockNavigate.mockReset();
    testMocks.mockSockJS.mockClear();
    testMocks.mockClients.length = 0;
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("renders the current homepage content", () => {
    renderHomePage();

    expect(
      screen.getByRole("heading", { name: "Road and Realm" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Free Online Alternative to Carcassonne",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "How to Play" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Lobby" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Join Lobby" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Made by Matt Reisdorf")).toBeInTheDocument();
  });

  it("fetches the player session, then activates the socket client", async () => {
    const { unmount } = renderHomePage();
    await act(async () => {
      await Promise.resolve();
    });

    expect(testMocks.mockAxiosGet).toHaveBeenCalledWith("/api/session/me", {
      withCredentials: true,
    });
    expect(testMocks.mockSockJS).toHaveBeenCalledWith("http://localhost:8080/ws");
    expect(testMocks.mockClients).toHaveLength(1);
    expect(testMocks.mockClients[0]?.activate).toHaveBeenCalledTimes(1);

    unmount();

    expect(testMocks.mockClients[0]?.deactivate).toHaveBeenCalledTimes(1);
  });

  it("shows a temporary alert when create lobby is clicked before the client connects", async () => {
    renderHomePage();
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Lobby" }));

    expect(
      screen.getByText(
        "Creating a lobby is currently unavailable. Please try again later.",
      ),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(
      screen.queryByText(
        "Creating a lobby is currently unavailable. Please try again later.",
      ),
    ).not.toBeInTheDocument();
  });

  it("publishes a create lobby message after the client connects", async () => {
    renderHomePage();
    await act(async () => {
      await Promise.resolve();
    });

    const client = testMocks.mockClients[0];
    expect(client).toBeDefined();

    act(() => {
      client.connected = true;
      client.onConnect?.();
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Lobby" }));

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/createLobby",
      body: JSON.stringify({
        action: "createLobby",
      }),
    });
  });

  it("navigates to the lobby page when lobby creation succeeds", async () => {
    renderHomePage();
    await act(async () => {
      await Promise.resolve();
    });

    const client = testMocks.mockClients[0];
    expect(client).toBeDefined();

    act(() => {
      client.connected = true;
      client.onConnect?.();
    });

    expect(client.subscribe).toHaveBeenCalledWith(
      "/user/queue/lobbyCreated",
      expect.any(Function),
    );

    client.subscriptions["/user/queue/lobbyCreated"]?.({
      body: JSON.stringify({ lobbyId: "lobby-42" }),
    });

    expect(testMocks.mockNavigate).toHaveBeenCalledWith("/lobby/lobby-42");
  });
});
