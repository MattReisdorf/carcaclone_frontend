// // components/Board.tsx
// import React from 'react';
// import { Board as BoardDTO, Placement as PlacementDTO } from '../interfaces/GameInterfaces';

// interface BoardProps {
//   board: BoardDTO;
//   tileSize?: number;
//   highlights?: Record<string, boolean>;
//   onCellClick?: (x: number, y: number) => void;
// }

// const Board: React.FC<BoardProps> = ({
//   board, tileSize = 100, highlights = {}, onCellClick
// }) => {
//   const placements = board.placements;
//   const allCoordinates = [
//     ...placements.map(placement => [placement.x, placement.y] as const), 
//     ...Object.keys(highlights).map(key=>key.split(',').map(Number) as [number,number])
//   ]

//   const xs = allCoordinates.map(([x])=>x), ys = allCoordinates.map(([,y])=>y);
//   const minX = Math.min(...xs), maxX = Math.max(...xs);
//   const minY = Math.min(...ys), maxY = Math.max(...ys);
//   const columns = maxX-minX+1, rows = maxY-minY+1;

//   // build a lookup for placed tiles
//   const tileMap = new Map(placements.map(p=>[`${p.x},${p.y}`, p.tile]));

//   // render every cell in the bounding box
//   const cells = [];
//   for (let row=0; row<rows; row++) {
//     for (let col=0; col<columns; col++) {
//       const x = minX + col;
//       const y = maxY - row;            // flip y for CSS grid
//       const key = `${x},${y}`;
//       const tile = tileMap.get(key);
//       const valid = highlights[key];   // boolean or undefined

//       cells.push(
//         <div
//           key={key}
//           style={{
//             gridColumnStart: col+1,
//             gridRowStart:    row+1,
//             width:  tileSize,
//             height: tileSize,
//             boxSizing: 'border-box',
//             cursor: valid ? 'pointer' : 'default',
//             border: valid != null
//               ? `3px solid ${valid ? 'limegreen' : 'tomato'}`
//               : undefined
//           }}
//           onClick={() => valid && onCellClick?.(x,y)}
//         >
//           {tile && (
//             <img
//               src={`/src/assets/tiles/${tile.tileCode}.png`}
//               alt={tile.tileCode}
//               style={{ width:'100%', height:'100%' }}
//             />
//           )}
//         </div>
//       );
//     }
//   }


//   return (
//     <div
//       style={{
//         display: 'grid',
//         gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
//         gridTemplateRows:    `repeat(${rows},    ${tileSize}px)`,
//         gap: '2px',
//       }}
//     >
//       {cells}
//     </div>
//   );

// }






// // const Board: React.FC<BoardProps> = ({ board, tileSize = 100 }) => {

  
// //   const placements = board.placements as PlacementDTO[];

// //   // compute bounds
// //   const xs = placements.map(p => p.x);
// //   const ys = placements.map(p => p.y);
// //   const minX = Math.min(...xs);
// //   const maxX = Math.max(...xs);
// //   const minY = Math.min(...ys);
// //   const maxY = Math.max(...ys);

// //   const columns = maxX - minX + 1;
// //   const rows    = maxY - minY + 1;

// //   return (
// //     <div
// //       style={{
// //         display: 'grid',
// //         gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
// //         gridTemplateRows:    `repeat(${rows},    ${tileSize}px)`,
// //         gap: '2px',
// //       }}
// //     >
// //       {placements.map(p => {
// //         const gridColumn = p.x - minX + 1;
// //         const gridRow    = maxY - p.y + 1;
// //         const src        = `/src/assets/tiles/${p.tile.tileCode}.png`;

// //         return (
// //           <div
// //             key={`${p.x},${p.y}`}
// //             style={{
// //               gridColumnStart: gridColumn,
// //               gridRowStart:    gridRow,
// //               width:  tileSize,
// //               height: tileSize,
// //             }}
// //           >
// //             <img
// //               src={src}
// //               alt={p.tile.tileCode}
// //               style={{ width: '100%', height: '100%' }}
// //             />
// //           </div>
// //         );
// //       })}
// //     </div>
// //   );
// // };

// export default Board;



import React, { JSX, useRef, useState } from "react";
import {
  Board as BoardDTO,
  Placement as PlacementDTO,
} from "../interfaces/GameInterfaces";

interface BoardProps {
  board: BoardDTO;
  tileSize?: number;
  highlights?: Record<string, boolean>;
  onCellClick?: (x: number, y: number) => void;
  playerActive?: boolean;
  tileDrawn?: boolean;
}

const Board: React.FC<BoardProps> = ({
  board,
  tileSize = 100,
  highlights = {},
  onCellClick,
  playerActive,
  tileDrawn,
}) => {
  const placements = board.placements;
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const minScale = 0.6;
  const maxScale = 1.8;

  // include both occupied and highlight coords in our bounding box
  const allCoordinates = [
    ...placements.map(p => [p.x, p.y] as const),
    ...Object.keys(highlights).map(k => k.split(',').map(Number) as [number, number])
  ];

  const xs = allCoordinates.map(([x]) => x);
  const ys = allCoordinates.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const columns = maxX - minX + 1;
  const rows = maxY - minY + 1;

  // map "x,y" → full PlacementDTO (so we get tile + orientation)
  const placementMap = new Map<string, PlacementDTO>(
    placements.map(p => [`${p.x},${p.y}`, p])
  );

  const cells: JSX.Element[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = minX + col;
      const y = maxY - row;    // flip Y for grid row
      const key = `${x},${y}`;

      const placement = placementMap.get(key);
      const hasTile = placement != null;
      const valid = highlights[key];
      const canPlaceHere = Boolean(playerActive && tileDrawn && !hasTile && valid);

      cells.push(
        <div
          key={key}
          style={{
            gridColumnStart: col + 1,
            gridRowStart: row + 1,
            width: tileSize,
            height: tileSize,
            boxSizing: "border-box",
            cursor: canPlaceHere ? "pointer" : undefined,
            border:
              playerActive && tileDrawn && !hasTile && valid != null
                ? `3px solid ${valid ? "limegreen" : "tomato"}`
                : undefined,
          }}
          onPointerDown={(event) => {
            if (canPlaceHere) {
              event.stopPropagation();
            }
          }}
          onClick={() => {
            if (suppressClickRef.current) {
              return;
            }
            if (canPlaceHere) {
              onCellClick?.(x, y);
            }
          }}
        >
          {placement && (
            <img
              src={`/src/assets/tiles/${placement.tile.tileCode}.png`}
              alt={placement.tile.tileCode}
              draggable={false}
              style={{
                width: "100%",
                height: "100%",
                transform: `rotate(${placement.orientation}deg)`,
                pointerEvents: "none",
                userSelect: "none",
              }}
            />
          )}
        </div>
      );
    }
  }

  const updateScale = (delta: number) => {
    setScale((current) =>
      Math.max(minScale, Math.min(maxScale, Number((current + delta).toFixed(2)))),
    );
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-xl bg-mirage-800"
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        dragStateRef.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          moved: false,
        };
        suppressClickRef.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const dragState = dragStateRef.current;
        if (!dragState || dragState.pointerId !== event.pointerId) {
          return;
        }

        const deltaX = event.clientX - dragState.x;
        const deltaY = event.clientY - dragState.y;

        if (!dragState.moved && Math.hypot(deltaX, deltaY) > 4) {
          dragState.moved = true;
          suppressClickRef.current = true;
        }

        if (dragState.moved) {
          setPan((current) => ({
            x: current.x + deltaX,
            y: current.y + deltaY,
          }));
        }

        dragState.x = event.clientX;
        dragState.y = event.clientY;
      }}
      onPointerUp={(event) => {
        const dragState = dragStateRef.current;
        if (!dragState || dragState.pointerId !== event.pointerId) {
          return;
        }
        event.currentTarget.releasePointerCapture(event.pointerId);
        dragStateRef.current = null;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }}
      onPointerCancel={(event) => {
        const dragState = dragStateRef.current;
        if (!dragState || dragState.pointerId !== event.pointerId) {
          return;
        }
        event.currentTarget.releasePointerCapture(event.pointerId);
        dragStateRef.current = null;
        suppressClickRef.current = false;
      }}
      onWheel={(event) => {
        event.preventDefault();
        updateScale(event.deltaY < 0 ? 0.1 : -0.1);
      }}
      style={{
        touchAction: "none",
        cursor: dragStateRef.current ? "grabbing" : "grab",
      }}
    >
      <div className="absolute top-3 left-3 z-10 flex gap-2">
        <button
          type="button"
          className="bg-mirage-600 border-mirage-300 text-alabaster-500 h-9 w-9 rounded-md border text-lg"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => updateScale(0.1)}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="bg-mirage-600 border-mirage-300 text-alabaster-500 h-9 w-9 rounded-md border text-lg"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => updateScale(-0.1)}
          aria-label="Zoom out"
        >
          -
        </button>
        <button
          type="button"
          className="bg-mirage-600 border-mirage-300 text-alabaster-500 rounded-md border px-3 text-sm"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => {
            setScale(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          Reset
        </button>
      </div>

      <div
        className="absolute top-1/2 left-1/2"
        style={{
          transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`,
        }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "center center",
          }}
        >
          <div
            style={{
              backgroundColor: "#090e1f",
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
              gridTemplateRows: `repeat(${rows}, ${tileSize}px)`,
              gap: "1px",
            }}
          >
            {cells}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Board;
