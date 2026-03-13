import React, { useState, useEffect, useRef } from 'react';
import RainbowCanvas, { RainbowCanvasHandle } from './components/RainbowCanvas';
import Joystick from './components/Joystick';
import MiniMap from './components/MiniMap';
import { SoundEngine } from './utils/SoundEngine';
import { ColorMode } from './components/engine/SkyLayer';
import { ShapeType } from './utils/math';

export type ResolutionType = 'SCREEN' | '720P' | '1080P' | '4K';

const App: React.FC = () => {
  const [joystickData, setJoystickData] = useState({ x: 0, y: 0 });
  const [verticalMove, setVerticalMove] = useState(0); // -1 for down, 1 for up, 0 for none
  const [fps, setFps] = useState(0);
  const [pos, setPos] = useState<[number, number, number]>([0, 0, 0]);
  const [mode, setMode] = useState<'RAINBOW' | 'HUGE'>('HUGE');
  const [precision, setPrecision] = useState(false);
  const [invertPitch, setInvertPitch] = useState(false);
  const [ambience, setAmbience] = useState(true);
  const [showInner, setShowInner] = useState(true);
  const [showHelp, setShowHelp] = useState(true);
  
  const [colorMode, setColorMode] = useState<ColorMode>('THEME');
  const [fixedHue, setFixedHue] = useState(0); 
  const [shape, setShape] = useState<ShapeType>('CUBE');
  const [btsMode, setBtsMode] = useState(false);
  const [resolution, setResolution] = useState<ResolutionType>('SCREEN');
  const [fastMode, setFastMode] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState(1.0);
  const [showSpeedSlider, setShowSpeedSlider] = useState(false);
  const [verticalFlySpeed, setVerticalFlySpeed] = useState(10.0);
  const [isVerticalFlying, setIsVerticalFlying] = useState(false);
  const [showVerticalFlySlider, setShowVerticalFlySlider] = useState(false);
  const [isCrashed, setIsCrashed] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const recordingStartTimeRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const canvasHandleRef = useRef<RainbowCanvasHandle>(null);

  const soundEngineRef = useRef<SoundEngine | null>(null);

  useEffect(() => {
    if (!soundEngineRef.current) {
      soundEngineRef.current = new SoundEngine();
    }
    if (ambience) {
      soundEngineRef.current.start();
      if (shape === 'TUNNEL') {
        soundEngineRef.current.setTunnelMode(true);
      }
    } else {
      soundEngineRef.current.stop();
    }
  }, [ambience]);

  useEffect(() => {
    if (!isRecording) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (Date.now() - recordingStartTimeRef.current < 500) return;
      if (e.key === 'Escape') {
        stopRecording();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isRecording]);

  useEffect(() => {
    if (shape === 'TUNNEL') {
      setColorMode('SUNBURST');
      soundEngineRef.current?.setTunnelMode(true);
      // Teleport to the very beginning of the 1.2M stud tunnel
      canvasHandleRef.current?.teleport([0, 0, -599999]);
    } else {
      setColorMode('THEME');
      soundEngineRef.current?.setTunnelMode(false);
    }
  }, [shape]);

  const cycleColorMode = () => {
    if (shape === 'TUNNEL') return;
    const modes: ColorMode[] = ['THEME', 'GRID', 'RAINBOW', 'FIXED', 'GRAY', 'SUNBURST'];
    const nextIndex = (modes.indexOf(colorMode) + 1) % modes.length;
    setColorMode(modes[nextIndex]);
  };

  const cycleShape = () => {
    const shapes: ShapeType[] = ['SPHERE', 'CUBE', 'CYLINDER', 'TORUS', 'TUNNEL'];
    const nextIndex = (shapes.indexOf(shape) + 1) % shapes.length;
    setShape(shapes[nextIndex]);
  };

  const cycleResolution = () => {
    const resOptions: ResolutionType[] = ['SCREEN', '720P', '1080P', '4K'];
    const nextIndex = (resOptions.indexOf(resolution) + 1) % resOptions.length;
    setResolution(resOptions[nextIndex]);
  };

  const startRecording = () => {
    const canvas = canvasHandleRef.current?.getCanvas();
    if (!canvas) return;

    recordedChunksRef.current = [];
    const stream = canvas.captureStream(60);
    
    const mimeType = MediaRecorder.isTypeSupported('video/mp4') 
      ? 'video/mp4' 
      : 'video/webm;codecs=vp9';
    
    const recorder = new MediaRecorder(stream, { 
      mimeType,
      videoBitsPerSecond: resolution === '4K' ? 50000000 : 15000000 
    });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(recordedChunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colorbox-${resolution}-${Date.now()}.${extension}`;
      a.click();
      URL.revokeObjectURL(url);
    };

    recorder.start();
    mediaRecorderRef.current = recorder;
    recordingStartTimeRef.current = Date.now();
    setIsRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const handleInteraction = () => {
    soundEngineRef.current?.resume();
  };

  if (isCrashed) {
    return (
      <div className="w-full h-screen bg-blue-700 text-white flex flex-col items-center justify-center p-10 font-mono select-none">
        <div className="max-w-2xl">
          <h1 className="text-6xl font-bold mb-8">:(</h1>
          <p className="text-2xl mb-4">Your app ran into a problem and needs to restart. We're just collecting some error info, and then we'll restart for you.</p>
          <div className="bg-white/10 px-4 py-2 rounded mb-4 inline-block">
            <span className="text-yellow-400 font-bold">FPS: </span>
            <span className="font-mono">{fps}</span>
          </div>
          <p className="text-xl mb-8">0% complete</p>
          <div className="text-sm opacity-80">
            <p>For more information about this issue and possible fixes, visit https://colorbox.crash</p>
            <p className="mt-4">If you call a support person, give them this info:</p>
            <p>Stop code: CRITICAL_CUBE_COLLISION</p>
          </div>
          <button 
            onClick={() => {
                setIsCrashed(false);
                window.location.reload();
            }}
            className="mt-12 px-8 py-3 bg-white text-blue-700 font-bold rounded hover:bg-blue-100 transition-colors"
          >
            REBOOT SYSTEM
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="relative w-full h-screen overflow-hidden bg-black text-white font-mono select-none"
      onClick={handleInteraction}
      onPointerDown={handleInteraction}
    >
      <RainbowCanvas 
        ref={canvasHandleRef}
        joystickMove={joystickData} 
        verticalMove={verticalMove}
        onFpsUpdate={(f) => setFps(Math.round(f))}
        mode={mode}
        precision={precision}
        invertPitch={invertPitch}
        showInner={showInner}
        colorMode={colorMode}
        fixedHue={fixedHue}
        shape={shape}
        btsMode={btsMode}
        isRecording={isRecording}
        resolution={resolution}
        fastMode={fastMode}
        walkSpeed={walkSpeed}
        verticalFlySpeed={isVerticalFlying ? verticalFlySpeed : 0}
        onPositionUpdate={setPos}
        onCrash={() => {
          setIsCrashed(true);
          setFps(0);
        }}
      />

      <div className="absolute top-0 left-0 w-full p-4 pointer-events-none flex flex-col gap-2 z-10">
        <div className="flex items-center gap-4">
           <h1 className="text-xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-orange-500 to-white drop-shadow-md">
            COLORBOX
          </h1>
          <div className="bg-black/40 backdrop-blur-md px-3 py-1 rounded text-sm text-green-400 border border-green-500/30">
            FPS: {fps}
          </div>
          <div className="bg-black/40 backdrop-blur-md px-3 py-1 rounded text-[10px] font-mono text-white/80 border border-white/10 flex gap-3">
            <div className="flex gap-1"><span className="text-white/40">X:</span>{pos[0].toFixed(1)}</div>
            <div className="flex gap-1"><span className="text-white/40">Y:</span>{pos[1].toFixed(1)}</div>
            <div className="flex gap-1"><span className="text-white/40">Z:</span>{pos[2].toFixed(1)}</div>
          </div>
          {isRecording && (
            <div className="flex items-center gap-2 bg-red-600/80 px-2 py-1 rounded text-xs animate-pulse font-bold">
               <div className="w-2 h-2 rounded-full bg-white"></div> REC ({resolution})
            </div>
          )}
        </div>
        
        {showHelp && !isRecording && (
             <div className="bg-black/60 backdrop-blur-md p-3 rounded-lg border border-white/10 max-w-md text-xs sm:text-sm text-gray-300 pointer-events-auto transition-opacity">
             <p className="mb-1"><strong className="text-white">Controls:</strong></p>
             <ul className="list-disc list-inside space-y-1">
               <li><span className="text-yellow-400">Left Stick</span>: Move in 3D</li>
               <li><span className="text-yellow-400">Drag Canvas</span>: Look Around</li>
               <li><span className="text-yellow-400">Record</span>: UI stays visible but isn't on the video.</li>
             </ul>
             <button onClick={() => setShowHelp(false)} className="mt-2 w-full py-1 bg-white/10 hover:bg-white/20 rounded text-center">
                Dismiss
             </button>
           </div>
        )}
      </div>

      <div className="absolute top-4 right-4 flex flex-col gap-2 pointer-events-auto items-end z-10">
        <div className="flex gap-2">
          <button 
            onClick={() => setBtsMode(!btsMode)}
            className={`px-3 py-1 rounded border text-xs font-bold transition-all ${btsMode ? 'bg-yellow-600 border-yellow-400 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
          >
            BTS: {btsMode ? 'ON' : 'OFF'}
          </button>
          
          <div className="flex">
            <button 
              onClick={() => setFastMode(!fastMode)}
              className={`px-3 py-1 rounded-l border-y border-l text-xs font-bold transition-all ${fastMode ? 'bg-red-600 border-red-400 text-white shadow-[0_0_10px_rgba(220,38,38,0.5)]' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
            >
              FAST: {fastMode ? 'ON' : 'OFF'}
            </button>
            <button 
              onClick={() => setShowSpeedSlider(!showSpeedSlider)}
              className={`px-2 py-1 rounded-r border text-xs font-bold transition-all ${showSpeedSlider ? 'bg-red-500 border-red-300 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
            >
              {showSpeedSlider ? 'v' : '^'}
            </button>
          </div>
          
          {showSpeedSlider && (
            <div className="flex flex-col items-center bg-black/60 backdrop-blur-md p-2 rounded border border-white/20 w-48 gap-1 mt-1">
              <div className="flex justify-between w-full text-[10px] text-white/80">
                <span>WALKSPEED</span>
                <span className="font-mono">{walkSpeed.toFixed(1)}</span>
              </div>
              <input 
                type="range" min="-100" max="100" step="0.1" value={walkSpeed} 
                onChange={(e) => setWalkSpeed(parseFloat(e.target.value))}
                className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-white/20"
              />
              <div className="flex justify-between w-full text-[8px] text-white/40">
                <span>-100</span>
                <span>0</span>
                <span>100</span>
              </div>
              <button 
                onClick={() => setWalkSpeed(1.0)}
                className="text-[8px] mt-1 hover:text-white text-white/60 underline"
              >
                RESET
              </button>
            </div>
          )}

          <div className="flex mt-1">
            <button 
              onClick={() => setIsVerticalFlying(!isVerticalFlying)}
              className={`px-3 py-1 rounded-l border-y border-l text-xs font-bold transition-all ${isVerticalFlying ? 'bg-blue-600 border-blue-400 text-white shadow-[0_0_10px_rgba(37,99,235,0.5)]' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
            >
              FLY: {isVerticalFlying ? 'ON' : 'OFF'}
            </button>
            <button 
              onClick={() => setShowVerticalFlySlider(!showVerticalFlySlider)}
              className={`px-2 py-1 rounded-r border text-xs font-bold transition-all ${showVerticalFlySlider ? 'bg-blue-500 border-blue-300 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
            >
              {showVerticalFlySlider ? 'v' : '^'}
            </button>
          </div>

          {showVerticalFlySlider && (
            <div className="flex flex-col items-center bg-black/60 backdrop-blur-md p-2 rounded border border-white/20 w-48 gap-1 mt-1">
              <div className="flex justify-between w-full text-[10px] text-white/80">
                <span>FLY SPEED</span>
                <span className="font-mono">{verticalFlySpeed.toFixed(1)}</span>
              </div>
              <input 
                type="range" min="-600" max="600" step="1" value={verticalFlySpeed} 
                onChange={(e) => setVerticalFlySpeed(parseFloat(e.target.value))}
                className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-white/20"
              />
              <div className="flex justify-between w-full text-[8px] text-white/40">
                <span>-600</span>
                <span>0</span>
                <span>600</span>
              </div>
              <button 
                onClick={() => setVerticalFlySpeed(10.0)}
                className="text-[8px] mt-1 hover:text-white text-white/60 underline"
              >
                RESET
              </button>
            </div>
          )}
          
          <button 
            onClick={isRecording ? stopRecording : startRecording}
            className={`px-3 py-1 rounded border text-xs font-bold transition-all ${isRecording ? 'bg-red-600 border-red-400 text-white animate-pulse' : 'bg-black/40 border-white/20 hover:bg-red-600/40'}`}
          >
            {isRecording ? 'STOP RECORDING' : 'RECORD VIDEO'}
          </button>
        </div>

        <div className="h-px w-full bg-white/10 my-1" />

        <button 
          onClick={cycleResolution}
          disabled={isRecording}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${isRecording ? 'opacity-30' : 'bg-emerald-600 border-emerald-400 text-white'}`}
        >
          QUALITY: {resolution}
        </button>

         <button 
          onClick={cycleShape}
          disabled={btsMode}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${btsMode ? 'opacity-30' : 'bg-indigo-600 border-indigo-400 text-white'}`}
        >
          SHAPE: {shape}
        </button>

         <button 
          onClick={() => setMode(prev => prev === 'RAINBOW' ? 'HUGE' : 'RAINBOW')}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${mode === 'HUGE' ? 'bg-purple-600 border-purple-400 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
        >
          SIZE: {mode}
        </button>
        
        <button 
          onClick={cycleColorMode}
          disabled={shape === 'TUNNEL'}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${
            shape === 'TUNNEL' ? 'opacity-50 cursor-not-allowed bg-yellow-600 border-yellow-400 text-white' :
            colorMode === 'GRID' ? 'bg-yellow-600 border-yellow-400 text-white' :
            colorMode === 'THEME' ? 'bg-yellow-600 border-yellow-400 text-white' :
            colorMode === 'RAINBOW' ? 'bg-pink-600 border-pink-400' : 
            colorMode === 'FIXED' ? 'bg-orange-600 border-orange-400' : 
            'bg-gray-600 border-gray-400'
          }`}
        >
          COLORS: {colorMode}
        </button>

        {colorMode === 'FIXED' && (
          <div className="flex flex-col items-center bg-black/40 p-2 rounded border border-white/10 w-full gap-1">
             <span className="text-[10px] text-white/60">HUE ADJUST</span>
             <input 
              type="range" min="0" max="6" step="0.01" value={fixedHue} 
              onChange={(e) => setFixedHue(parseFloat(e.target.value))}
              className="w-full h-2 rounded-lg appearance-none cursor-pointer"
              style={{ background: 'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)' }}
             />
          </div>
        )}

        <button 
          onClick={() => setShowInner(!showInner)}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${showInner ? 'bg-blue-800 border-blue-400 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
        >
          INNER: {showInner ? 'ON' : 'OFF'}
        </button>
        
        <button 
          onClick={() => setAmbience(!ambience)}
          className={`px-3 py-1 rounded border text-xs font-bold transition-all ${ambience ? 'bg-teal-600 border-teal-400 text-white shadow-[0_0_10px_rgba(45,212,191,0.5)]' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}
        >
          AMBIENCE: {ambience ? 'ON' : 'OFF'}
        </button>

        <div className="flex gap-2">
           <button onClick={() => setInvertPitch(!invertPitch)} className={`px-3 py-1 rounded border text-xs font-bold transition-all ${invertPitch ? 'bg-orange-600 border-orange-400 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}>
            INV Y
          </button>
           <button onClick={() => setPrecision(!precision)} className={`px-3 py-1 rounded border text-xs font-bold transition-all ${precision ? 'bg-blue-600 border-blue-400 text-white' : 'bg-black/40 border-white/20 hover:bg-white/10'}`}>
            PRECISION
          </button>
        </div>
      </div>

      {!btsMode && (
        <>
          <div className="absolute bottom-8 left-8 pointer-events-auto z-50 touch-none flex flex-col gap-4">
            {!isRecording && (
              <MiniMap pos={pos} shape={shape} mode={mode} />
            )}
            <Joystick 
              size={140} 
              baseColor="rgba(255, 255, 255, 0.15)" 
              stickColor="rgba(255, 255, 255, 0.5)" 
              onMove={(x, y) => setJoystickData({ x, y })} 
            />
          </div>

          <div className="absolute bottom-8 right-8 flex flex-col gap-4 pointer-events-auto z-50 select-none">
            <button 
              onPointerDown={() => setVerticalMove(1)}
              onPointerUp={() => setVerticalMove(0)}
              onPointerLeave={() => setVerticalMove(0)}
              className="w-16 h-16 bg-white/10 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center active:bg-white/30 transition-colors"
              title="Move Up"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="m18 15-6-6-6 6"/>
              </svg>
            </button>
            <button 
              onPointerDown={() => setVerticalMove(-1)}
              onPointerUp={() => setVerticalMove(0)}
              onPointerLeave={() => setVerticalMove(0)}
              className="w-16 h-16 bg-white/10 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center active:bg-white/30 transition-colors"
              title="Move Down"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6"/>
              </svg>
            </button>
          </div>
        </>
      )}
      
      <div className="absolute bottom-4 w-full text-center text-white/20 text-xs pointer-events-none px-4 z-10">
        {isRecording ? `RECORDING IN ${resolution}: UI is excluded from the file.` : (btsMode ? "BTS View active: Inspecting the raw coordinate warping." : "Use left stick to move, right screen to look.")}
      </div>
    </div>
  );
};

export default App;