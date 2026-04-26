import { Router } from "express";
import { google } from "googleapis";
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const router = Router();
const AUTH_DIR = join(__dirname, "../../data/auth");
const TOKEN_PATH = join(AUTH_DIR, "yt-token.json");

if (!existsSync(AUTH_DIR)) mkdirSync(AUTH_DIR, { recursive: true });

// OAuth2 client — lu isi CLIENT_ID & SECRET dari Google Cloud Console
const oauth2Client = new google.auth.OAuth2(
  process.env.YT_CLIENT_ID,
  process.env.YT_CLIENT_SECRET,
  "http://localhost:3001/api/youtube/callback",
);

// Load token kalau ada
if (existsSync(TOKEN_PATH)) {
  const token = JSON.parse(readFileSync(TOKEN_PATH, "utf-8"));
  oauth2Client.setCredentials(token);
}

// GET /api/youtube/auth → redirect ke Google login
router.get("/auth", (_, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/youtube",
      "https://www.googleapis.com/auth/youtube.force-ssl",
    ],
  });
  res.redirect(url);
});

// GET /api/youtube/callback → setelah login
router.get("/callback", async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: "No code" });

  const { tokens } = await oauth2Client.getToken(code as string);
  oauth2Client.setCredentials(tokens);
  writeFileSync(TOKEN_PATH, JSON.stringify(tokens));

  // Redirect balik ke studio
  res.redirect("http://localhost:5173/stream?auth=success");
});

// GET /api/youtube/status → cek apakah udah login
router.get("/status", (_, res) => {
  const isAuthed = existsSync(TOKEN_PATH);
  res.json({ authenticated: isAuthed });
});

// POST /api/youtube/stream → buat broadcast baru
router.post("/stream", async (req, res) => {
  try {
    const youtube = google.youtube({ version: "v3", auth: oauth2Client });
    const { title, description, scheduledAt, madeForKids, visibility } =
      req.body;

    // Buat broadcast
    const broadcast = await youtube.liveBroadcasts.insert({
      part: ["snippet", "status", "contentDetails"],
      requestBody: {
        snippet: {
          title,
          description,
          scheduledStartTime: scheduledAt || new Date().toISOString(),
        },
        status: {
          privacyStatus: visibility,
          madeForKids,
          selfDeclaredMadeForKids: madeForKids,
        },
        contentDetails: {
          enableAutoStart: true,
          enableAutoStop: true,
        },
      },
    });

    // Buat stream
    const stream = await youtube.liveStreams.insert({
      part: ["snippet", "cdn"],
      requestBody: {
        snippet: { title },
        cdn: {
          frameRate: "variable",
          ingestionType: "rtmp",
          resolution: "variable",
        },
      },
    });

    // Bind broadcast ke stream
    await youtube.liveBroadcasts.bind({
      part: ["id"],
      id: broadcast.data.id!,
      streamId: stream.data.id!,
    });

    res.json({
      broadcastId: broadcast.data.id,
      streamId: stream.data.id,
      streamKey: stream.data.cdn?.ingestionInfo?.streamName,
      rtmpUrl: stream.data.cdn?.ingestionInfo?.ingestionAddress,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/youtube/chat/:broadcastId → poll live chat
router.get("/chat/:broadcastId", async (req, res) => {
  try {
    const youtube = google.youtube({ version: "v3", auth: oauth2Client });

    const broadcast = await youtube.liveBroadcasts.list({
      part: ["snippet"],
      id: [req.params.broadcastId],
    });

    const chatId = broadcast.data.items?.[0]?.snippet?.liveChatId;
    if (!chatId) return res.status(404).json({ error: "No chat found" });

    const chat = await youtube.liveChatMessages.list({
      part: ["snippet", "authorDetails"],
      liveChatId: chatId,
      pageToken: req.query.pageToken as string | undefined,
    });

    res.json({
      messages: chat.data.items,
      nextPageToken: chat.data.nextPageToken,
      pollingIntervalMillis: chat.data.pollingIntervalMillis,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export { router as youtubeRouter };
