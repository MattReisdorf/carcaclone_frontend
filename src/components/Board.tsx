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



// components/Board.tsx
import React, { JSX, useEffect } from 'react';
import { Board as BoardDTO, Placement as PlacementDTO } from '../interfaces/GameInterfaces';

interface BoardProps {
  board: BoardDTO;
  tileSize?: number;
  highlights?: Record<string, boolean>;
  onCellClick?: (x: number, y: number) => void;
  playerActive?: boolean;
  tileDrawn?: boolean;
}

const Board: React.FC<BoardProps> = ({
  board, tileSize = 100, highlights = {}, onCellClick, playerActive, tileDrawn
}) => {
  const placements = board.placements;

  useEffect(() => {
    console.log("Board useEffect, playerActive flag: ", playerActive)
  }, [playerActive]);

  // include both occupied and highlight coords in our bounding box
  const allCoordinates = [
    ...placements.map(p => [p.x, p.y] as const),
    ...Object.keys(highlights).map(k => k.split(',').map(Number) as [number, number])
  ];

  const xs = allCoordinates.map(([x]) => x);
  const ys = allCoordinates.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const columns = maxX - minX + 1, rows = maxY - minY + 1;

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
      const hasTile   = placement != null;
      const valid     = highlights[key];  // true | false | undefined

      cells.push(
        <div
          key={key}
          style={{
            gridColumnStart: col + 1,
            gridRowStart:    row + 1,
            width:  tileSize,
            height: tileSize,
            boxSizing: 'border-box',
            cursor: valid ? 'pointer' : undefined,

            border: (playerActive && tileDrawn) ? ((!hasTile && valid != null) ? `3px solid ${valid ? 'limegreen' : 'tomato'}` : undefined) : undefined

            // border: (!hasTile && valid != null)
            //   ? `3px solid ${valid ? 'limegreen' : 'tomato'}`
            //   : undefined
            // border: valid != null
            //   ? `${valid ? '3px solid limegreen' : 'none'}`
            //   : undefined
          }}
          onClick={() => valid && onCellClick?.(x, y)}
        >
          {placement && (
            <img
              src={`/src/assets/tiles/${placement.tile.tileCode}.png`}
              alt={placement.tile.tileCode}
              style={{
                width: '100%',
                height: '100%',
                transform: `rotate(${placement.orientation}deg)`
              }}
            />
          )}
        </div>
      );
    }
  }

  return (
    <div
      style={{
        backgroundColor: '#090e1f',
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
        gridTemplateRows:    `repeat(${rows},    ${tileSize}px)`,
        gap: '1px',
      }}
    >
      {cells}
    </div>
  );
};

export default Board;

