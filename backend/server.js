import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { connect, disconnect } from "mongoose";
import { hash } from "bcryptjs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { AdminModel } from "./schema/adminSchema.js";
import { cityRoute } from "./api/cityRoute.js";
import { adminRoute } from "./api/adminRoute.js";

const port = Number(process.env.PORT || 5004);
const app = express();
let memoryServer = null;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const configuredOrigins = [
  process.env.CLIENT_URL,
  process.env.CORS_ORIGINS,
  process.env.NODE_ENV === "production" ? "" : "http://localhost:5173",
]
  .filter(Boolean)
  .flatMap((origin) => origin.split(","))
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || configuredOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  }),
);

app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !configuredOrigins.includes(origin)) {
    return res.status(403).json({ message: "Request origin is not allowed." });
  }
  if (req.cookies?.token && (!origin || !configuredOrigins.includes(origin))) {
    return res.status(403).json({ message: "Cookie-authenticated requests require an allowed origin." });
  }
  return next();
});

app.get("/", (_req, res) => {
  res.status(200).send("Smart Community Infrastructure API is running.");
});

app.use("/city-api/citizen", cityRoute);
app.use("/city-api/admin", adminRoute);

app.use((req, res) => {
  res.status(404).json({ message: "API route not found." });
});

app.use((err, _req, res, _next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body exceeds the 1 MB limit." });
  }
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ message: "Request body must contain valid JSON." });
  }
  console.error("Unhandled request error:", err);
  return res.status(500).json({ message: "Internal server error." });
});

export async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  if (process.env.NODE_ENV === "production" && !process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required in production.");
  }
  if (process.env.NODE_ENV === "production" && configuredOrigins.length === 0) {
    throw new Error("CLIENT_URL or CORS_ORIGINS must be configured in production.");
  }
  if (Boolean(process.env.ADMIN_USERNAME) !== Boolean(process.env.ADMIN_PASSWORD)) {
    throw new Error("Configure both ADMIN_USERNAME and ADMIN_PASSWORD to seed the initial admin account.");
  }
  if (process.env.ADMIN_PASSWORD &&
    (process.env.ADMIN_PASSWORD.length < 8 || Buffer.byteLength(process.env.ADMIN_PASSWORD, "utf8") > 72)) {
    throw new Error("ADMIN_PASSWORD must contain 8-72 UTF-8 bytes.");
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    memoryServer = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
    console.info("Using ephemeral MongoDB for local development; data is lost at shutdown.");
    await connect(memoryServer.getUri());
  } else {
    await connect(uri);
  }

  if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
    const username = process.env.ADMIN_USERNAME.trim();
    const existing = await AdminModel.findOne({ username });
    if (!existing) {
      await AdminModel.create({
        username,
        password: await hash(process.env.ADMIN_PASSWORD, 12),
      });
      console.info("Initial admin account created from environment configuration.");
    }
  }

  const server = app.listen(port, () => {
    console.info(`Server listening on port ${port}.`);
  });
  server.on("close", async () => {
    await disconnect();
    if (memoryServer) await memoryServer.stop();
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    console.error("Server startup failed:", err.message);
    process.exitCode = 1;
  });
}

export { app };
