import React, { useEffect, useRef, useCallback, useImperativeHandle, useState } from 'react';
import { Camera, ShapeType, project } from '../utils/math';
import { SkyLayer, ColorMode } from './engine/SkyLayer';
import { ResolutionType } from '../App';

export interface RainbowCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  teleport: (pos: [number, number, number]) => void;
}

interface RainbowCanvasProps {
  joystickMove: { x: number, y: number };
  verticalMove: number;
  onFpsUpdate: (fps: number) => void;
  mode: 'RAINBOW' | 'HUGE';
  precision: boolean;
  invertPitch: boolean;
  showInner: boolean;
  colorMode: ColorMode;
  fixedHue: number;
  shape: ShapeType;
  btsMode: boolean;
  isRecording: boolean;
  resolution: ResolutionType;
  fastMode: boolean;
  walkSpeed: number;
  verticalFlySpeed: number;
  onPositionUpdate: (pos: [number, number, number]) => void;
  onCrash: () => void;
  ref?: React.Ref<RainbowCanvasHandle>;
}

const RainbowCanvas: React.FC<RainbowCanvasProps> = ({ 
  joystickMove, 
  verticalMove,
  onFpsUpdate, 
  mode,
  precision,
  invertPitch,
  showInner,
  colorMode,
  fixedHue,
  shape,
  btsMode,
  isRecording,
  resolution,
  fastMode,
  walkSpeed,
  verticalFlySpeed,
  onPositionUpdate,
  onCrash,
  ref
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const previousTimeRef = useRef<number>(0);
  
  const [hasEnteredHeart, setHasEnteredHeart] = useState(false);
  const lastRollTime = useRef(0);

  // Audio state for heartbeat
  const audioCtxRef = useRef<AudioContext | null>(null);
  const heartbeatIntervalRef = useRef<number | null>(null);

  const playCrashSound = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;

    // Noise for the crash
    const bufferSize = ctx.sampleRate * 0.4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(800, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(40, now + 0.4);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + 0.4);

    // Low frequency thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
    oscGain.gain.setValueAtTime(0.6, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }, []);

  useEffect(() => {
    if (hasEnteredHeart) {
      // Start heartbeat
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const ctx = audioCtxRef.current;
      
      const playHeartbeat = () => {
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        const now = ctx.currentTime;
        
        // Lub (First thump)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(60, now);
        osc1.frequency.exponentialRampToValueAtTime(30, now + 0.1);
        gain1.gain.setValueAtTime(0, now);
        gain1.gain.linearRampToValueAtTime(0.4, now + 0.02);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.2);

        // Dub (Second thump)
        const now2 = now + 0.35;
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(50, now2);
        osc2.frequency.exponentialRampToValueAtTime(25, now2 + 0.15);
        gain2.gain.setValueAtTime(0, now2);
        gain2.gain.linearRampToValueAtTime(0.3, now2 + 0.02);
        gain2.gain.exponentialRampToValueAtTime(0.001, now2 + 0.25);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now2);
        osc2.stop(now2 + 0.25);
      };

      // Initial beat
      playHeartbeat();
      heartbeatIntervalRef.current = window.setInterval(playHeartbeat, 1400);
    } else {
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
    }

    return () => {
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }
    };
  }, [hasEnteredHeart]);

  const camRef = useRef(new Camera([0, 0, -50]));
  const layersRef = useRef<SkyLayer[]>([]);
  const crashersRef = useRef<{x: number, y: number, z: number}[]>([]);
  
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointerPosRef = useRef<{x: number, y: number} | null>(null);
  const fpsHistoryRef = useRef<number[]>([]);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    teleport: (pos: [number, number, number]) => {
      camRef.current.pos = [...pos];
    }
  }));

  const initLayers = useCallback((currentMode: 'RAINBOW' | 'HUGE', cMode: ColorMode, fHue: number) => {
    const baseRadii = [1.4, 6.0];
    const baseTiles = [10, 10]; // Set to 10x10 as requested
    
    const newLayers = baseRadii.map((radius, i) => {
      let t = baseTiles[i];
      let r = radius;
      if (currentMode === 'HUGE') {
        r = radius * 12.0;
        t = 10; // Keep 10x10 even in HUGE mode
      }
      return new SkyLayer(t, r, 1.0 - i * 0.2, i * 0.9, cMode, fHue);
    });
    layersRef.current = newLayers;
  }, []);

  useEffect(() => {
    initLayers(mode, colorMode, fixedHue);
    
    // Initialize crashers based on mode and shape
    const newCrashers = [];
    if (shape !== 'TUNNEL') {
      const count = mode === 'HUGE' ? 40 : 20;
      const outerRadius = mode === 'HUGE' ? 72.0 : 6.0;
      
      for (let i = 0; i < count; i++) {
          newCrashers.push({
              x: (Math.random() - 0.5) * outerRadius * 1.8,
              y: (Math.random() - 0.5) * outerRadius * 1.8,
              z: camRef.current.pos[2] + (Math.random() * 60) - 30
          });
      }
    }
    crashersRef.current = newCrashers;
  }, [initLayers, mode, shape]);

  useEffect(() => {
    if (layersRef.current.length > 0) {
      layersRef.current.forEach(l => l.updateColorSettings(colorMode, fixedHue));
    }
  }, [colorMode, fixedHue]);

  useEffect(() => {
    if (shape !== 'TUNNEL') {
      camRef.current.pos = [0, 0, -50];
    }
  }, [shape]);

  useEffect(() => {
    camRef.current.speed = fastMode ? (walkSpeed * 5.0) : walkSpeed;
  }, [fastMode, walkSpeed]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (btsMode) return;
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (btsMode) return;
    if (activePointerIdRef.current !== e.pointerId || !lastPointerPosRef.current) return;
    const dx = e.clientX - lastPointerPosRef.current.x;
    const dy = e.clientY - lastPointerPosRef.current.y;
    const cam = camRef.current;
    cam.yaw += dx * 0.005;
    const pitchDir = invertPitch ? 1 : -1;
    cam.pitch = Math.max(-1.2, Math.min(1.2, cam.pitch + dy * 0.005 * pitchDir));
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activePointerIdRef.current === e.pointerId) {
      activePointerIdRef.current = null;
      lastPointerPosRef.current = null;
    }
  };

  const animate = (time: number) => {
    if (previousTimeRef.current === undefined) {
      previousTimeRef.current = time;
    }
    const dt = (time - previousTimeRef.current) / 1000;
    previousTimeRef.current = time;

    if (dt > 0) {
        const fps = 1 / dt;
        fpsHistoryRef.current.push(fps);
        if (fpsHistoryRef.current.length > 30) fpsHistoryRef.current.shift();
        if (fpsHistoryRef.current.length % 10 === 0) {
            const avg = fpsHistoryRef.current.reduce((a,b)=>a+b,0) / fpsHistoryRef.current.length;
            onFpsUpdate(avg);
        }
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const cam = camRef.current;

    if (canvas && ctx) {
        let targetWidth = window.innerWidth;
        let targetHeight = window.innerHeight;

        if (resolution === '720P') {
          targetWidth = 1280; targetHeight = 720;
        } else if (resolution === '1080P') {
          targetWidth = 1920; targetHeight = 1080;
        } else if (resolution === '4K') {
          targetWidth = 3840; targetHeight = 2160;
        } else {
          // Screen with device pixel ratio
          const dpr = window.devicePixelRatio || 1;
          targetWidth = window.innerWidth * dpr;
          targetHeight = window.innerHeight * dpr;
        }

        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
        }

        const moveSpeed = cam.speed * dt * 5.0;
        const [fx, _, fz] = cam.forwardFlat();
        const [rx, __, rz] = cam.right();
        const jx = joystickMove.x;
        const jy = -joystickMove.y;

        if (!btsMode) {
          cam.pos[0] += (fx * jy + rx * jx) * moveSpeed;
          cam.pos[1] += (verticalMove * moveSpeed) + (verticalFlySpeed * dt);
          cam.pos[2] += (fz * jy + rz * jx) * moveSpeed;

          onPositionUpdate([...cam.pos]);

          // Infinite Tunnel Logic removed - now finite
          if (shape === 'TUNNEL') {
            const TUNNEL_TOTAL_LENGTH = 1200000.0;
            if (Math.abs(cam.pos[2]) > TUNNEL_TOTAL_LENGTH / 2) {
              playCrashSound();
              onCrash();
              return;
            }
          }

          // Collision Detection and Respawn logic
          const outerRadius = mode === 'HUGE' ? 72.0 : 6.0;
          const targetCount = mode === 'HUGE' ? 40 : 20;

          // Filter out crashers that are outside the box or far behind
          if (shape === 'TUNNEL') {
            crashersRef.current = [];
          } else {
            crashersRef.current = crashersRef.current.filter(crasher => {
              // Check if outside box bounds
              let isOutside = false;
              if (shape === 'CUBE') {
                isOutside = Math.abs(crasher.x) > outerRadius || Math.abs(crasher.y) > outerRadius || Math.abs(crasher.z) > outerRadius;
              } else if (shape === 'SPHERE') {
                const d = Math.sqrt(crasher.x*crasher.x + crasher.y*crasher.y + crasher.z*crasher.z);
                isOutside = d > outerRadius;
              } else if (shape === 'OPEN_CUBE') {
                const d_xy = Math.sqrt(crasher.x*crasher.x + crasher.y*crasher.y);
                isOutside = d_xy > outerRadius;
              }

              if (isOutside) return false;

              // Remove if far behind (non-tunnel mode)
              const dz = cam.pos[2] - crasher.z;
              if (dz > 30) return false;

              return true;
            });
          }

          // Maintain population by scattering new ones inside the box
          if (shape !== 'TUNNEL') {
            while (crashersRef.current.length < targetCount) {
              const spawnRange = outerRadius * 0.9;
              let newC = { x: 0, y: 0, z: 0 };
              
              if (shape === 'OPEN_CUBE') {
                newC = {
                  x: (Math.random() - 0.5) * spawnRange * 2,
                  y: (Math.random() - 0.5) * spawnRange * 2,
                  z: cam.pos[2] - 30 - Math.random() * 20
                };
              } else if (shape === 'CUBE') {
                newC = {
                  x: (Math.random() - 0.5) * spawnRange * 2,
                  y: (Math.random() - 0.5) * spawnRange * 2,
                  z: (Math.random() - 0.5) * spawnRange * 2
                };
              } else {
                // Random point in sphere
                const phi = Math.random() * Math.PI * 2;
                const theta = Math.acos(2 * Math.random() - 1);
                const r = Math.random() * spawnRange;
                newC = {
                  x: r * Math.sin(theta) * Math.cos(phi),
                  y: r * Math.sin(theta) * Math.sin(phi),
                  z: r * Math.cos(theta)
                };
              }
              crashersRef.current.push(newC);
            }
          }

          for (const crasher of crashersRef.current) {
            if (hasEnteredHeart) break; // No collision inside heart
            let dx = cam.pos[0] - crasher.x;
            let dy = cam.pos[1] - crasher.y;
            let dz = cam.pos[2] - crasher.z;
            
            if (shape === 'TUNNEL') {
              // No wrapping needed for finite tunnel
            } 

            const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
            // Hitbox check
            if (dist < 0.9) {
                playCrashSound();
                onCrash();
                return; 
            }
          }
        }
        
        layersRef.current.forEach(layer => layer.step(time / 1000, shape));

        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = layersRef.current.length - 1; i >= 0; i--) {
            if (hasEnteredHeart) continue; // Delete the box if in the heart
            if (i === 0 && !showInner) continue;
            if (shape === 'TUNNEL' && i === 1) continue;
            
            let drawShape = shape;
            if (shape === 'TUNNEL') {
              drawShape = (i === 0) ? 'TUNNEL' : 'OPEN_CUBE';
              
              // Draw segments around the camera for the finite tunnel
              const segmentSize = 40.0;
              const TUNNEL_TOTAL_LENGTH = 1200000.0;
              const currentSegmentIndex = Math.round(cam.pos[2] / segmentSize);
              
              // Draw 10 segments ahead and 2 behind for performance and visibility
              for (let s = -2; s <= 10; s++) {
                const offset = (currentSegmentIndex + s) * segmentSize;
                if (Math.abs(offset) <= TUNNEL_TOTAL_LENGTH / 2) {
                  layersRef.current[i].draw(ctx, cam, time / 1000, canvas.width, canvas.height, precision, drawShape, btsMode, offset);
                }
              }
            } else {
              layersRef.current[i].draw(ctx, cam, time / 1000, canvas.width, canvas.height, precision, drawShape, btsMode);
            }
        }

        // Draw 3D Heart (Crystal) at Center
        const heartPos: [number, number, number] = [0, 0, 0];
        const relHeartCenter = cam.apply(heartPos);
        
        if (relHeartCenter[2] > 0.1 && relHeartCenter[2] < 500) {
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            const f_dist = 780 * (canvas.width / 1280);
            
            // Heartbeat scale
            const beat = 1.0 + Math.pow(Math.sin(time * Math.PI * 1.5), 4) * 0.3;
            // If inside, make it a giant room
            const baseScale = (hasEnteredHeart ? 100.0 : 4.0) * beat;
            
            // 3D Crystal Vertices (Octahedron-like)
            const rawVertices: [number, number, number][] = [
                [0, 1.2, 0],    // 0: Top
                [1, 0, 1],      // 1: Mid FR
                [-1, 0, 1],     // 2: Mid FL
                [-1, 0, -1],    // 3: Mid BL
                [1, 0, -1],     // 4: Mid BR
                [0, -1.2, 0]    // 5: Bottom
            ];

            // Rotation (slower if inside)
            const rotY = time * (hasEnteredHeart ? 0.2 : 0.8);
            const cosY = Math.cos(rotY);
            const sinY = Math.sin(rotY);

            const projectedPoints: [number, number][] = rawVertices.map(v => {
                // Rotate
                const rx = v[0] * cosY - v[2] * sinY;
                const rz = v[0] * sinY + v[2] * cosY;
                const ry = v[1];
                
                // Scale and Position
                const worldPos: [number, number, number] = [
                    rx * baseScale,
                    ry * baseScale,
                    rz * baseScale
                ];
                
                const rel = cam.apply(worldPos);
                return project(rel, cx, cy, f_dist);
            });

            const faces = [
                [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], // Top pyramid
                [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]  // Bottom pyramid
            ];

            ctx.save();
            if (hasEnteredHeart) {
                ctx.shadowBlur = 0;
                ctx.shadowColor = 'transparent';
            } else {
                ctx.shadowBlur = 30 * beat;
                ctx.shadowColor = '#FFFF00';
            }
            ctx.lineWidth = hasEnteredHeart ? 4 : 2;

            faces.forEach((face, i) => {
                const p1 = projectedPoints[face[0]];
                const p2 = projectedPoints[face[1]];
                const p3 = projectedPoints[face[2]];

                // Backface culling logic
                const area = (p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0]);
                
                // If inside, we want to see the INSIDE of the faces (inverted culling)
                const shouldDraw = hasEnteredHeart ? area < 0 : area > 0;

                if (shouldDraw) {
                    ctx.beginPath();
                    ctx.moveTo(p1[0], p1[1]);
                    ctx.lineTo(p2[0], p2[1]);
                    ctx.lineTo(p3[0], p3[1]);
                    ctx.closePath();
                    
                    // Shading based on face index
                    const shade = 0.6 + (i % 4) * 0.1;
                    const alpha = hasEnteredHeart ? 1.0 : 0.9;
                    ctx.fillStyle = hasEnteredHeart ? '#FFFF00' : `rgba(255, 255, ${Math.floor(200 * shade)}, ${alpha})`;
                    ctx.fill();
                    
                    ctx.strokeStyle = hasEnteredHeart ? 'rgba(255, 255, 0, 0.8)' : 'rgba(255, 255, 255, 0.5)';
                    ctx.stroke();
                }
            });

            ctx.restore();
        }

        // --- THE CORE ---
        // A glowing, pulsating sphere at the exact center [0, 0, 0]
        const drawCore = () => {
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            const f_dist = 780 * (canvas.width / 1280);
            
            const relCore = cam.apply([0, 0, 0]);
            if (relCore[2] > 0.1) {
                const pp = project(relCore, cx, cy, f_dist);
                const coreSize = (f_dist / relCore[2]) * (hasEnteredHeart ? 20.0 : 1.5);
                const pulse = Math.sin(time * 3) * 0.2 + 1.0;
                const finalSize = coreSize * pulse;

                ctx.save();
                
                // Outer glow
                const glow = ctx.createRadialGradient(pp[0], pp[1], 0, pp[0], pp[1], finalSize * 2);
                glow.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
                glow.addColorStop(0.2, 'rgba(255, 255, 0, 0.4)');
                glow.addColorStop(1, 'rgba(255, 255, 0, 0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(pp[0], pp[1], finalSize * 2, 0, Math.PI * 2);
                ctx.fill();

                // Inner core
                ctx.shadowBlur = 20 * pulse;
                ctx.shadowColor = '#FFFFFF';
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.arc(pp[0], pp[1], finalSize * 0.5, 0, Math.PI * 2);
                ctx.fill();

                // Orbiting rings
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
                ctx.lineWidth = 2;
                for (let i = 0; i < 3; i++) {
                    ctx.beginPath();
                    const rx = finalSize * (1.5 + i * 0.5);
                    const ry = finalSize * (0.5 + i * 0.2);
                    ctx.ellipse(pp[0], pp[1], rx, ry, time * (i + 1), 0, Math.PI * 2);
                    ctx.stroke();
                }

                ctx.restore();
            }
        };

        if (!btsMode) {
            drawCore();
        }

        // Yellow Walls (Inner Chamber)
        if (hasEnteredHeart) {
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            const f_dist = 780 * (canvas.width / 1280);
            const wallSize = 120.0;
            
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = '#FFFF00';
            ctx.lineWidth = 2;

            const sub = 6; // 6x6 grid of points = 5x5 quads per face
            const step = (wallSize * 2) / (sub - 1);


            const renderFace = (axis: 'x' | 'y' | 'z', fixedVal: number) => {
                for (let i = 0; i < sub - 1; i++) {
                    for (let j = 0; j < sub - 1; j++) {
                        const a = -wallSize + i * step;
                        const b = -wallSize + j * step;
                        const na = a + step;
                        const nb = b + step;

                        let pts: [number, number, number][];
                        if (axis === 'z') {
                            pts = [[a, b, fixedVal], [na, b, fixedVal], [na, nb, fixedVal], [a, nb, fixedVal]];
                        } else if (axis === 'x') {
                            pts = [[fixedVal, a, b], [fixedVal, na, b], [fixedVal, na, nb], [fixedVal, a, nb]];
                        } else {
                            pts = [[a, fixedVal, b], [na, fixedVal, b], [na, fixedVal, nb], [a, fixedVal, nb]];
                        }

                        const rels = pts.map(p => cam.apply(p));
                        // Only skip if ALL points are behind. 
                        // If some are behind, we'll use a "safe" projection to avoid crashes/huge lines
                        if (rels.every(r => r[2] <= 0.1)) continue;

                        const projs = rels.map(r => {
                            const z = Math.max(0.1, r[2]);
                            const scale = f_dist / z;
                            return [cx + r[0] * scale, cy + r[1] * scale];
                        });

                        ctx.beginPath();
                        ctx.moveTo(projs[0][0], projs[0][1]);
                        ctx.lineTo(projs[1][0], projs[1][1]);
                        ctx.lineTo(projs[2][0], projs[2][1]);
                        ctx.lineTo(projs[3][0], projs[3][1]);
                        ctx.closePath();

                        ctx.fillStyle = '#FFFF00';
                        ctx.fill();
                        ctx.stroke();

                        // Grid lines
                        ctx.beginPath();
                        ctx.moveTo(projs[0][0], projs[0][1]); ctx.lineTo(projs[2][0], projs[2][1]);
                        ctx.strokeStyle = 'rgba(255, 255, 0, 0.2)';
                        ctx.stroke();
                        ctx.strokeStyle = '#FFFF00';
                    }
                }
            };

            renderFace('z', -wallSize); // Back
            renderFace('z', wallSize);  // Front
            renderFace('x', -wallSize); // Left
            renderFace('x', wallSize);  // Right
            renderFace('y', -wallSize); // Bottom
            renderFace('y', wallSize);  // Top
            
            ctx.restore();
        }

        // Heart Collision Check (50% chance to crash, 50% chance to get in)
        const distToHeart = Math.sqrt(cam.pos[0]*cam.pos[0] + cam.pos[1]*cam.pos[1] + cam.pos[2]*cam.pos[2]);
        
        // Get Out Logic
        if (hasEnteredHeart && distToHeart > 125.0) {
            setHasEnteredHeart(false);
            lastRollTime.current = Date.now(); // Prevent immediate re-entry roll
        }

        if (distToHeart < 5.0 && !hasEnteredHeart) {
            if (Date.now() - lastRollTime.current > 2000) {
                lastRollTime.current = Date.now();
                if (Math.random() < 0.5) {
                    playCrashSound();
                    onCrash();
                    return;
                } else {
                    setHasEnteredHeart(true);
                    // Teleport slightly inside
                    cam.pos = [0, 0, 0];
                }
            }
        }

        // Draw Crashers
        if (!btsMode && !hasEnteredHeart) {
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            const f_dist = 780 * (canvas.width / 1280);

            const drawCrasher = (c: {x: number, y: number, z: number}, zOffset: number = 0) => {
                const p: [number, number, number] = [c.x, c.y, c.z + zOffset];
                const rel = cam.apply(p);
                if (rel[2] > 0.1 && rel[2] < 100) {
                    const pp = project(rel, cx, cy, f_dist);
                    const size = (f_dist / rel[2]) * 0.25; // Slightly larger
                    
                    // Glitchy creature appearance
                    const glitchX = (Math.random() - 0.5) * size * 0.2;
                    const glitchY = (Math.random() - 0.5) * size * 0.2;
                    
                    ctx.fillStyle = Math.random() < 0.1 ? 'white' : '#FFFF00';
                    
                    // Body
                    ctx.fillRect(pp[0] - size/2 + glitchX, pp[1] - size/2 + glitchY, size, size);
                    
                    // Glitchy limbs/appendages
                    ctx.strokeStyle = '#FFFF00';
                    ctx.lineWidth = size * 0.1;
                    for (let j = 0; j < 4; j++) {
                        const angle = (j / 4) * Math.PI * 2 + (time * 5);
                        const lx = Math.cos(angle) * size * 0.8;
                        const ly = Math.sin(angle) * size * 0.8;
                        const limbGlitch = (Math.random() - 0.5) * size * 0.5;
                        
                        ctx.beginPath();
                        ctx.moveTo(pp[0] + glitchX, pp[1] + glitchY);
                        ctx.lineTo(pp[0] + lx + limbGlitch, pp[1] + ly + limbGlitch);
                        ctx.stroke();
                    }
                    
                    // Static/Aura
                    if (Math.random() < 0.4) {
                        ctx.strokeStyle = Math.random() < 0.5 ? '#FFFF00' : 'white';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(pp[0] - size + glitchX, pp[1] - size + glitchY, size*2, size*2);
                    }
                }
            };

            for (const crasher of crashersRef.current) {
                drawCrasher(crasher, 0);
            }
        }

        // Tunnel Entrance Visuals (Screen Space)
        if (shape === 'TUNNEL' && !btsMode) {
          // Removed vignette and glow to match the flat sunburst image style
        }

        if (btsMode && !isRecording) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.font = `${Math.round(canvas.width / 80)}px monospace`;
          ctx.textAlign = 'center';
          ctx.fillText("BTS VIEW: UNFOLDED TEXTURE MAP (6 FACES)", canvas.width / 2, canvas.height * 0.05);
        }
    }

    requestRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, [joystickMove, verticalMove, precision, invertPitch, showInner, shape, btsMode, isRecording, resolution]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute top-0 left-0 w-full h-full touch-none ${btsMode ? 'cursor-default' : 'cursor-move'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ imageRendering: 'auto' }}
    />
  );
};

export default RainbowCanvas;