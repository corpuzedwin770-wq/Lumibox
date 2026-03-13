import React, { useEffect, useRef, useState } from 'react';

interface JoystickProps {
  size?: number;
  baseColor?: string;
  stickColor?: string;
  onMove: (x: number, y: number) => void;
}

const Joystick: React.FC<JoystickProps> = ({
  size = 100,
  baseColor = 'rgba(255, 255, 255, 0.2)',
  stickColor = 'rgba(255, 255, 255, 0.8)',
  onMove,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const touchId = useRef<number | null>(null);

  // Center coordinate of the stick relative to base
  const radius = size / 2;
  const maxDist = radius * 0.5; // Stick can move 50% of radius

  const handleStart = (clientX: number, clientY: number) => {
    setIsDragging(true);
    updatePosition(clientX, clientY);
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging) return;
    updatePosition(clientX, clientY);
  };

  const handleEnd = () => {
    setIsDragging(false);
    setPosition({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updatePosition = (clientX: number, clientY: number) => {
    if (!wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const centerX = rect.left + radius;
    const centerY = rect.top + radius;

    let dx = clientX - centerX;
    let dy = clientY - centerY;

    const dist = Math.sqrt(dx * dx + dy * dy);
    
    // Normalize if out of bounds
    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }

    setPosition({ x: dx, y: dy });

    // Emit normalized values (-1 to 1)
    onMove(dx / maxDist, dy / maxDist);
  };

  // Mouse events
  const onMouseDown = (e: React.MouseEvent) => {
    handleStart(e.clientX, e.clientY);
  };

  // Touch events
  const onTouchStart = (e: React.TouchEvent) => {
    e.preventDefault(); // Prevent scrolling
    const touch = e.changedTouches[0];
    touchId.current = touch.identifier;
    handleStart(touch.clientX, touch.clientY);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    e.preventDefault();
    if (!isDragging) return;
    const touches = Array.from(e.changedTouches) as React.Touch[];
    const touch = touches.find((t) => t.identifier === touchId.current);
    if (touch) {
      handleMove(touch.clientX, touch.clientY);
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const touches = Array.from(e.changedTouches) as React.Touch[];
    const touch = touches.find((t) => t.identifier === touchId.current);
    if (touch) {
      handleEnd();
      touchId.current = null;
    }
  };

  const onTouchCancel = (e: React.TouchEvent) => {
     const touches = Array.from(e.changedTouches) as React.Touch[];
     const touch = touches.find((t) => t.identifier === touchId.current);
     if (touch) {
       handleEnd();
       touchId.current = null;
     }
  };

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (isDragging) handleMove(e.clientX, e.clientY);
    };
    const handleWindowMouseUp = () => {
      if (isDragging) handleEnd();
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [isDragging]);

  return (
    <div
      ref={wrapperRef}
      className="relative rounded-full backdrop-blur-sm select-none touch-none"
      style={{
        width: size,
        height: size,
        backgroundColor: baseColor,
      }}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
      <div
        className="absolute rounded-full shadow-lg pointer-events-none"
        style={{
          width: size * 0.4,
          height: size * 0.4,
          backgroundColor: stickColor,
          top: '50%',
          left: '50%',
          marginTop: -size * 0.2,
          marginLeft: -size * 0.2,
          transform: `translate(${position.x}px, ${position.y}px)`,
          transition: isDragging ? 'none' : 'transform 0.1s ease-out',
        }}
      />
    </div>
  );
};

export default Joystick;