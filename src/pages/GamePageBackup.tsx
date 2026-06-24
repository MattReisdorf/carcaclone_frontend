import { Client } from '@stomp/stompjs';
import axios from 'axios';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import SockJS from 'sockjs-client';
import { Direction, Game, GameState, Placement, Tile } from '../interfaces/GameInterfaces';
import Board from '../components/Board';



const GamePageBackup: React.FC = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const [game, setGame] = useState<Game | null>(null);
  const [drawnTile, setDrawnTile] = useState<Tile | null>(null);
  const clientRef = useRef<Client | null>(null);

  const navigate = useNavigate();


  let playerId = localStorage.getItem("playerId");
  let playerName = localStorage.getItem("playerName");

  // ————————————————
  // 1) Initial Game Retrieval
  // ————————————————
  const getGame = useCallback(async () => {
    try {
      const response = await axios.get<Game>(`/api/games/${gameId}`);
      if (!response.data.players.some(player => player.playerId === playerId)) {
        // console.log("Player UUID Not Found in Game's List of Players\nUser Should Be Redirected to Home Page");
        navigate("/");
      } else {
        // console.log("Player Found, Don't Do Anything");
      }
      setGame(response.data);
      
    } catch (error) {
      console.error("Some Error: ", error);
      navigate("/");
    }
  }, [gameId, playerId, navigate]);
  useEffect(() => {
    if (gameId) {
      getGame();
    }
  }, [gameId, getGame]);


  // ————————————————
  // 2) WebSocket connection & subscriptions
  // ————————————————
  useEffect(() => {
    const stompClient = new Client({
      brokerURL: undefined,
      webSocketFactory: () => new SockJS(`http://localhost:8080/ws?playerId=${playerId}`),
      reconnectDelay: 5000,
      // connectHeaders: { playerId },
      // debug: (msg) => console.log("[STOMP]", msg),
    });
    stompClient.onConnect = () => {
      // console.log("Stomp client connected, attempting to subscribe to game topic")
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

      // Principal specific endpoint -> Gives drawn tile
      stompClient.subscribe(`/user/queue/tileDrawn`, (message) => {
        // console.log(JSON.parse(message.body));
        setDrawnTile(JSON.parse(message.body));
      })

      // Generic endpoint -> Updated game
      // stompClient.subscribe(`/topic/game/${gameId}/tileDrawn`, (message) => {
      //   console.log(JSON.parse(message.body));
      // })



      // console.log("Current Player Id: ", game?.players[game?.currentPlayerIndex])
      stompClient.publish({
        destination: `/app/game/${gameId}/start`,
        body: JSON.stringify({
          action: "start",
          gameId: gameId
        })
      })
    }


    stompClient.activate();
    clientRef.current = stompClient;

    return () => {
      stompClient.deactivate();
    }
  }, [])

  

  useEffect(() => {
    console.log("Updated Game", game);
    console.log("Drawn Tile", drawnTile);
  }, [game, drawnTile]);

  




  // ————————————————
  // 3) Tile-placement logic: rotation & highlight computation
  // ————————————————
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
        playerId: playerId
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
    <div className="relative h-screen w-screen flex flex-col bg-gray-100">
      <div className="flex-1 flex justify-center items-center overflow-auto">
        <Board
          board={game.board}
          tileSize={80}
          highlights={highlights}
          onCellClick={handlePlaceTile}
          playerActive = {(game.currentPlayerId === playerId ? true : false)}
          tileDrawn = {(drawnTile != null)}
        />
      </div>
      <div className="h-32 bg-white z-10 flex items-center justify-center border-t border-gray-300">
        {!drawnTile && (game.currentPlayerId === playerId) && (
          <button onClick = {() => {
            handleTestDraw();
            setOrientation(o => (o+270)%360)
          }}
          className = "px-4 border border-black"
          >
            Draw Tile
          </button>
        )}


        {drawnTile && (game.currentPlayerId === playerId) && (
          <>
            <button onClick={() => setOrientation(o => (o+270)%360)} className="px-4">⟲</button>
            <img
              src={`/src/assets/tiles/${drawnTile.tileCode}.png`}
              alt="Drawn"
              className="mx-4"
              style={{ transform: `rotate(${orientation}deg)`, width:80, height:80 }}
            />
            <button onClick={() => setOrientation(o => (o+90)%360)} className="px-4">⟳</button>
          </>
        )}
      </div>
    </div>
  );

}



export default GamePageBackup;


