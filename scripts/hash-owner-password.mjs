// Generates the owner-analytics credentials for the server environment.
//
//   npm run owner:hash-password
//
// Prompts for a password (not echoed), then prints:
//   IGNIWATCH_OWNER_PASSWORD_HASH=scrypt:...   (store this, never the password)
//   IGNIWATCH_OWNER_SESSION_SECRET=...         (a fresh random signing secret)
// Uses Node's built-in crypto only, with the same scrypt parameters and
// format as src/lib/owner-auth/owner-session.ts (verified by its tests).
import { randomBytes, scrypt } from "node:crypto";
import { stdin, stdout } from "node:process";

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    if (!stdin.isTTY) {
      // Piped input: read the first line. Windows PowerShell's pipe can
      // prepend a UTF-8 byte-order mark, which must not become part of the
      // password.
      let data = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (chunk) => (data += chunk));
      stdin.on("end", () => resolve(data.replace(/^﻿/, "").split(/\r?\n/)[0]));
      stdin.on("error", reject);
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (char) => {
      if (char === "\r" || char === "\n" || char === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off("data", onData);
        stdout.write("\n");
        resolve(value);
      } else if (char === "\u0003") {
        stdout.write("\n");
        process.exit(130);
      } else if (char === "\u007f" || char === "\b") {
        value = value.slice(0, -1);
      } else {
        value += char;
      }
    };
    stdin.on("data", onData);
  });
}

const N = 16384;
const r = 8;
const p = 1;

const password = await readHidden("Owner password (at least 12 characters): ");
if (password.length < 12 || password.length > 256) {
  console.error("Use a password between 12 and 256 characters.");
  process.exit(1);
}
const salt = randomBytes(16);
const key = await new Promise((resolve, reject) =>
  scrypt(password, salt, 32, { N, r, p, maxmem: 128 * N * r * 2 }, (error, derived) => (error ? reject(error) : resolve(derived))),
);
console.log("");
console.log(`IGNIWATCH_OWNER_PASSWORD_HASH=${["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join(":")}`);
console.log(`IGNIWATCH_OWNER_SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
