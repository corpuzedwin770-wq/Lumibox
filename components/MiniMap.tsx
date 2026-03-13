import React from 'react';
import { ShapeType } from '../utils/math';

interface MiniMapProps {
  pos: [number, number, number];
  shape: ShapeType;
  mode: 'RAINBOW' | 'HUGE';
}

const MiniMap: React.FC<MiniMapProps> = ({ pos, shape, mode }) => {
  const size = 140;
  const gridSize = 10; // 10x10 grid
  const cellSize = size / gridSize;
  
  // Colors from the image
  const colors = [
    'bg-black',
    'bg-yellow-400',
    'bg-yellow-500',
    'bg-orange-500',
    'bg-white',
    'bg-yellow-200'
  ];

  // Simple hash function to get a consistent color for a grid coordinate
  const getColor = (gx: number, gz: number) => {
    const n = Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453);
    return colors[Math.floor((n % 1) * colors.length)];
  };

  // Calculate current grid offset based on player position
  const offsetX = Math.floor(pos[0] / 2);
  const offsetZ = Math.floor(pos[2] / 2);

  const gridCells = [];
  for (let z = 0; z < gridSize; z++) {
    for (let x = 0; x < gridSize; x++) {
      const worldX = x + offsetX - gridSize / 2;
      const worldZ = z + offsetZ - gridSize / 2;
      const colorClass = getColor(worldX, worldZ);
      
      gridCells.push(
        <div 
          key={`${x}-${z}`}
          className={`${colorClass} border-[0.5px] border-black/20 shadow-inner transition-colors duration-500`}
          style={{ width: cellSize, height: cellSize }}
        />
      );
    }
  }

  return (
    <div className="bg-black/80 backdrop-blur-xl rounded-xl border-2 border-white/20 p-1 flex flex-col gap-1 pointer-events-auto shadow-2xl overflow-hidden">
      <div className="flex justify-between items-center px-2 py-0.5">
        <span className="text-[9px] font-black text-white/40 uppercase tracking-tighter italic">GRID_MAP_V1</span>
        <div className="flex gap-1 items-center">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
          <span className="text-[8px] font-mono text-white/60">LIVE</span>
        </div>
      </div>
      
      <div className="relative rounded-lg overflow-hidden border border-white/10" style={{ width: size, height: size }}>
        {/* The Stylized Grid */}
        <div className="grid grid-cols-10 w-full h-full">
          {gridCells}
        </div>

        {/* Player Marker - Centered because the grid moves around the player */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative">
            {/* Crosshair */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-[1px] bg-white/40"></div>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-[1px] bg-white/40"></div>
            
            {/* Player Dot */}
            <div className="w-3 h-3 bg-white rounded-sm shadow-[0_0_10px_white] z-10 relative border border-black/50"></div>
            
            {/* Scan Line Effect */}
            <div className="absolute -inset-4 border border-white/20 rounded-full animate-ping opacity-20"></div>
          </div>
        </div>

        {/* Overlay Vignette */}
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/40 to-transparent"></div>
      </div>

      {shape === 'TUNNEL' && (
        <div className="px-1 pb-1">
          <div className="flex justify-between text-[7px] text-white/30 font-bold mb-0.5">
            <span>SECTOR_0</span>
            <span>SECTOR_MAX</span>
          </div>
          <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden border border-white/10">
            <div 
              className="h-full bg-gradient-to-r from-yellow-400 to-orange-500 transition-all duration-300" 
              style={{ width: `${((pos[2] + 600000) / 1200000) * 100}%` }}
            ></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MiniMap;
