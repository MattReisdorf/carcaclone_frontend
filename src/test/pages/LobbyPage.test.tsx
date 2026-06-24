import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import type {
  ChatMessage,
  Lobby,
  Player,
  StartGameResponse,
} from "../../interfaces/LobbyInterfaces";

const testMocks = vi.hoisted(() => ({
  mockAxiosGet: vi.fn(),
  mockClients: [] as MockClientShape[],
  mockGenerateUUID: vi.fn(() => "generated-player-id"),
  mockGenerateUniqueName: vi.fn(() => "GeneratedPlayer"),
  mockNavigate: vi.fn(),
  mockSockJS: vi.fn(),
  mockUseParams: vi.fn(() => ({ lobbyId: "lobby-123" })),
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

vi.mock("../../utils/GenerateUUID", () => ({
  generateUUID: function () {
    return testMocks.mockGenerateUUID();
  },
}));

vi.mock("../../utils/GenerateUniqueName", () => ({
  generateUniqueName: function () {
    return testMocks.mockGenerateUniqueName();
  },
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );

  return {
    ...actual,
    useNavigate: () => testMocks.mockNavigate,
    useParams: () => testMocks.mockUseParams(),
  };
});

import LobbyPage from "../../pages/LobbyPage";

const renderLobbyPage = (ui: ReactNode = <LobbyPage />) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

const basePlayers = (): Player[] => [
  {
    playerId: "host-1",
    playerName: "HostPlayer",
    playerColor: "red",
    host: true,
    playerReady: true,
  },
  {
    playerId: "guest-1",
    playerName: "GuestPlayer",
    playerColor: "blue",
    host: false,
    playerReady: false,
  },
];

const buildLobby = (players: Player[] = basePlayers()): Lobby => ({
  lobbyId: "lobby-123",
  players,
  gameStarted: false,
  privateLobby: false,
});

const createSession = (playerId: string, playerName: string) => ({
  data: { playerId, playerName },
});

const connectClient = (client: MockClientShape) => {
  act(() => {
    client.connected = true;
    client.onConnect?.();
  });
};

const pushLobbyUpdate = (client: MockClientShape, lobby: Lobby) => {
  client.subscriptions["/topic/lobby/lobby-123"]?.({
    body: JSON.stringify(lobby),
  });
};

describe("LobbyPage", () => {
  beforeEach(() => {
    testMocks.mockAxiosGet.mockReset();
    testMocks.mockClients.length = 0;
    testMocks.mockNavigate.mockReset();
    testMocks.mockSockJS.mockClear();
    testMocks.mockUseParams.mockClear();
    testMocks.mockUseParams.mockReturnValue({ lobbyId: "lobby-123" });
    vi.spyOn(Date, "now").mockReturnValue(1234567890);
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
      writable: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders an error when the lobby fetch fails", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.reject(new Error("Not found"));
    });

    renderLobbyPage();

    expect(
      await screen.findByText("Lobby not found or an error occurred."),
    ).toBeInTheDocument();
  });

  it("creates player identity, fetches the lobby, and joins over STOMP for a non-host player", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.resolve({ data: buildLobby() });
    });

    renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockAxiosGet).toHaveBeenCalledWith("/api/lobbies/lobby-123");
    });
    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });

    const client = testMocks.mockClients[0];
    expect(client).toBeDefined();

    connectClient(client);

    expect(client.subscribe).toHaveBeenCalledWith(
      "/topic/lobby/lobby-123",
      expect.any(Function),
    );
    expect(client.subscribe).toHaveBeenCalledWith(
      "/topic/chat/lobby-123",
      expect.any(Function),
    );
    expect(client.subscribe).toHaveBeenCalledWith(
      "/topic/lobby/lobby-123/start",
      expect.any(Function),
    );
    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/joinLobby",
      body: JSON.stringify({
        action: "join",
        lobbyId: "lobby-123",
      }),
    });
    expect(testMocks.mockSockJS).toHaveBeenCalledWith("http://localhost:8080/ws");
  });

  it("renders lobby members and waiting slots after a lobby update arrives", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.resolve({ data: buildLobby() });
    });

    renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });
    const client = testMocks.mockClients[0];
    connectClient(client);

    act(() => {
      pushLobbyUpdate(client, buildLobby());
    });

    expect(await screen.findByText("HostPlayer")).toBeInTheDocument();
    expect(screen.getByText("GuestPlayer")).toBeInTheDocument();
    expect(screen.getAllByText("Ready")).toHaveLength(2);
    expect(screen.getByText("Not Ready")).toBeInTheDocument();
    expect(screen.getAllByText("Waiting for player")).toHaveLength(3);
  });

  it("publishes ready and chat messages for the current player", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.resolve({ data: buildLobby() });
    });

    renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });
    const client = testMocks.mockClients[0];
    connectClient(client);

    act(() => {
      pushLobbyUpdate(client, buildLobby());
    });

    const readyLabels = await screen.findAllByText("Ready");
    const readyToggle = readyLabels[1]?.previousElementSibling;
    expect(readyToggle).not.toBeNull();
    fireEvent.click(readyToggle as Element);

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/ready",
      body: JSON.stringify({
        action: "ready",
        lobbyId: "lobby-123",
        isPlayerReady: true,
      }),
    });

    const input = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(input, { target: { value: " Hello lobby " } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/chat/lobby-123",
      body: JSON.stringify({
        lobbyId: "lobby-123",
        senderId: "guest-1",
        senderName: "GuestPlayer",
        senderColor: "blue",
        content: "Hello lobby",
        timestamp: 1234567890,
      } satisfies ChatMessage),
    });
  });

  it("renders incoming chat messages from the chat subscription", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.resolve({ data: buildLobby() });
    });

    renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });
    const client = testMocks.mockClients[0];
    connectClient(client);

    act(() => {
      pushLobbyUpdate(client, buildLobby());
      client.subscriptions["/topic/chat/lobby-123"]?.({
        body: JSON.stringify({
          lobbyId: "lobby-123",
          senderId: "host-1",
          senderName: "HostPlayer",
          senderColor: "red",
          content: "Welcome",
          timestamp: 123,
        } satisfies ChatMessage),
      });
    });

    expect(await screen.findAllByText("HostPlayer")).toHaveLength(2);
    expect(screen.getByText(/Welcome/)).toBeInTheDocument();
  });

  it("shows host controls and publishes private/start actions for the host", async () => {
    const hostLobby = buildLobby([
      {
        playerId: "host-1",
        playerName: "HostPlayer",
        playerColor: "red",
        host: true,
        playerReady: true,
      },
      {
        playerId: "guest-1",
        playerName: "GuestPlayer",
        playerColor: "blue",
        host: false,
        playerReady: true,
      },
    ]);
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("host-1", "HostPlayer"));
      }
      return Promise.resolve({ data: hostLobby });
    });

    const { container } = renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });
    const client = testMocks.mockClients[0];
    connectClient(client);

    act(() => {
      pushLobbyUpdate(client, hostLobby);
    });

    expect(await screen.findByText("Private Lobby")).toBeInTheDocument();
    const privateLabel = screen.getByText("Private Lobby");
    const privateToggle = privateLabel.previousElementSibling;
    expect(privateToggle).not.toBeNull();
    fireEvent.click(privateToggle as Element);

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/setPrivate",
      body: JSON.stringify({
        action: "setPrivate",
        lobbyId: "lobby-123",
        isPrivateLobby: true,
      }),
    });

    const startButton = screen.getByRole("button", { name: "Start Game" });
    expect(startButton).toBeEnabled();
    fireEvent.click(startButton);

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/startGame",
      body: JSON.stringify({
        action: "startGame",
        lobbyId: "lobby-123",
      }),
    });

    const firstPlayerColorTrigger = container.querySelector(
      "li div.cursor-pointer",
    );
    expect(firstPlayerColorTrigger).not.toBeNull();
    fireEvent.click(firstPlayerColorTrigger as Element);

    const modal = await screen.findByText("Choose a Color");
    expect(modal).toBeInTheDocument();

    const colorChoices = Array.from(
      container.querySelectorAll('[aria-disabled="false"]'),
    );
    const greenChoice = colorChoices.find((choice) =>
      choice.className.includes("cursor-pointer"),
    );
    expect(greenChoice).toBeDefined();

    fireEvent.click(greenChoice as Element);

    expect(client.publish).toHaveBeenCalledWith({
      destination: "/app/lobby/changeColor",
      body: JSON.stringify({
        action: "changeColor",
        lobbyId: "lobby-123",
        playerColor: "red",
        newPlayerColor: "green",
      }),
    });
  });

  it("navigates to the game when a start event arrives and cleans up the socket on unmount", async () => {
    testMocks.mockAxiosGet.mockImplementation((url: string) => {
      if (url === "/api/session/me") {
        return Promise.resolve(createSession("guest-1", "GuestPlayer"));
      }
      return Promise.resolve({ data: buildLobby() });
    });

    const { unmount } = renderLobbyPage();

    await waitFor(() => {
      expect(testMocks.mockClients[0]).toBeDefined();
    });
    const client = testMocks.mockClients[0];
    connectClient(client);

    act(() => {
      client.subscriptions["/topic/lobby/lobby-123/start"]?.({
        body: JSON.stringify({
          lobbyId: "lobby-123",
          gameId: "game-777",
        } satisfies StartGameResponse),
      });
    });

    expect(testMocks.mockNavigate).toHaveBeenCalledWith("/game/game-777");

    unmount();

    expect(client.deactivate).toHaveBeenCalledTimes(1);
  });
});
