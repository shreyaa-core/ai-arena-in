import { memo, useEffect, useRef, useState } from "react";
import { ArrowDown, Crosshair, Eye, Footprints, PersonStanding, ChevronUp, Zap } from "lucide-react";

/**
 * Detects whether on-screen touch navigation should be visible given user preference ("auto" | "on" | "off").
 */
export function useIsTouchEnabled(preference = "auto") {
  const [detectedTouch, setDetectedTouch] = useState(() => {
    if (typeof window === "undefined") return false;
    return Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onFirstTouch = () => setDetectedTouch(true);
    window.addEventListener("touchstart", onFirstTouch, { passive: true, once: true });
    return () => window.removeEventListener("touchstart", onFirstTouch);
  }, []);

  if (preference === "on") return true;
  if (preference === "off") return false;
  return detectedTouch;
}

/**
 * Authentic PUBG Mobile translucent 360° analog thumbstick with sprint-lock
 * indicator and minimal frosted glass thumb knob (zero per-frame React re-renders).
 */
export const TouchMoveJoystick = memo(function TouchMoveJoystick({
  onMove,
  className = "h-[112px] w-[112px] sm:h-[126px] sm:w-[126px]",
}) {
  const padRef = useRef(null);
  const knobRef = useRef(null);
  const activePointerRef = useRef(null);
  const [active, setActive] = useState(false);
  const [sprintingEdge, setSprintingEdge] = useState(false);

  const updateStick = (clientX, clientY) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxRadius = Math.max(24, rect.width * 0.37);
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    const strafe = +(dx / maxRadius).toFixed(3);
    const fwd = +(-dy / maxRadius).toFixed(3);
    const mag = Math.hypot(strafe, fwd);
    setSprintingEdge((prev) => {
      const next = mag > 0.78;
      return prev === next ? prev : next;
    });
    onMove?.(strafe, fwd);
  };

  const resetStick = () => {
    activePointerRef.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
    setActive(false);
    setSprintingEdge(false);
    onMove?.(0, 0);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    activePointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    resetStick();
  };

  return (
    <div className="relative flex flex-col items-center">
      {/* Classic PUBG Mobile Sprint-Lock Pill above joystick */}
      <div
        className={`pointer-events-none mb-2 flex h-7 items-center gap-1 rounded-full border px-2 transition-all duration-150 ${
          sprintingEdge
            ? "scale-105 border-[#F2A900] bg-[#F2A900]/25 text-[#FDE047] shadow-[0_0_14px_rgba(242,169,0,0.45)]"
            : active
              ? "border-white/30 bg-black/25 text-white/75"
              : "border-white/15 bg-black/15 text-white/40"
        }`}
      >
        <Zap className="h-3 w-3" />
        <span className="font-mono text-[9px] font-bold uppercase tracking-wider">
          {sprintingEdge ? "Sprint" : "Lock"}
        </span>
      </div>

      {/* Outer Translucent Frosted Ring */}
      <div
        ref={padRef}
        data-touch-control="true"
        role="group"
        aria-label="Touch Move Joystick"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onMouseDown={(e) => e.stopPropagation()}
        className={`touch-none select-none relative flex items-center justify-center rounded-full border backdrop-blur-[3px] transition-all duration-150 ${className} ${
          sprintingEdge
            ? "border-[#F2A900]/80 bg-black/28 shadow-[0_0_24px_rgba(242,169,0,0.22)]"
            : active
              ? "border-white/45 bg-black/24 shadow-[0_0_18px_rgba(255,255,255,0.12)]"
              : "border-white/25 bg-black/18"
        }`}
      >
        {/* Subtle inner guide ring */}
        <div
          className={`pointer-events-none absolute inset-[22%] rounded-full border transition-colors ${
            sprintingEdge ? "border-[#F2A900]/35" : "border-white/12"
          }`}
        />

        {/* Minimal cardinal notches (PUBG style) */}
        <span className="pointer-events-none absolute top-2 h-1.5 w-1.5 rounded-full bg-white/45" />
        <span className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-white/30" />
        <span className="pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full bg-white/30" />
        <span className="pointer-events-none absolute right-2 h-1.5 w-1.5 rounded-full bg-white/30" />

        {/* Directional inner arc ticks */}
        <ChevronUp className="pointer-events-none absolute top-[11%] h-3 w-3 text-white/35" />

        {/* Floating Frosted Thumb Knob */}
        <div
          ref={knobRef}
          className={`pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.38)] backdrop-blur-sm transition-colors sm:h-12 sm:w-12 ${
            sprintingEdge
              ? "border-[#FDE047]/90 bg-[#F2A900]/45"
              : active
                ? "border-white/85 bg-white/28"
                : "border-white/55 bg-white/16"
          }`}
        >
          <span
            className={`h-3.5 w-3.5 rounded-full border ${
              sprintingEdge ? "border-[#FFFBEB] bg-[#FDE047]/80" : "border-white/60 bg-white/25"
            }`}
          />
        </div>
      </div>
    </div>
  );
});

/**
 * Circular translucent PUBG Mobile-style action button.
 */
const PubgCircleButton = memo(function PubgCircleButton({
  active = false,
  accent = "default",
  size = "md",
  label,
  icon: Icon,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
}) {
  const sizeCls =
    size === "lg"
      ? "h-16 w-16 sm:h-[72px] sm:w-[72px]"
      : size === "sm"
        ? "h-11 w-11 sm:h-12 sm:w-12"
        : "h-12 w-12 sm:h-[52px] sm:w-[52px]";

  const toneCls =
    accent === "fire"
      ? "border-[#F2A900]/85 bg-[#F2A900]/22 text-[#FEF08A] shadow-[0_0_20px_rgba(242,169,0,0.28)] active:bg-[#F2A900]/45"
      : active
        ? "border-[#F2A900]/85 bg-[#F2A900]/28 text-[#FEF08A] shadow-[0_0_14px_rgba(242,169,0,0.25)]"
        : "border-white/30 bg-black/26 text-white/90 active:bg-white/20";

  return (
    <button
      type="button"
      data-touch-control="true"
      aria-label={label}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`touch-none select-none flex flex-col items-center justify-center rounded-full border backdrop-blur-[3px] transition-all duration-100 active:scale-95 ${sizeCls} ${toneCls}`}
    >
      {Icon && <Icon className={size === "lg" ? "h-6 w-6" : "h-4 w-4"} />}
      <span className="mt-0.5 font-mono text-[8px] font-bold uppercase leading-none tracking-wide opacity-90">
        {label}
      </span>
    </button>
  );
});

/**
 * Translucent PUBG Mobile camera aim pad allowing one-thumb look rotation without pointer lock.
 */
export const TouchLookPad = memo(function TouchLookPad({ onLookDelta }) {
  const pointerIdRef = useRef(null);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
      onLookDelta?.(dx * 1.45, dy * 1.35);
    }
  };

  const handlePointerUp = (e) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    pointerIdRef.current = null;
    setDragging(false);
  };

  return (
    <div
      data-touch-control="true"
      role="region"
      aria-label="Touch Camera Look Pad"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onMouseDown={(e) => e.stopPropagation()}
      className={`touch-none select-none flex h-16 w-24 flex-col items-center justify-center rounded-full border backdrop-blur-[3px] transition-colors sm:h-20 sm:w-28 [@media(max-height:480px)]:h-14 [@media(max-height:480px)]:w-24 ${
        dragging
          ? "border-[#F2A900]/70 bg-[#F2A900]/16 text-[#FEF08A]"
          : "border-white/25 bg-black/18 text-white/75"
      }`}
    >
      <Crosshair className="mb-0.5 h-4 w-4 opacity-90" />
      <span className="font-mono text-[9px] font-bold uppercase tracking-wider">Drag Aim</span>
    </div>
  );
});

/**
 * Complete PUBG Mobile-style on-screen navigation & combat pad for live 3D matches.
 */
export const TouchMatchOverlay = memo(function TouchMatchOverlay({
  crouching = false,
  onTouchMove,
  onTouchLook,
  onTouchJump,
  onTouchCrouch,
  onTouchShoot,
}) {
  return (
    <div
      data-testid="touch-match-controls"
      data-touch-control="true"
      className="pointer-events-none fixed inset-0 z-30"
    >
      {/* Left Hand: PUBG translucent analog thumbstick cleanly above Health/Shield */}
      <div className="pointer-events-auto fixed bottom-24 left-3 flex items-end sm:bottom-32 sm:left-5 [@media(max-height:480px)]:bottom-[84px] [@media(max-height:480px)]:left-3">
        <TouchMoveJoystick
          onMove={onTouchMove}
          className="h-24 w-24 sm:h-[122px] sm:w-[122px] [@media(max-height:480px)]:!h-24 [@media(max-height:480px)]:!w-24"
        />
      </div>

      {/* Right Hand: Translucent Aim Pad + Curved PUBG Action Cluster (Jump / Crouch / Fire) */}
      <div className="pointer-events-auto fixed bottom-[268px] right-3 flex flex-col items-end gap-2 sm:bottom-[282px] sm:right-5 [@media(max-height:480px)]:bottom-3 [@media(max-height:480px)]:right-60">
        <TouchLookPad onLookDelta={onTouchLook} />
        <div className="flex items-end gap-2" role="group" aria-label="Touch Navigation Actions">
          <PubgCircleButton
            size="md"
            active={crouching}
            label={crouching ? "Stand" : "Crouch"}
            icon={crouching ? PersonStanding : ArrowDown}
            onClick={(e) => {
              e.stopPropagation();
              onTouchCrouch?.();
            }}
          />
          <PubgCircleButton
            size="md"
            label="Jump"
            icon={ChevronUp}
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchJump?.();
            }}
          />
          <PubgCircleButton
            size="lg"
            accent="fire"
            label="Fire"
            icon={Crosshair}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              onTouchShoot?.(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              e.currentTarget.releasePointerCapture?.(e.pointerId);
              onTouchShoot?.(false);
            }}
            onPointerCancel={() => onTouchShoot?.(false)}
          />
        </div>
      </div>
    </div>
  );
});

/**
 * PUBG Mobile-style translucent touch controls positioned cleanly in the open
 * bottom center courtyard of the 3D lobby (never overlapping Game Modes or Loadout).
 */
export const TouchLobbyOverlay = memo(function TouchLobbyOverlay({
  sprinting = false,
  crouching = false,
  onMove,
  onToggleRun,
  onJump,
  onToggleCrouch,
  onInspectGun,
}) {
  return (
    <div
      data-testid="touch-lobby-controls"
      data-touch-control="true"
      className="pointer-events-none fixed bottom-12 left-1/2 z-20 flex w-full max-w-[540px] -translate-x-1/2 items-end justify-between px-4 sm:bottom-14 sm:max-w-[520px] sm:px-6 [@media(max-height:480px)]:bottom-9"
    >
      {/* Left Thumbstick in open center-left courtyard */}
      <div className="pointer-events-auto">
        <TouchMoveJoystick
          onMove={onMove}
          className="h-[104px] w-[104px] sm:h-[116px] sm:w-[116px]"
        />
      </div>

      {/* Right Action Arc: PUBG circular frosted glass buttons */}
      <div className="pointer-events-auto grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-2.5">
        <PubgCircleButton
          size="md"
          active={sprinting}
          label={sprinting ? "Run: ON" : "Run"}
          icon={Footprints}
          onClick={onToggleRun}
        />
        <PubgCircleButton
          size="md"
          active={crouching}
          label="Crouch"
          icon={ArrowDown}
          onClick={onToggleCrouch}
        />
        <PubgCircleButton
          size="md"
          label="Jump"
          icon={ChevronUp}
          onClick={onJump}
        />
        <PubgCircleButton
          size="md"
          label="Gun"
          icon={Eye}
          onClick={onInspectGun}
        />
      </div>
    </div>
  );
});
