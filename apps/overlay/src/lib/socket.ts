import { io, Socket } from "socket.io-client";
import type {
  ServerToClientEvents,
  ClientToServerEvents,
} from "@vtuber/shared-types";

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

export function getSocket() {
  if (!socket) {
    socket = io("http://localhost:3001", {
      query: { room: "overlay" },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      console.log("[overlay socket] connected:", socket!.id);
      socket!.emit("overlay:ready");
    });

    socket.on("disconnect", () => {
      console.log("[overlay socket] disconnected");
    });
  }
  return socket;
}
