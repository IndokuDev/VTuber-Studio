import { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@vtuber/shared-types";

export function setupSockets(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
) {
  io.on("connection", (socket: Socket) => {
    const room = socket.handshake.query.room as string;

    if (room === "studio" || room === "overlay") {
      socket.join(room);
      console.log(`[socket] ${room} connected: ${socket.id}`);
    }

    // Studio kirim face data → broadcast ke overlay
    socket.on("face:data", (data) => {
      socket.to("overlay").emit("face:data", data);
    });

    // Studio update rig → broadcast ke overlay
    socket.on("rig:update", (config) => {
      socket.to("overlay").emit("rig:update", config);
    });

    // Overlay ready → notify studio
    socket.on("overlay:ready", () => {
      socket.to("studio").emit("overlay:ready");
      console.log("[socket] overlay is ready");
    });

    // Studio start stream → notify overlay
    socket.on("stream:start", (data) => {
      socket.to("overlay").emit("stream:start", data);
    });

    // Studio stop stream → notify overlay
    socket.on("stream:stop", () => {
      socket.to("overlay").emit("stream:stop");
    });

    socket.on("disconnect", () => {
      console.log(`[socket] ${room} disconnected: ${socket.id}`);
      if (room === "overlay") {
        socket.to("studio").emit("overlay:disconnected");
      }
    });
  });
}
