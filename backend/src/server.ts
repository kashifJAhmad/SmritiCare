import "dotenv/config";
import app from "./app";

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST?.trim() || "0.0.0.0";

app.listen(PORT, HOST, () => {
  console.log(`SmritiCare backend running at ${HOST}:${PORT}`);
});
