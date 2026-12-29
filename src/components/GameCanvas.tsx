import React, { useRef, useEffect } from 'react';
import { GameEngine, GameEngineCallbacks } from '../game/GameEngine';
import { OutfitCustomization, GameMode, MultiplayerRoom, PlayerTeam, TeamSize } from '../types/game';
import { KillEffectId } from '../constants/outfits';

interface GameCanvasProps {
  playerName: string;
  weaponId: string;
  outfit: OutfitCustomization;
  gameMode?: GameMode;
  activeRoom?: MultiplayerRoom | null;
  playerTeam?: PlayerTeam;
  teamSize?: TeamSize;
  performanceMode?: boolean;
  is3DMode?: boolean;
  isAppOwner?: boolean;
  preferredMap?: string;
  clanTag?: string;
  clanColor?: string;
  killEffect?: KillEffectId;
  weaponLevels?: Record<string, number>;
  callbacks: GameEngineCallbacks;
  onEngineReady?: (engine: GameEngine) => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  playerName,
  weaponId,
  outfit,
  gameMode = 'FFA',
  activeRoom = null,
  playerTeam = 'blue',
  teamSize = 5,
  performanceMode = false,
  is3DMode = true,
  isAppOwner = false,
  preferredMap,
  clanTag,
  clanColor,
  killEffect = 'default',
  weaponLevels,
  callbacks,
  onEngineReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeMountRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const is3DRef = useRef<boolean>(is3DMode);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Sizing
    const handleResize = () => {
      const w = Math.round(window.visualViewport?.width || window.innerWidth);
      const h = Math.round(window.visualViewport?.height || window.innerHeight);
      canvas.width = w;
      canvas.height = h;
      engineRef.current?.resize3D(w, h);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    // Focus canvas immediately
    canvas.focus();
    containerRef.current?.focus();

    // Initialize GameEngine
    const engine = new GameEngine(
      canvas,
      playerName,
      weaponId,
      outfit,
      gameMode,
      callbacks,
      activeRoom,
      playerTeam,
      teamSize,
      performanceMode,
      isAppOwner,
      preferredMap,
      clanTag,
      clanColor
    );
    engine.is3DMode = is3DRef.current;
    engine.setKillEffect(killEffect);
    if (weaponLevels) {
      engine.setWeaponLevels(weaponLevels);
    }
    if (is3DRef.current && threeMountRef.current) {
      engine.attach3DContainer(threeMountRef.current);
    }

    engineRef.current = engine;
    if (onEngineReady) {
      onEngineReady(engine);
    }
    engine.start();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      engine.cleanup();
      engineRef.current = null;
      if (onEngineReady) {
        onEngineReady(null as any);
      }
    };
  }, [gameMode, activeRoom?.roomId, teamSize]);

  useEffect(() => {
    is3DRef.current = is3DMode;
    if (engineRef.current && engineRef.current.is3DMode !== is3DMode) {
      engineRef.current.set3DMode(is3DMode, threeMountRef.current);
      if (is3DMode) {
        const w = Math.round(window.visualViewport?.width || window.innerWidth);
        const h = Math.round(window.visualViewport?.height || window.innerHeight);
        engineRef.current.resize3D(w, h);
      }
    }
  }, [is3DMode]);

  useEffect(() => {
    if (engineRef.current && playerName) {
      engineRef.current.setPlayerName(playerName);
    }
  }, [playerName]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setClanInfo(clanTag, clanColor);
    }
  }, [clanTag, clanColor]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setPerformanceMode(performanceMode);
    }
  }, [performanceMode]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setKillEffect(killEffect);
    }
  }, [killEffect]);

  useEffect(() => {
    if (engineRef.current && weaponLevels) {
      engineRef.current.setWeaponLevels(weaponLevels);
    }
  }, [weaponLevels]);

  return (
    <div
      ref={containerRef}
      onClick={() => canvasRef.current?.focus()}
      tabIndex={0}
      className="relative w-full h-full bg-slate-950 overflow-hidden cursor-crosshair select-none focus:outline-none"
    >
      {/* Dedicated WebGL Mount Container for Three.js 3D Third-Person View */}
      <div
        ref={threeMountRef}
        className={`absolute inset-0 w-full h-full pointer-events-none ${is3DMode ? 'block' : 'hidden'}`}
      />
      {/* Unified input canvas (hosts 2D minimap in 3D mode, or full 2D view when toggled) */}
      <canvas
        ref={canvasRef}
        tabIndex={0}
        className="relative z-10 block w-full h-full focus:outline-none bg-transparent touch-none"
      />
    </div>
  );
};
