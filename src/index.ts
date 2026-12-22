import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const { HOST, PORT } = loadConfig(process.env);

const server = createApp().listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`Listening on http://${HOST}:${PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close());
}
