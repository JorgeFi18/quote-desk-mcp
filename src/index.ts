import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createDb } from "./db/client.ts";
import { migrate } from "./db/migrate.ts";
import { seed } from "./db/seed.ts";

const { HOST, PORT, DATABASE_URL } = loadConfig(process.env);

const db = createDb(DATABASE_URL);
await migrate(db);
await seed(db);

const server = createApp({ db }).listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`Listening on http://${HOST}:${PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => db.destroy()));
}
