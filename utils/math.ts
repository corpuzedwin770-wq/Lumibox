export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const randf = (a: number, b: number) => Math.random() * (b - a) + a;

export const hsvToRgb = (h: number): [number, number, number] => {
  const c = 255;
  const x = Math.floor(255 * (1 - Math.abs((h % 2) - 1)));
  if (0 <= h && h < 1) return [c, x, 0];
  if (1 <= h && h < 2) return [x, c, 0];
  if (2 <= h && h < 3) return [0, c, x];
  if (3 <= h && h < 4) return [0, x, c];
  if (4 <= h && h < 5) return [x, 0, c];
  return [c, 0, x];
};

export type ShapeType = 'SPHERE' | 'CUBE' | 'CYLINDER' | 'TORUS' | 'TUNNEL' | 'OPEN_CUBE';

export const projectToShape = (radius: number, f: number, u: number, v: number, shape: ShapeType): [number, number, number] => {
  let x = 0, y = 0, z = 0;
  const s = 1.0;
  
  // Standard Cube Face coordinates
  if (f === 0) { x = s; y = v; z = -u; }
  else if (f === 1) { x = -s; y = v; z = u; }
  else if (f === 2) { x = u; y = s; z = -v; }
  else if (f === 3) { x = u; y = -s; z = v; }
  else if (f === 4) { x = u; y = v; z = s; }
  else { x = -u; y = v; z = -s; } // f === 5

  if (shape === 'CUBE') {
    return [radius * x, radius * y, radius * z];
  }

  if (shape === 'OPEN_CUBE' || shape === 'TUNNEL') {
    // Circular tunnel along Z
    const L_xy = Math.sqrt(x * x + y * y) || 1.0;
    return [radius * x / L_xy, radius * y / L_xy, z * 20.0];
  }

  if (shape === 'SPHERE') {
    const L = Math.sqrt(x * x + y * y + z * z) || 1.0;
    return [radius * x / L, radius * y / L, radius * z / L];
  }

  if (shape === 'CYLINDER') {
    const L_xz = Math.sqrt(x * x + z * z) || 1.0;
    return [radius * x / L_xz, radius * y, radius * z / L_xz];
  }

  if (shape === 'TORUS') {
    // Treat (u, v) and face index as a way to generate toroidal coordinates
    // This is a stylistic mapping rather than a strict UV unwrap
    const tubeRadius = radius * 0.4;
    const ringRadius = radius * 0.8;
    
    // Convert face + u/v into two angles
    const angle1 = (f / 3) * Math.PI + (u * Math.PI / 2);
    const angle2 = (v * Math.PI);
    
    const currR = ringRadius + tubeRadius * Math.cos(angle2);
    return [
      currR * Math.cos(angle1),
      tubeRadius * Math.sin(angle2),
      currR * Math.sin(angle1)
    ];
  }

  return [x, y, z];
};

export const project = (v: [number, number, number], cx: number, cy: number, f: number): [number, number] => {
  let [x, y, z] = v;
  z = z + 3.2;
  if (z <= 0.1) z = 0.1;
  const s = f / z;
  return [cx + x * s, cy - y * s];
};

export class Camera {
  yaw = 0.0;
  pitch = 0.0;
  pos: [number, number, number] = [0.0, 0.0, 0.0];
  speed = 1.0;

  constructor(initialPos?: [number, number, number]) {
    if (initialPos) {
      this.pos = [...initialPos];
    }
  }

  forwardFlat(): [number, number, number] {
    return [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
  }

  right(): [number, number, number] {
    return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)];
  }

  apply(v: [number, number, number]): [number, number, number] {
    let x = v[0] - this.pos[0];
    let y = v[1] - this.pos[1];
    let z = v[2] - this.pos[2];

    const cy = Math.cos(-this.yaw);
    const sy = Math.sin(-this.yaw);
    const x_new = cy * x - sy * z;
    const z_new = sy * x + cy * z;
    x = x_new;
    z = z_new;

    const cp = Math.cos(-this.pitch);
    const sp = Math.sin(-this.pitch);
    const y_new = cp * y - sp * z;
    const z_new_2 = sp * y + cp * z;
    y = y_new;
    z = z_new_2;

    return [x, y, z];
  }
}