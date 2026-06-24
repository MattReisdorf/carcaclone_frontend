import { Player } from "./LobbyInterfaces";

interface Game {
  currentPlayerId: string;
  currentPlayerIndex: number;
  gameId: string;
  gameState: GameState;
  players: Player[];
  board: Board;
}

enum GameState {
  NOT_STARTED,
  DRAWING_TILE,
  PLACING_TILE,
  PLACING_MEEPLE,
  SCORING,
  END_TURN
}

interface Tile {
  tileCode: string;
  segments: Segment[];
}

interface Segment {
  tileFeature: string;
  connects: Direction[]
}

export enum Direction {
  NORTH = "NORTH",
  EAST = "EAST",
  SOUTH = "SOUTH",
  WEST = "WEST"
}

interface Board {
  placements: Placement[]
}

interface Placement {
  x: number,
  y: number,
  tile: Tile,
  orientation: number,
}


export type { Game, GameState, Tile, Segment, Board, Placement };
