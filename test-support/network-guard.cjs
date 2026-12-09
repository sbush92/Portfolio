// Unit-test network guard: any TCP connection to a host other than loopback
// throws. Covers http, https, fetch (undici) and pg, which all connect
// through net.Socket. Loaded with `node --require` for node:test and as a
// Vitest setup file. Spec: docs/specs/test-pyramid.md
const net = require("node:net");

const GUARD = Symbol.for("portfolio.networkGuard");
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function isLoopback(host) {
  if (host === undefined || host === null || host === "") return true; // Node defaults to localhost
  const name = String(host)
    .replace(/^\[|\]$/g, "")
    .toLowerCase();
  return LOOPBACK.has(name) || /^127\.\d+\.\d+\.\d+$/.test(name);
}

/** Pull host and port out of the many shapes Socket#connect accepts. */
function target(args) {
  let first = args[0];
  if (Array.isArray(first)) first = first[0]; // net.connect passes normalized [options, cb]
  if (first && typeof first === "object") {
    if (first.path) return null; // unix socket / named pipe: local by definition
    return { host: first.host, port: first.port };
  }
  if (typeof first === "string" && Number.isNaN(Number(first))) return null; // IPC path
  return {
    host: typeof args[1] === "string" ? args[1] : undefined,
    port: first,
  };
}

if (!net.Socket.prototype[GUARD]) {
  const original = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const dest = target(args);
    if (dest && !isLoopback(dest.host)) {
      throw new Error(
        `network-guard: blocked connection to ${dest.host}:${dest.port} (unit tests may only reach localhost)`,
      );
    }
    return original.apply(this, args);
  };
  net.Socket.prototype[GUARD] = true;
}

module.exports = { isLoopback };
