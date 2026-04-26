import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import { join } from "path";
import { rigRouter } from "./routes/rigs";
import { youtubeRouter } from "./routes/youtube";
import { setupSockets } from "./sockets";

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:5173", "http://localhost:5174"],
    methods: ["GET", "POST"],
  },
});

app.use(cors({ origin: ["http://localhost:5173", "http://localhost:5174"] }));
// Increase limit for rig JSON (not texture) — parts data bisa lumayan gede
app.use(express.json({ limit: "5mb" }));

// Serve texture files statically
const TEXTURE_DIR = join(__dirname, "../data/textures");
app.use("/textures", express.static(TEXTURE_DIR));

app.use("/api/rigs", rigRouter);
app.use("/api/youtube", youtubeRouter);
app.get("/health", (_, res) => res.json({ status: "ok" }));

setupSockets(io);

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`),
);
