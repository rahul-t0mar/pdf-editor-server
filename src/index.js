import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { connectDatabase, isMongoReady } from "./config/db.js";
import { deviceCookieMiddleware } from "./middleware/deviceCookie.js";
import sessionRoutes from "./routes/sessionRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import assetRoutes from "./routes/assetRoutes.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN ||
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");

if (!CLIENT_ORIGIN) {
  console.error("CLIENT_ORIGIN is not set");
}
app.set("trust proxy", 1);

app.use(
  cors({
    origin: CLIENT_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  }),
);
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "pdf-studio-server",
    storageMode: isMongoReady() ? "mongodb" : "local-fallback",
  });
});

// All workspace routes bind automatically to the device cookie account (no login needed)
app.use("/api", deviceCookieMiddleware);
app.use("/api/session", sessionRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/assets", assetRoutes);

app.use((err, _req, res, _next) => {
  console.error("[Server Error]", err);
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
});

await connectDatabase();

app.listen(PORT, () => {
  console.log(
    `[Server] Express PDF Studio API listening on http://localhost:${PORT}`,
  );
});
