import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import type { Lobby } from "../../interfaces/LobbyInterfaces";

const testMocks = vi.hoisted(() => ({
  mockAxiosGet: vi.fn(),
  mockClients: [] as MockClientShape[],
  mockNavigate: vi.fn(),
  mockSockJS: vi.fn(),
}));

type SubscriptionCallback = (message: { body: string }) => void;

type MockClientShape = {
  activate: ReturnType<typeof vi.fn>;
  connected: boolean;
  deactivate: ReturnType<typeof vi.fn>;
  onConnect?: () => void;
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

import LobbyList from "../../pages/LobbyList";

const renderLobbyList = (ui: ReactNode = <LobbyList />) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

describe("LobbyList", () => {
  beforeEach(() => {
    testMocks.mockAxiosGet.mockReset();
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.resolve({ data: [] });
    });
    testMocks.mockNavigate.mockReset();
    testMocks.mockSockJS.mockClear();
    testMocks.mockClients.length = 0;
  });

  afterEach(() => {
    cleanup();
    try {
      vi.runOnlyPendingTimers();
    } catch {
      // No-op when the current test used real timers.
    }
    vi.useRealTimers();
  });

  it("shows a loading state before the first lobby fetch resolves", () => {
    const deferred = createDeferred<{ data: Lobby[] }>();
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return deferred.promise;
    });

    renderLobbyList();

    expect(screen.getByText("Active Lobbies")).toBeInTheDocument();
    expect(screen.getByText("Loading active lobbies...")).toBeInTheDocument();
    expect(testMocks.mockAxiosGet).toHaveBeenCalledWith("/api/lobbies");
  });

  it("renders the empty state after a successful fetch with no lobbies", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.resolve({ data: [] satisfies Lobby[] });
    });

    renderLobbyList();

    expect(
      await screen.findByText("There are no currently active lobbies."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Lobby" })).toBeInTheDocument();
  });

  it("renders lobby rows and refreshes them on the polling interval", async () => {
    vi.useFakeTimers();

    const lobbyResponses = [
      {
        data: [
          {
            lobbyId: "abcd1234-1111-2222-3333-444444444444",
            players: [
              {
                playerId: "p1",
                playerName: "Alpha",
                playerColor: "red",
                host: true,
                playerReady: false,
              },
              {
                playerId: "p2",
                playerName: "Beta",
                playerColor: "blue",
                host: false,
                playerReady: true,
              },
            ],
            gameStarted: false,
            privateLobby: false,
          },
        ] satisfies Lobby[],
      },
      {
        data: [
          {
            lobbyId: "ff001122-1111-2222-3333-444444444444",
            players: [
              {
                playerId: "p3",
                playerName: "Gamma",
                playerColor: "green",
                host: true,
                playerReady: false,
              },
            ],
            gameStarted: false,
            privateLobby: false,
          },
        ] satisfies Lobby[],
      },
    ];
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.resolve(lobbyResponses.shift() ?? { data: [] });
    });

    const { container } = renderLobbyList();

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole("link", { name: "ABCD1234" })).toHaveAttribute(
      "href",
      "/lobby/abcd1234-1111-2222-3333-444444444444",
    );
    expect(container.querySelectorAll("svg")).toHaveLength(2);

    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });

    expect(testMocks.mockAxiosGet).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("link", { name: "FF001122" })).toHaveAttribute(
      "href",
      "/lobby/ff001122-1111-2222-3333-444444444444",
    );
  });

  it("renders the error state when the lobby fetch fails", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.reject(new Error("Network Error"));
    });

    renderLobbyList();

    expect(
      await screen.findByText("There was an issue getting the active lobbies."),
    ).toBeInTheDocument();
    expect(screen.getByText("Please try again later.")).toBeInTheDocument();
    expect(screen.getByText("No Active Lobbies")).toBeInTheDocument();
  });

  it("publishes a create lobby message after the socket client connects", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.resolve({ data: [] satisfies Lobby[] });
    });

    renderLobbyList();

    await screen.findByRole("button", { name: "Create Lobby" });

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

  it("navigates to the lobby page when the lobby-created socket event arrives", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve({
          data: {
            playerId: "player-123",
            playerName: "StoredName",
          },
        });
      }
      return Promise.resolve({ data: [] satisfies Lobby[] });
    });

    const { unmount } = renderLobbyList();

    await screen.findByRole("button", { name: "Create Lobby" });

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

    unmount();

    expect(client.deactivate).toHaveBeenCalledTimes(1);
    expect(testMocks.mockSockJS).toHaveBeenCalledWith("http://localhost:8080/ws");
  });
});
