import { clamp, randf, hsvToRgb, projectToShape, project, Camera, ShapeType } from '../../utils/math';

const neighbors: any = {
  0: { 0: [4, 0], 1: [2, 3], 2: [5, 0], 3: [3, 1] },
  1: { 0: [4, 2], 1: [3, 3], 2: [5, 2], 3: [2, 1] },
  2: { 0: [4, 3], 1: [0, 3], 2: [5, 3], 3: [1, 1] },
  3: { 0: [4, 1], 1: [1, 3], 2: [5, 1], 3: [0, 1] },
  4: { 0: [1, 2], 1: [0, 0], 2: [2, 0], 3: [3, 0] },
  5: { 0: [2, 2], 1: [0, 2], 2: [1, 0], 3: [3, 2] },
};

export type ColorMode = 'RAINBOW' | 'FIXED' | 'GRAY' | 'THEME' | 'SUNBURST' | 'GRID';

export class SkyLayer {
  tiles: number;
  radius: number;
  intensity: number;
  hue_shift: number;
  colors: [number, number, number][][][];
  row_shift: number[];
  col_shift: number[];
  seeds: number[];
  colorMode: ColorMode;
  fixedHue: number;

  constructor(tiles = 16, radius = 1.0, intensity = 1.0, hue_shift = 0.0, colorMode: ColorMode = 'RAINBOW', fixedHue = 0) {
    this.tiles = tiles;
    this.radius = radius;
    this.intensity = intensity;
    this.hue_shift = hue_shift;
    this.colorMode = colorMode;
    this.fixedHue = fixedHue;
    this.row_shift = [0, 0, 0, 0, 0, 0];
    this.col_shift = [0, 0, 0, 0, 0, 0];
    this.seeds = Array(6).fill(0).map(() => Math.random() * 1000);
    this.colors = this.makeColors();
  }

  updateColorSettings(mode: ColorMode, hue: number) {
    if (this.colorMode !== mode || this.fixedHue !== hue) {
      this.colorMode = mode;
      this.fixedHue = hue;
      this.colors = this.makeColors();
    }
  }

  makeColors(): [number, number, number][][][] {
    const N = this.tiles;
    const faces: [number, number, number][][][] = [];

    const themeColors: [number, number, number][] = [
        [255, 255, 0],   // Yellow
        [0, 0, 0],       // Black
        [255, 165, 0],   // Orange
        [255, 255, 255]  // White
    ];

    const gridColors: [number, number, number][] = [
        [255, 255, 0],   // Bright Yellow
        [255, 255, 0],   // Bright Yellow
        [255, 255, 0],   // Bright Yellow
        [255, 255, 0],   // Bright Yellow
        [210, 210, 0],   // Darker Yellow
        [180, 180, 0],   // Olive/Gold
        [0, 0, 0],       // Black
        [0, 0, 0],       // Black
        [255, 255, 255], // White
    ];

    for (let f = 0; f < 6; f++) {
      const faceRow: [number, number, number][][] = [];
      for (let y = 0; y < N; y++) {
        const rowCols: [number, number, number][] = [];
        for (let x = 0; x < N; x++) {
          // For tunnel sides, make the Z-axis periodic
          // Faces 0,1 use x as Z-axis (u). Faces 2,3 use y as Z-axis (v).
          let effectiveX = x;
          let effectiveY = y;
          if (f === 0 || f === 1) effectiveX = x % (N - 1);
          if (f === 2 || f === 3) effectiveY = y % (N - 1);

          let r, g, b;
          if (this.colorMode === 'GRAY') {
            const val = 100 + randf(0, 100);
            r = g = b = val;
          } else if (this.colorMode === 'FIXED') {
            const h = (this.fixedHue + randf(-0.15, 0.15) + 6) % 6;
            [r, g, b] = hsvToRgb(h);
          } else if (this.colorMode === 'THEME') {
            const color = themeColors[Math.floor(Math.random() * themeColors.length)];
            [r, g, b] = color;
          } else if (this.colorMode === 'GRID') {
            const color = gridColors[Math.floor(Math.random() * gridColors.length)];
            [r, g, b] = color;
          } else if (this.colorMode === 'SUNBURST') {
            const u = -1 + 2 * (x / N);
            const v = -1 + 2 * (y / N);
            let angle = 0;
            // Calculate angle around the Z-axis for longitudinal stripes
            // Face 0: Right (x=1), Face 1: Left (x=-1), Face 2: Top (y=1), Face 3: Bottom (y=-1)
            if (f === 0) angle = Math.atan2(v, 1);
            else if (f === 1) angle = Math.atan2(v, -1);
            else if (f === 2) angle = Math.atan2(1, u);
            else if (f === 3) angle = Math.atan2(-1, u);
            else angle = Math.atan2(v, u); // Ends (f=4, 5)
            
            const normAngle = (angle + Math.PI) / (2 * Math.PI);
            const numRays = 20; // Reduced to 20 for a cleaner look with 10x10 grid (each ray ~2 tiles wide)
            const isYellow = Math.floor(normAngle * numRays) % 2 === 0;
            
            [r, g, b] = isYellow ? [255, 255, 0] : [255, 255, 255];
          } else {
            const h = (randf(0, 6) + this.hue_shift) % 6;
            [r, g, b] = hsvToRgb(h);
          }
          if (this.colorMode !== 'SUNBURST' && this.colorMode !== 'GRID' && this.colorMode !== 'THEME') {
            r = clamp(r + randf(-12, 12), 0, 255);
            g = clamp(g + randf(-12, 12), 0, 255);
            b = clamp(b + randf(-12, 12), 0, 255);
          }
          rowCols.push([r, g, b]);
        }
        faceRow.push(rowCols);
      }
      faces.push(faceRow);
    }

    // Force periodicity for tunnel sides
    for (let f = 0; f < 4; f++) {
      if (f === 0 || f === 1) {
        for (let y = 0; y < N; y++) faces[f][y][N - 1] = faces[f][y][0];
      } else {
        for (let x = 0; x < N; x++) faces[f][N - 1][x] = faces[f][0][x];
      }
    }

    const N1 = N - 1;
    for (let f = 0; f < 6; f++) {
      const n = neighbors[f];
      const [tf, te] = n[0];
      for (let x = 0; x < N; x++) {
        const srcY = te === 2 ? N1 : 0;
        const srcX = te === 0 || te === 2 ? x : (te === 3 ? 0 : N1);
        faces[f][0][x] = faces[tf][srcY][srcX];
      }
      const [rf, re] = n[1];
      for (let y = 0; y < N; y++) {
        const srcY = re === 1 || re === 3 ? y : (re === 0 ? 0 : N1);
        const srcX = re === 3 ? N1 : 0;
        faces[f][y][N1] = faces[rf][srcY][srcX];
      }
      const [bf, be] = n[2];
      for (let x = 0; x < N; x++) {
        const srcY = be === 0 ? 0 : N1;
        const srcX = be === 0 || be === 2 ? x : (be === 3 ? 0 : N1);
        faces[f][N1][x] = faces[bf][srcY][srcX];
      }
      const [lf, le] = n[3];
      for (let y = 0; y < N; y++) {
        const srcY = le === 1 || le === 3 ? y : (le === 0 ? 0 : N1);
        const srcX = le === 1 ? 0 : N1;
        faces[f][y][0] = faces[lf][srcY][srcX];
      }
    }
    return faces;
  }

  step(t: number, shape: ShapeType) {
    const base = 0.04 * this.intensity;
    if (shape === 'CUBE') {
      for (let f = 0; f < 6; f++) {
        if (Math.random() < base) {
          this.row_shift[f] = (this.row_shift[f] + (Math.random() < 0.5 ? -1 : 1) + this.tiles) % this.tiles;
        }
        if (Math.random() < base) {
          this.col_shift[f] = (this.col_shift[f] + (Math.random() < 0.5 ? -1 : 1) + this.tiles) % this.tiles;
        }
      }
    }
    if (this.colorMode === 'RAINBOW' && Math.random() < 0.005) {
      this.hue_shift = (this.hue_shift + randf(-0.01, 0.01) + 6) % 6;
      this.colors = this.makeColors();
    }
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, t: number, width: number, height: number, precision: boolean, shape: ShapeType, btsMode: boolean, zOffset: number = 0) {
    const N = this.tiles;
    const wob = 0.008 * this.intensity;
    const melt = precision ? 0.02 : 0.0;
    const cx = width / 2;
    const cy = height / 2;
    const f_dist = 780 * (width / 1280);

    const facesOrder = btsMode ? [0, 1, 2, 3, 4, 5] : [5, 1, 0, 3, 2, 4];

    const warp = (u: number, v: number, kadd: number, seed: number, ix: number, iy: number): [number, number] => {
        const k = seed + ix * 0.31 + iy * 0.71 + kadd;
        let u_out = u + wob * Math.sin(t * 2.5 + k) + wob * 0.5 * Math.sin((u + v + t) * 4.8 + k * 1.9);
        let v_out = v + wob * Math.cos(t * 2.0 + k * 0.6) + wob * 0.5 * Math.sin((u - t) * 5.2 + k * 2.6);
        if (melt) {
            u_out += (Math.random() - 0.5) * melt;
            v_out += (Math.random() - 0.5) * melt;
        }
        return [u_out, v_out];
    };

    // Layout for BTS Mode (2x3 grid)
    const btsTileSize = Math.min(width / 3.2, height / 2.2);

    for (let idx = 0; idx < facesOrder.length; idx++) {
        const face = facesOrder[idx];
        
        // For TUNNEL or OPEN_CUBE shapes, we skip the "caps" (faces 4 and 5) to make it open-ended
        if ((shape === 'TUNNEL' || shape === 'OPEN_CUBE') && (face === 4 || face === 5)) continue;
        
        const seed = this.seeds[face];
        
        for (let iy = 0; iy < N; iy++) {
            for (let ix = 0; ix < N; ix++) {
                const jx = (ix + this.col_shift[face]) % N;
                const jy = (iy + this.row_shift[face]) % N;
                let [r, g, b] = this.colors[face][jy][jx];

                if (this.colorMode !== 'SUNBURST' && this.colorMode !== 'GRID' && this.colorMode !== 'THEME') {
                    const jitter = Math.floor(30 * this.intensity);
                    r = clamp(r + randf(-jitter, jitter), 0, 255);
                    g = clamp(g + randf(-jitter, jitter), 0, 255);
                    b = clamp(b + randf(-jitter, jitter), 0, 255);
                }

                const u0 = -1 + 2 * (ix / N);
                const v0 = -1 + 2 * (iy / N);
                const u1 = -1 + 2 * ((ix + 1) / N);
                const v1 = -1 + 2 * ((iy + 1) / N);

                const isCube = shape === 'CUBE';
                const shouldWarp = isCube;
                
                const [du0, dv0] = shouldWarp ? warp(u0, v0, 0, seed, ix, iy) : [u0, v0];
                const [du1, dv0b] = shouldWarp ? warp(u1, v0, 1, seed, ix, iy) : [u1, v0];
                const [du1b, dv1] = shouldWarp ? warp(u1, v1, 2, seed, ix, iy) : [u1, v1];
                const [du0b, dv1b] = shouldWarp ? warp(u0, v1, 3, seed, ix, iy) : [u0, v1];

                let brightness = 1.0;
                if (shape === 'TUNNEL' && !btsMode) {
                    // Keep it bright as requested
                    brightness = 1.0;
                }

                const fillStyle = `rgb(${Math.floor(clamp(r * brightness, 0, 255))},${Math.floor(clamp(g * brightness, 0, 255))},${Math.floor(clamp(b * brightness, 0, 255))})`;

                if (btsMode) {
                   const fx = (idx % 3) * btsTileSize + (width - btsTileSize * 3) / 2;
                   const fy = Math.floor(idx / 3) * btsTileSize + (height - btsTileSize * 2) / 2;
                   
                   const px0 = fx + (du0 + 1) / 2 * btsTileSize;
                   const py0 = fy + (dv0 + 1) / 2 * btsTileSize;
                   const px1 = fx + (du1 + 1) / 2 * btsTileSize;
                   const py1 = fy + (dv0b + 1) / 2 * btsTileSize;
                   const px2 = fx + (du1b + 1) / 2 * btsTileSize;
                   const py2 = fy + (dv1 + 1) / 2 * btsTileSize;
                   const px3 = fx + (du0b + 1) / 2 * btsTileSize;
                   const py3 = fy + (dv1b + 1) / 2 * btsTileSize;

                   ctx.fillStyle = fillStyle;
                   ctx.beginPath();
                   ctx.moveTo(px0, py0);
                   ctx.lineTo(px1, py1);
                   ctx.lineTo(px2, py2);
                   ctx.lineTo(px3, py3);
                   ctx.closePath();
                   ctx.fill();
                } else {
                    const p0 = projectToShape(this.radius, face, du0, dv0, shape);
                    const p1 = projectToShape(this.radius, face, du1, dv0b, shape);
                    const p2 = projectToShape(this.radius, face, du1b, dv1, shape);
                    const p3 = projectToShape(this.radius, face, du0b, dv1b, shape);

                    // Apply zOffset
                    p0[2] += zOffset;
                    p1[2] += zOffset;
                    p2[2] += zOffset;
                    p3[2] += zOffset;

                    const pp0 = project(cam.apply(p0), cx, cy, f_dist);
                    const pp1 = project(cam.apply(p1), cx, cy, f_dist);
                    const pp2 = project(cam.apply(p2), cx, cy, f_dist);
                    const pp3 = project(cam.apply(p3), cx, cy, f_dist);

                    ctx.fillStyle = fillStyle;
                    ctx.beginPath();
                    ctx.moveTo(pp0[0], pp0[1]);
                    ctx.lineTo(pp1[0], pp1[1]);
                    ctx.lineTo(pp2[0], pp2[1]);
                    ctx.lineTo(pp3[0], pp3[1]);
                    ctx.closePath();
                    ctx.fill();
                }
            }
        }
    }
  }
}