import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Board from "../components/Board";
import ChatDrawer from "../components/ChatDrawer";
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { ChatMessage } from "../interfaces/LobbyInterfaces";
import axios from "axios";
import { Direction, Game, Placement, Tile } from "../interfaces/GameInterfaces";
import ChatBubble from "../components/ChatBubble";
import RotateClockwise from "../components/RotateClockwise";
import RotateCounterClockwise from "../components/RotateCounterClockwise";
import { usePlayerSession } from "../hooks/usePlayerSession";

const GamePage: React.FC = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const { playerSession } = usePlayerSession();

  // Chat Drawer Open State
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  // Game State
  const [game, setGame] = useState<Game | null>(null);

  // Chat Messages
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Unopened Chat Message
  const [newMessage, setNewMessage] = useState<boolean>(false);



  // Drawn Tile State
  const [drawnTile, setDrawnTile] = useState<Tile | null>(null);
  const playerId = playerSession?.playerId ?? null;
  const playerName = playerSession?.playerName ?? null;

  const handleOpenChatDrawer = () => {
    setDrawerOpen(true);
    setNewMessage(false);
  };

  // Drawer State Ref for managing new message alerts
  const drawerOpenRef = useRef(drawerOpen);
  useEffect(() => {
    drawerOpenRef.current = drawerOpen;
  }, [drawerOpen]);

  // Initial Game Retrieval
  const getGame = useCallback(async () => {
    if (!playerId) {
      return;
    }

    try {
      const response = await axios.get<Game>(`/api/games/${gameId}`);
      // If playerId is not in list of players -> redirect to home page
      if (
        !response.data.players.some((player) => player.playerId === playerId)
      ) {
        navigate("/");
      }
      setGame(response.data);
    } catch (error) {
      console.error("Error getting intial Game state: ", error);
      navigate("/");
    }
  }, [gameId, playerId, navigate]);
  useEffect(() => {
    if (gameId && playerId) {
      getGame();
    }
  }, [gameId, getGame, playerId]);

  // ClientRef
  const clientRef = useRef<Client | null>(null);
  // Set Up STOMP Client on Mount
  useEffect(() => {
    if (!playerSession) {
      return;
    }

    const stompClient = new Client({
      brokerURL: undefined,
      webSocketFactory: () => new SockJS("http://localhost:8080/ws"),
      reconnectDelay: 5000,
    });

    // Game State Endpoint Subscription
    stompClient.onConnect = () => {
      stompClient.subscribe(`/topic/game/${gameId}`, (message) => {
        try {
          const updated = JSON.parse(message.body);
          if (updated.gameId === gameId) {
            setGame(updated);
          }
        } catch (error) {
          console.error("Some Error: ", error);
        }
      });

      // User Specific Endpoint -> Gives Drawn Tile
      stompClient.subscribe(`/user/queue/tileDrawn`, (message) => {
        setDrawnTile(JSON.parse(message.body));
      })

      stompClient.subscribe(`/topic/chat/${gameId}`, (message) => {
        const chat: ChatMessage = JSON.parse(message.body);
        setChatMessages((prev) => [...prev, chat]);
        if (drawerOpenRef.current) {
          setNewMessage(false);
        } else {
          setNewMessage(true);
        }
      });
    };

    // Activate stompClient
    stompClient.activate();
    clientRef.current = stompClient;

    return () => {
      stompClient.deactivate();
    };
  }, [gameId, playerSession]);

  // console.log(clientRef);

  const [orientation, setOrientation] = useState(0);
  const [highlights,  setHighlights]  = useState<Record<string,boolean>>({});

  const rotateTileDTO = useCallback((tile: Tile, angle: number): Tile => {
    // how many 90° steps (normalize 0–3)
    const steps = ((angle / 90) % 4 + 4) % 4;
  
    // the 4 directions, in clockwise order
    const dirs: Direction[] = [
      Direction.NORTH,
      Direction.EAST,
      Direction.SOUTH,
      Direction.WEST,
    ];
  
    // map one enum value to the rotated enum value
    const mapDir = (d: Direction): Direction => {
      const idx = dirs.indexOf(d);
      if (idx < 0) return d; // safety fallback
      return dirs[(idx + steps) % dirs.length];
    };
  
    return {
      ...tile,
      segments: tile.segments.map(seg => ({
        tileFeature: seg.tileFeature,
        // now seg.connects is Direction[] and mapDir returns Direction
        connects: seg.connects.map(mapDir),
      })),
    };
  }, []);

  const getNeighborCoords = useCallback((pls: Placement[]) => {
    const occupied = new Set(pls.map(p => `${p.x},${p.y}`));
    const deltas = [[1,0],[-1,0],[0,1],[0,-1]] as const;
    const nset = new Set<string>();
    pls.forEach(({x,y}) =>
      deltas.forEach(([dx,dy]) => {
        const key = `${x+dx},${y+dy}`;
        if (!occupied.has(key)) nset.add(key);
      })
    );
    return Array.from(nset).map(k => {
      const [x,y] = k.split(',').map(Number);
      return { x,y };
    });
  }, []);

  const canPlaceTileAt = useCallback((
    pls: Placement[],
    tile: Tile,
    coord: { x: number; y: number }
  ) => {
    const map = new Map(pls.map(p => [`${p.x},${p.y}`, p.tile]));
    const key = `${coord.x},${coord.y}`;
    if (map.has(key)) return false;
  
    let touches = false;
  
    // <-- Make checks use the Direction enum, not strings -->
    const checks: [Direction, [number, number], Direction][] = [
      [Direction.NORTH, [ 0,  1], Direction.SOUTH],
      [Direction.EAST,  [ 1,  0], Direction.WEST ],
      [Direction.SOUTH, [ 0, -1], Direction.NORTH],
      [Direction.WEST,  [-1,  0], Direction.EAST ],
    ];
  
    for (const [dir, [dx, dy], opp] of checks) {
      const neighbor = map.get(`${coord.x+dx},${coord.y+dy}`);
      if (neighbor) {
        touches = true;
        const here  = tile.segments.find(s => s.connects.includes(dir))?.tileFeature;
        const there = neighbor.segments.find(s => s.connects.includes(opp))?.tileFeature;
        if (here !== there) return false;
      }
    }
  
    return touches;
  }, []);

  useEffect(() => {
    // handleTestDraw();
    console.log("orientation: ", orientation);
  }, [orientation])

  useEffect(() => {
    if (!game || !drawnTile) return;
    const rotated   = rotateTileDTO(drawnTile, orientation);
    const neighbors = getNeighborCoords(game.board.placements);
    const newH: Record<string,boolean> = {};
    neighbors.forEach(({x,y}) => {
      newH[`${x},${y}`] = canPlaceTileAt(game.board.placements, rotated, {x,y});
    });
    setHighlights(newH);
  }, [game, drawnTile, orientation, rotateTileDTO, getNeighborCoords, canPlaceTileAt]);

  // when the user clicks a green cell
  const handlePlaceTile = useCallback((x:number,y:number) => {
    if (!game || !drawnTile) return;
    // console.log({gameId, x, y, orientation})
    clientRef.current?.publish({
      destination: `/app/game/${gameId}/placeTile`,
      body: JSON.stringify({ gameId, x, y, orientation, drawnTile}),
    });
    // console.log("orientation: ", orientation);
    setOrientation(0);
    setDrawnTile(null);
  }, [game, drawnTile, orientation, gameId]);
  

  // --- BLANK PAGE WHILE LOADING GAME STATE ---
  // --- POSSIBLY REMOVE OR CHANGE LATER ---
  if (!game) {
    return null;
  }

  const handleTestDraw = () => {
    clientRef.current?.publish({
      destination: `/app/game/${gameId}/drawTile`,
      body: JSON.stringify({
        action: "drawTile",
        gameId: gameId,
      })
    })
  }


 

  const handleTestPlace = () => {
    clientRef.current?.publish({
      destination: `/app/game/${gameId}/placeTile`,
      body: JSON.stringify({
        action: "placeTile",
        // gameId: gameId,
        // playerId: playerId
      })
    })

    setDrawnTile(null);
  }

  return (
    <div className="bg-mirage-700 relative flex h-screen w-screen flex-col">
      <div className="flex flex-1 items-center justify-center overflow-visible">
        <Board
          board={game.board}
          tileSize={80}
          highlights={highlights}
          onCellClick={handlePlaceTile}
          playerActive = {(game.currentPlayerId === playerId ? true : false)}
          tileDrawn = {(drawnTile != null)}
        />
      </div>

      {/* <div className = "relative"> */}
      <div className="bg-mirage-600 border-mirage-400 z-10 flex h-32 sticky bottom-0 items-center justify-center border-t">
        {!drawnTile && game.currentPlayerId === playerId && (
          <button
            onClick={() => {
              handleTestDraw();
              setOrientation((o) => (o + 270) % 360);
            }}
            className="border border-white text-white font-roboto px-4 py-2"
          >
            Draw Tile
          </button>
        )}

        {drawnTile && game.currentPlayerId === playerId && (
          <>
            <button
              onClick={() => setOrientation((o) => (o + 270) % 360)}
              className="px-4"
            >
              <RotateCounterClockwise />
            </button>
            <img
              src={`/src/assets/tiles/${drawnTile.tileCode}.png`}
              alt="Drawn"
              className="mx-4"
              style={{
                transform: `rotate(${orientation}deg)`,
                width: 80,
                height: 80,
              }}
            />
            <button
              onClick={() => setOrientation((o) => (o + 90) % 360)}
              className="px-4"
            >
              <RotateClockwise />
            </button>
          </>
        )}
      </div>

      <div className="bg-mirage-400 absolute top-4 right-4 h-8 w-8 rounded-sm opacity-100">
        <button
          className="flex h-full w-full cursor-pointer items-center justify-center"
          onClick={handleOpenChatDrawer}
        >
          <span
            className={`absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500 opacity-100 ${newMessage ? "block" : "hidden"}`}
          />
          <ChatBubble />
        </button>
      </div>

      <ChatDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        clientRef={clientRef}
        chatMessages={chatMessages}
        gameId={gameId}
        gameState={game}
        senderId={playerId}
        senderName={playerName}
      />
    </div>
    // </div>
  );
};

export default GamePage;
