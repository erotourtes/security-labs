import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const getConfig = () => ({
  Port: parseInt(process.env.PORT ?? "3000"),
  TelegramApiToken: process.env.TELEGRAM_API_TOKEN,
  JwtSecret: process.env.JWT_SECRET ?? "",
  RootDir: path.resolve(__dirname, "../.."),
  RealPhoneNumber: process.env.REAL_PHONE_NUMBER,
});

export type Config = ReturnType<typeof getConfig>;
