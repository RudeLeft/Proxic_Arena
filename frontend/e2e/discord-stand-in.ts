// Spec 0155 -- a stand-in Discord for the browser tests: the REST calls the
// server makes for the tables (channels, a move, a delete), its live
// connection (Hello, Identify, Ready, Guild Create, voice updates and
// heartbeats) and the picture server. The real Discord is never called.
//
// The test stacks point at it with PROXIC_TEST_DISCORD_URL (ci/run/local-stack.sh:
// http://host.docker.internal:<the stack's port + 1000>; CI: 9080), so the
// test that wants Discord starts this on that port and every other test runs
// with Discord "down": no box, no buttons, as today. The server's own tests
// have their own stand-in (server/.../discord/StandInDiscord.kt).
//
// The WebSocket server is written out here (node has a client, not a
// server): the handshake, and text frames both ways, unmasking the client's.

import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

export const GUILD = "100000000000000001";

export interface StandInChannel {
  id: string;
  type: number;
  name: string;
  parent_id: string | null;
}

/** Discord's own colours for its default pictures, as tiny 1x1 PNGs (one per person, by number). */
const COLOURS = ["5865f2", "3ba55c", "eb459e", "f0b232", "9b59b6", "1abc9c", "e67e22", "e74c3c"];

export class DiscordStandIn {
  readonly channels = new Map<string, StandInChannel>();
  /** user id -> channel id, for everybody in voice. */
  readonly voice = new Map<string, string>();
  readonly names = new Map<string, string>();
  readonly calls: string[] = [];
  identifies = 0;
  /** The live connection refuses everybody while set (the box says "Voice list unavailable"). */
  gatewayDown = false;
  /** Spec 0156 -- the bot's application; its ID is the OAuth2 client ID. */
  readonly applicationId = "400000000000000001";
  /** Spec 0156 -- the app's Client Secret (a test value; Admin's box is given it). */
  readonly clientSecret = "test-only-client-secret";
  /** Spec 0156 -- who "authorizes" on Discord's page next (the test says). */
  authorizing: { id: string; name: string } | null = null;
  /** Spec 0156 -- every authorize request's query, to check what was asked for. */
  readonly authorizeAsks: URLSearchParams[] = [];
  private codes = new Map<string, { id: string; name: string }>();
  private tokens = new Map<string, { id: string; name: string }>();
  private next = 200000000000000000n;
  private sockets = new Set<Duplex>();
  private server: Server;

  readonly port: number;

  private constructor(port: number) {
    this.port = port;
    this.server = createServer((req, res) => void this.rest(req, res));
    this.server.on("upgrade", (req, socket) => this.upgrade(req, socket));
  }

  /** Listening on every interface: the server reaches it from inside Docker. */
  static async start(port: number): Promise<DiscordStandIn> {
    const standIn = new DiscordStandIn(port);
    await new Promise<void>((resolve, reject) => {
      standIn.server.once("error", reject);
      standIn.server.listen(port, "0.0.0.0", () => resolve());
    });
    return standIn;
  }

  /** The port the stand-in for [baseUrl]'s stack listens on (ci/run/local-stack.sh). */
  static portFor(baseUrl: string): number {
    return Number(new URL(baseUrl).port || "80") + 1000;
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  named(name: string): StandInChannel[] {
    return [...this.channels.values()].filter((c) => c.name === name);
  }

  /** Spec 0156 -- a voice channel the Arena did not make (a music channel, say). */
  addVoice(name: string): StandInChannel {
    const made = this.make(name, 2, null);
    this.broadcast("CHANNEL_CREATE", { ...made, guild_id: GUILD });
    return made;
  }

  /** Somebody joins (or, null, leaves) a voice channel, as their Discord client would. */
  join(userId: string, name: string, channelId: string | null): void {
    this.names.set(userId, name);
    if (channelId) this.voice.set(userId, channelId);
    else this.voice.delete(userId);
    this.broadcast("VOICE_STATE_UPDATE", this.voiceState(userId, channelId));
  }

  /** Ends every live connection (and, with [gatewayDown], refuses new ones). */
  dropGateway(): void {
    for (const socket of this.sockets) {
      socket.write(frame(Buffer.from([0x0f, 0xa0]), 0x8)); // close 4000
      socket.destroy();
    }
    this.sockets.clear();
  }

  /**
   * Spec 0156 -- Discord's authorize page, as the browser meets it: the
   * player "authorizes" as [authorizing] at once, and is sent back to the
   * redirect address's path on [origin] (the stack's own address; the
   * redirect address names the public one) with a code and the state.
   */
  authorize(url: string, origin: string): string {
    const asked = new URL(url).searchParams;
    this.authorizeAsks.push(asked);
    const back = new URL(asked.get("redirect_uri") ?? "/");
    const to = new URL(back.pathname, origin);
    to.searchParams.set("state", asked.get("state") ?? "");
    if (this.authorizing) {
      const code = `code-${this.authorizing.id}-${Date.now()}`;
      this.codes.set(code, this.authorizing);
      to.searchParams.set("code", code);
    } else {
      to.searchParams.set("error", "access_denied");
    }
    return to.toString();
  }

  private voiceState(userId: string, channelId: string | null) {
    return {
      guild_id: GUILD,
      channel_id: channelId,
      user_id: userId,
      session_id: `s-${userId}`,
      member: {
        user: {
          id: userId,
          username: this.names.get(userId) ?? "someone",
          avatar: `p${userId.slice(-2)}`,
        },
      },
    };
  }

  private broadcast(type: string, d: unknown): void {
    const text = JSON.stringify({ op: 0, t: type, s: 1, d });
    for (const socket of this.sockets) socket.write(frame(Buffer.from(text)));
  }

  private make(name: string, type: number, parent: string | null): StandInChannel {
    this.next += 1n;
    const channel = { id: String(this.next), type, name, parent_id: parent };
    this.channels.set(channel.id, channel);
    return channel;
  }

  private async rest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString("utf8");
    const form = req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded");
    const body: Record<string, string> = !chunks.length
      ? {}
      : form
        ? Object.fromEntries(new URLSearchParams(text))
        : (JSON.parse(text) as Record<string, string>);
    const path = (req.url ?? "").split("?")[0]!;
    this.calls.push(`${req.method} ${path}`);
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(value));
    };
    if (path.startsWith("/cdn/")) {
      // A face: one colour per person, from the picture's name.
      const n = Number(/p(\d\d)\.png/.exec(path)?.[1] ?? "0");
      res.writeHead(200, { "content-type": "image/png" });
      res.end(pixel(COLOURS[n % COLOURS.length]!));
      return;
    }
    const parts = path.replace(/^\/api\/v10\//, "").split("/");
    if (this.oauth(req, path, body, json)) return;
    if (path === "/api/v10/gateway/bot") {
      json(200, { url: `ws://${req.headers.host}/gateway`, shards: 1 });
    } else if (parts[0] === "guilds" && parts[2] === "channels" && req.method === "GET") {
      json(200, [...this.channels.values()]);
    } else if (parts[0] === "guilds" && parts[2] === "channels" && req.method === "POST") {
      const made = this.make(body["name"] ?? "", Number(body["type"]), body["parent_id"] ?? null);
      this.broadcast("CHANNEL_CREATE", { ...made, guild_id: GUILD });
      json(201, made);
    } else if (parts[0] === "channels" && req.method === "DELETE") {
      const gone = this.channels.get(parts[1]!);
      if (!gone) return json(404, { message: "Unknown Channel", code: 10003 });
      this.channels.delete(gone.id);
      for (const [user, channel] of [...this.voice])
        if (channel === gone.id) this.join(user, this.names.get(user)!, null);
      this.broadcast("CHANNEL_DELETE", { ...gone, guild_id: GUILD });
      json(200, gone);
    } else if (parts[0] === "guilds" && parts[2] === "members" && req.method === "PATCH") {
      const user = parts[3]!;
      if (!this.voice.has(user))
        return json(400, { message: "Target user is not connected to voice.", code: 40032 });
      this.join(user, this.names.get(user)!, body["channel_id"] ?? null);
      json(200, {});
    } else {
      json(404, { message: "Unknown", code: 0 });
    }
  }

  /** Spec 0156 -- the bot's app, the code exchange and revoke, and /users/@me. True: answered. */
  private oauth(
    req: IncomingMessage,
    path: string,
    body: Record<string, string>,
    json: (status: number, value: unknown) => void,
  ): boolean {
    const clientOk =
      body["client_id"] === this.applicationId && body["client_secret"] === this.clientSecret;
    if (path === "/api/v10/applications/@me" && req.method === "GET") {
      json(200, { id: this.applicationId, name: "Proxic Arena" });
    } else if (path === "/api/v10/oauth2/token" && req.method === "POST") {
      const who = this.codes.get(body["code"] ?? "");
      this.codes.delete(body["code"] ?? "");
      if (!clientOk || body["grant_type"] !== "authorization_code" || !who) {
        json(400, { error: "invalid_grant" });
      } else {
        const token = `at-${who.id}-${Date.now()}`;
        this.tokens.set(token, who);
        json(200, {
          access_token: token,
          token_type: "Bearer",
          expires_in: 604800,
          scope: "identify",
        });
      }
    } else if (path === "/api/v10/oauth2/token/revoke" && req.method === "POST") {
      this.tokens.delete(body["token"] ?? "");
      json(200, {});
    } else if (path === "/api/v10/users/@me" && req.method === "GET") {
      const who = this.tokens.get((req.headers.authorization ?? "").replace(/^Bearer /, ""));
      if (!who) json(401, { message: "401: Unauthorized", code: 0 });
      else
        json(200, {
          id: who.id,
          username: who.name,
          global_name: who.name,
          avatar: `p${who.id.slice(-2)}`,
        });
    } else {
      return false;
    }
    return true;
  }

  private upgrade(req: IncomingMessage, socket: Duplex): void {
    // Only a WebSocket: anything else asking to upgrade (an HTTP/2 offer) is refused.
    if (this.gatewayDown || req.headers.upgrade?.toLowerCase() !== "websocket") {
      socket.end("HTTP/1.1 503 Service Unavailable\r\n\r\n");
      return;
    }
    const accept = createHash("sha1")
      .update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    socket.write(frame(Buffer.from(JSON.stringify({ op: 10, d: { heartbeat_interval: 5000 } }))));
    let pending = Buffer.alloc(0);
    socket.on("data", (data: Buffer) => {
      pending = Buffer.concat([pending, data]);
      for (;;) {
        const read = readFrame(pending);
        if (!read) break;
        pending = pending.subarray(read.length);
        if (read.opcode === 0x8) {
          socket.end();
          return;
        }
        if (read.opcode === 0x9) socket.write(frame(read.payload, 0xa));
        if (read.opcode === 0x1)
          this.gatewayMessage(socket, read.payload.toString("utf8"), req.headers.host ?? "");
      }
    });
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", () => this.sockets.delete(socket));
  }

  private gatewayMessage(socket: Duplex, text: string, host: string): void {
    const message = JSON.parse(text) as { op: number };
    if (message.op === 1) socket.write(frame(Buffer.from(JSON.stringify({ op: 11 }))));
    if (message.op !== 2 && message.op !== 6) return;
    this.identifies += 1;
    this.sockets.add(socket);
    const send = (value: unknown) => socket.write(frame(Buffer.from(JSON.stringify(value))));
    send({
      op: 0,
      t: "READY",
      s: 1,
      d: { session_id: "stand-in", resume_gateway_url: `ws://${host}/gateway` },
    });
    send({
      op: 0,
      t: "GUILD_CREATE",
      s: 2,
      d: {
        id: GUILD,
        channels: [...this.channels.values()],
        voice_states: [...this.voice].map(([user, channel]) => ({
          user_id: user,
          channel_id: channel,
        })),
        members: [...this.voice.keys()].map((user) => this.voiceState(user, null).member),
      },
    });
  }
}

/** One unmasked frame from the server (FIN set). */
function frame(payload: Buffer, opcode = 0x1): Buffer {
  const length = payload.length;
  const head =
    length < 126
      ? Buffer.from([0x80 | opcode, length])
      : length < 65536
        ? Buffer.from([0x80 | opcode, 126, length >> 8, length & 0xff])
        : (() => {
            const b = Buffer.alloc(10);
            b[0] = 0x80 | opcode;
            b[1] = 127;
            b.writeBigUInt64BE(BigInt(length), 2);
            return b;
          })();
  return Buffer.concat([head, payload]);
}

/** One whole frame from the client (masked), or null until it has all arrived. */
function readFrame(data: Buffer): { opcode: number; payload: Buffer; length: number } | null {
  if (data.length < 2) return null;
  const opcode = data[0]! & 0x0f;
  const masked = (data[1]! & 0x80) !== 0;
  let length = data[1]! & 0x7f;
  let at = 2;
  if (length === 126) {
    if (data.length < 4) return null;
    length = data.readUInt16BE(2);
    at = 4;
  } else if (length === 127) {
    if (data.length < 10) return null;
    length = Number(data.readBigUInt64BE(2));
    at = 10;
  }
  const mask = masked ? data.subarray(at, at + 4) : null;
  if (masked) at += 4;
  if (data.length < at + length) return null;
  const payload = Buffer.from(data.subarray(at, at + length));
  if (mask) for (let i = 0; i < payload.length; i++) payload[i]! ^= mask[i % 4]!;
  return { opcode, payload, length: at + length };
}

/** A 1x1 PNG of one colour (hex), CRCs and all. */
function pixel(hex: string): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(typed));
    return Buffer.concat([length, typed, sum]);
  };
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const raw = Buffer.from([
    0,
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ]);
  // Deflate "stored" block, by hand: zlib header, one final stored block, adler32.
  let a = 1;
  let b = 0;
  for (const byte of raw) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((b << 16) | a) >>> 0);
  const stored = Buffer.concat([
    Buffer.from([0x78, 0x01, 0x01, raw.length, 0, (~raw.length & 0xff) >>> 0, 0xff]),
    raw,
    adler,
  ]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", stored),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
