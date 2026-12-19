import { io } from "socket.io-client";

let socket = null;

function resolveSocketUrl() {
  const configured = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || "";
  return configured.trim() || undefined;
}

export function getSocket() {
  if (!socket) {
    const url = resolveSocketUrl();
    const opts = {
      autoConnect: false,
      reconnectionAttempts: 3,
      timeout: 4500,
    };
    socket = url ? io(url, opts) : io(opts);
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function ensureSocketConnected(timeoutMs = 4500) {
  const s = getSocket();
  if (s.connected) return Promise.resolve(s);

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      s.off("connect", onConnect);
      s.off("connect_error", onError);
      clearTimeout(timer);
    };
    const onConnect = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(s);
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Multiplayer server is unreachable."));
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Connection timed out waiting for multiplayer server."));
    }, timeoutMs);

    s.on("connect", onConnect);
    s.on("connect_error", onError);
    s.connect();
  });
}

export function disconnectSocket() {
  if (socket && socket.connected) {
    socket.disconnect();
  }
}
