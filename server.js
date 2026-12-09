const http = require("http");
const { WebSocketServer } = require("ws");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Pistolitas 2D multiplayer server online");
});
const wss = new WebSocketServer({ server });
const rooms = new Map();

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}
function send(ws, data) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));
}
function leave(ws) {
  const code = ws.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(ws);
  for (const player of room.players) send(player, { type: "peer", connected: false });
  if (room.players.size === 0) rooms.delete(code);
  ws.roomCode = null;
}
wss.on("connection", ws => {
  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (msg.type === "create") {
      leave(ws);
      const code = makeCode();
      const room = { players: new Set([ws]) };
      rooms.set(code, room);
      ws.roomCode = code;
      send(ws, { type: "created", code });
      return;
    }
    if (msg.type === "join") {
      leave(ws);
      const code = String(msg.code || "").toUpperCase();
      const room = rooms.get(code);
      if (!room) { send(ws, { type: "error", message: "No existe esa sala" }); return; }
      if (room.players.size >= 2) { send(ws, { type: "error", message: "La sala está llena" }); return; }
      room.players.add(ws);
      ws.roomCode = code;
      send(ws, { type: "joined", code });
      for (const player of room.players) send(player, { type: "peer", connected: true });
      return;
    }
    if (msg.type === "state" && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const state = {
        type: "state",
        x: Math.max(0, Math.min(2400, Number(msg.x) || 0)),
        y: Math.max(0, Math.min(1600, Number(msg.y) || 0))
      };
      for (const player of room.players) if (player !== ws) send(player, state);
    }
  });
  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});
const port = Number(process.env.PORT || 8080);
server.listen(port, "0.0.0.0", () => console.log("Pistolitas multiplayer server listening on " + port));
