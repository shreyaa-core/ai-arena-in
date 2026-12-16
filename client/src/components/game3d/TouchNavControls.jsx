import { memo, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Move, ShieldAlert } from "lucide-react";

/**
 * Detects whether on-screen touch navigation should be visible given user preference ("auto" | "on" | "off").
 */
export function useIsTouchEnabled(preference = "auto") {
  const [detectedTouch, setDetectedTouch] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      (navigator.maxTouchPoints || 0) > 0 ||
      Boolean(window.matchMedia?.("(pointer: coarse)")?.matches)
    );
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
 * Smooth 360-degree analog virtual thumbstick + tap arrows (zero per-frame React re-renders).
 */
export const TouchMoveJoystick = memo(function TouchMoveJoystick({ onMove, className = "h-24 w-24 sm:h-[122px] sm:w-[122px]" }) {
  const padRef = useRef(null);
  const knobRef = useRef(null);
  const activePointerRef = useRef(null);
  const [active, setActive] = useState(false);
  const [sprintingEdge, setSprintingEdge] = useState(false);

  const updateStick = (clientX, clientY) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxRadius = Math.max(24, rect.width * 0.36);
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
      className={`touch-none select-none relative flex items-center justify-center rounded-full border-2 backdrop-blur-sm transition-colors ${className} ${
        sprintingEdge
          ? "border-[#4ADE80] bg-[#0F2418]/80 shadow-[0_0_16px_rgba(74,222,128,0.28)]"
          : active
            ? "border-[#D99B26] bg-[#10151C]/82"
            : "border-[#38BDF8]/55 bg-[#0D1117]/72"
      }`}
    >
      <div className="pointer-events-none absolute inset-x-3 h-px bg-[#334155]/70" />
      <div className="pointer-events-none absolute inset-y-3 w-px bg-[#334155]/70" />
      <ArrowUp className="pointer-events-none absolute top-1.5 h-3.5 w-3.5 text-[#94A3B8]" />
      <ArrowDown className="pointer-events-none absolute bottom-1.5 h-3.5 w-3.5 text-[#94A3B8]" />
      <ArrowLeft className="pointer-events-none absolute left-1.5 h-3.5 w-3.5 text-[#94A3B8]" />
      <ArrowRight className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[#94A3B8]" />

      {sprintingEdge && (
        <span className="pointer-events-none -top-5 absolute rounded bg-[#143322]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#4ADE80]">
          SPRINT
        </span>
      )}

      <div
        ref={knobRef}
        className={`pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg ${
          sprintingEdge
            ? "border-[#4ADE80] bg-[#16A34A]/80 text-white"
            : active
              ? "border-[#FBBF24] bg-[#D99B26]/85 text-[#0D1014]"
              : "border-[#7DD3FC]/80 bg-[#1B2532]/90 text-[#E2E8F0]"
        }`}
      >
        <Move className="h-4 w-4" />
      </div>
    </div>
  );
});

/**
 * Touch camera aim pad allowing one-thumb look rotation without pointer lock.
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
      className={`touch-none select-none flex h-20 w-24 flex-col items-center justify-center rounded-md border backdrop-blur-sm transition-colors sm:h-24 sm:w-28 [@media(max-height:480px)]:h-16 [@media(max-height:480px)]:w-24 ${
        dragging
          ? "border-[#38BDF8] bg-[#132638]/85 text-white"
          : "border-[#38BDF8]/45 bg-[#0D1117]/68 text-[#93C5FD]"
      }`}
    >
      <Crosshair className="mb-1 h-5 w-5 opacity-85" />
      <span className="font-mono text-[10px] font-bold uppercase tracking-wider">Drag Aim</span>
      <span className="font-mono text-[9px] text-[#94A3B8]">Camera Look</span>
    </div>
  );
});

/**
 * Complete on-screen navigation & combat pad for touch devices inside live 3D matches.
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
      {/* Left Hand: Analog Joystick cleanly above Health/Shield */}
      <div className="pointer-events-auto fixed bottom-24 left-2 flex items-end gap-2.5 sm:bottom-34 sm:left-4 [@media(max-height:480px)]:bottom-[88px] [@media(max-height:480px)]:left-2">
        <TouchMoveJoystick onMove={onTouchMove} className="h-24 w-24 sm:h-[122px] sm:w-[122px] [@media(max-height:480px)]:!h-24 [@media(max-height:480px)]:!w-24" />
      </div>

      {/* Right Hand: Camera Aim Pad + Jump / Crouch / Hold-to-Shoot cleanly above Weapon Panel (or beside on short landscape phones) */}
      <div className="pointer-events-auto fixed bottom-[268px] right-2 flex flex-col items-end gap-1.5 sm:bottom-[284px] sm:right-4 sm:gap-2 [@media(max-height:480px)]:bottom-2 [@media(max-height:480px)]:right-60">
        <TouchLookPad onLookDelta={onTouchLook} />
        <div className="flex items-center gap-1.5" role="group" aria-label="Touch Navigation Actions">
          <button
            type="button"
            data-touch-control="true"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchJump?.();
            }}
            className="touch-none min-h-9 rounded border border-[#38BDF8]/65 bg-[#101822]/90 px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#E0F2FE] active:bg-[#1E3A5F]"
          >
            Jump
          </button>
          <button
            type="button"
            data-touch-control="true"
            onClick={(e) => {
              e.stopPropagation();
              onTouchCrouch?.();
            }}
            className={`touch-none min-h-9 rounded border px-3 py-1.5 font-mono text-[11px] font-bold uppercase ${
              crouching
                ? "border-[#FBBF24] bg-[#423210]/90 text-[#FDE68A]"
                : "border-[#94A3B8]/60 bg-[#101822]/90 text-[#CBD5E1]"
            }`}
          >
            {crouching ? "Stand" : "Crouch"}
          </button>
          <button
            type="button"
            data-touch-control="true"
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
            className="touch-none flex min-h-9 items-center gap-1 rounded border border-[#F59E0B] bg-[#3A270C]/92 px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FDE047] active:bg-[#B45309]"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Fire
          </button>
        </div>
      </div>
    </div>
  );
});

/**
 * On-screen touch joystick & action strip for navigating the 3D Lobby Hangar.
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
      className="pointer-events-none fixed left-3 top-[232px] z-20 flex items-center gap-2 sm:bottom-[236px] sm:left-4 sm:top-auto sm:items-end [@media(max-height:480px)]:top-24 [@media(max-height:480px)]:bottom-auto"
    >
      <div className="pointer-events-auto flex items-center gap-2 sm:items-end">
        <TouchMoveJoystick onMove={onMove} className="h-24 w-24 sm:h-[112px] sm:w-[112px]" />
        <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-col sm:gap-1.5">
          <button
            type="button"
            data-touch-control="true"
            onClick={onToggleRun}
            className={`touch-none rounded border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
              sprinting
                ? "border-[#4ADE80] bg-[#143322]/90 text-white"
                : "border-[#94A3B8]/60 bg-[#10141A]/90 text-[#E2E8F0]"
            }`}
          >
            {sprinting ? "Run: ON" : "Run"}
          </button>
          <button
            type="button"
            data-touch-control="true"
            onClick={onJump}
            className="touch-none rounded border border-[#38BDF8]/65 bg-[#101822]/90 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#E0F2FE]"
          >
            Jump
          </button>
          <button
            type="button"
            data-touch-control="true"
            onClick={onToggleCrouch}
            className={`touch-none rounded border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
              crouching
                ? "border-[#FBBF24] bg-[#423210]/90 text-[#FDE68A]"
                : "border-[#94A3B8]/60 bg-[#10141A]/90 text-[#CBD5E1]"
            }`}
          >
            Crouch
          </button>
          <button
            type="button"
            data-touch-control="true"
            onClick={onInspectGun}
            className="touch-none rounded border border-[#D99B26]/65 bg-[#1B1810]/90 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#FBBF24]"
          >
            Gun
          </button>
        </div>
      </div>
    </div>
  );
});
