import { io, Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@vtuber/shared-types";

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

export function getSocket() {
  if (!socket) {
    socket = io("http://localhost:3001", {
      query: { room: "studio" },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      console.log("[socket] studio connected:", socket!.id);
    });

    socket.on("overlay:ready", () => {
      console.log("[socket] overlay is ready!");
    });

    socket.on("overlay:disconnected", () => {
      console.log("[socket] overlay disconnected");
    });

    socket.on("disconnect", () => {
      console.log("[socket] studio disconnected");
    });
  }
  return socket;
}

export function emitFaceData(
  data: Parameters<ClientToServerEvents["face:data"]>[0],
) {
  getSocket().emit("face:data", data);
}

export function emitRigUpdate(
  config: Parameters<ClientToServerEvents["rig:update"]>[0],
) {
  getSocket().emit("rig:update", config);
}
