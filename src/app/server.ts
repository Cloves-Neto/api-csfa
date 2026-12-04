import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { toNodeHandler } from "better-auth/node";
import PrismaSinglentonConnection from "../infrastructure/database/prisma/prismaSinglentonConnecion";
import { auth, resolveTrustedOrigins } from "../infrastructure/auth/betterAuth";
import { CronManager } from "./jobs/CronManager";
import { authRateLimiter } from "./middlewares/rateLimitMiddleware";
import { resolveUploadRootDir } from "./usecases/upload/UploadService";

import AuthRouter from "../routers/AuthRouter";
import UserRouter from "../routers/UserRouter";
import PostsRouter from "../routers/PostRouter";
import BannerRouter from "../routers/BannerRouter";
import AgendaRouter from "../routers/AgendaRouter";
import TagRouter from "../routers/TagRouter";
import DashboardRouter from "../routers/DashboardRouter";
import UploadRouter from "../routers/UploadRouter";
import GalleryRouter from "../routers/GalleryRouter";
import { notificationRouter } from "../routers/NotificationRouter";
import { logRouter } from "../routers/LogRouter";
import { schoolMaterialRouter } from "../routers/SchoolMaterialRouter";
import { contactRouter } from "../routers/ContactRouter";

dotenv.config();

const app = express();
const trustedOrigins = resolveTrustedOrigins();

app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || trustedOrigins.includes(origin.replace(/\/+$/, ""))) {
        return callback(null, true);
      }
      return callback(new Error("Origem não permitida pelo CORS."));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Cookie"],
  })
);

// BetterAuth handler DEVE ser montado antes do express.json() para ler o stream bruto no Express 5
app.all("/api/auth/*splat", authRateLimiter, toNodeHandler(auth));

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));

// Arquivos enviados (armazenamento local em volume persistente)
app.use("/uploads", express.static(resolveUploadRootDir(), { maxAge: "7d", index: false }));

// Routers legados e de domínio
app.use("/auth", authRateLimiter, AuthRouter);
app.use("/users", UserRouter);
app.use("/posts", PostsRouter);
app.use("/banners", BannerRouter);
app.use("/agenda", AgendaRouter);
app.use("/events", AgendaRouter); // Alias para conveniência
app.use("/tags", TagRouter);
app.use("/dashboard", DashboardRouter);
app.use("/upload", UploadRouter);
app.use("/gallery", GalleryRouter);
app.use("/notifications", notificationRouter);
app.use("/logs", logRouter);
app.use("/materials", schoolMaterialRouter);
app.use("/school-materials", schoolMaterialRouter);
app.use("/contact", contactRouter);
app.use("/careers", contactRouter);
app.use("/admissions", contactRouter);

// Rota de Health Check (Uptime & Render Keep-Alive)
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date() });
});

// Bloqueia a raiz para evitar vazamento de dados
app.get("/", (req, res) => {
  res.status(200).json({ message: "API CSFA Operacional" });
});

// Middleware de erro global (captura erros de Multer e outros)
app.use((err: any, req: any, res: any, next: any) => {
  if (err) {
    const status =
      err.code === "LIMIT_FILE_SIZE" ||
      err.name === "MulterError" ||
      err.message?.includes("Apenas") ||
      err.message?.includes("inválido")
        ? 400
        : err.status || 400;
    return res.status(status).json({
      error: err.message || "Erro na requisição.",
      message: err.message || "Erro na requisição.",
    });
  }
  next();
});

const PORT = process.env.PORT || 8080;

async function bootstrap() {
  try {
    const prisma = PrismaSinglentonConnection.getConnection();
    await prisma.$connect();
    console.log("🟢 Conexão com o banco de dados (Prisma) estabelecida com sucesso.");
  } catch (error) {
    console.warn(
      "⚠️ Aviso: Não foi possível conectar ao banco de dados na inicialização (verifique se o PostgreSQL/Docker está rodando e o .env configurado)."
    );
  }

  app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando na porta ${PORT}`);
    // Inicia as rotinas automáticas (Cronjobs)
    CronManager.start();
  });
}

bootstrap();

export default app;
