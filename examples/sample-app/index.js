const { createServer } = require("node:http");
const { hostname } = require("node:os");

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";
const startedAt = new Date().toISOString();

let counter = 0;

const server = createServer((req, res) => {
  counter += 1;
  console.log(`[req ${counter}] ${req.method} ${req.url}`);
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.end(
    [
      "hello from brimble-sample-app",
      `host:        ${hostname()}`,
      `started_at:  ${startedAt}`,
      `request:     ${req.method} ${req.url}`,
      `request_no:  ${counter}`,
      "",
    ].join("\n"),
  );
});

server.listen(port, host, () => {
  console.log(`brimble-sample-app listening on http://${host}:${port}`);
});

const shutdown = (signal) => {
  console.log(`received ${signal}, closing`);
  server.close(() => process.exit(0));
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
