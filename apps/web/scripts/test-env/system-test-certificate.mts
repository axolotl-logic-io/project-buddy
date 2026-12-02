import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const CERTIFICATE_TIMEOUT_MS = 10_000;

// Keep the public certificate beside the results directory. Only the
// server uses the private key, so remove its file after reading it.
function createSystemTestCertificate(runDirectory: string): {
  readonly path: string;
  readonly cert: Buffer;
  readonly key: Buffer;
} {
  mkdirSync(runDirectory, { recursive: true, mode: 0o700 });
  const path = resolve(runDirectory, "localhost-cert.pem");
  const key = resolve(runDirectory, "localhost-key.pem");
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-sha256",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost",
        "-keyout",
        key,
        "-out",
        path,
      ],
      { timeout: CERTIFICATE_TIMEOUT_MS, stdio: ["ignore", "ignore", "pipe"] },
    );
    return { path, cert: readFileSync(path), key: readFileSync(key) };
  } finally {
    rmSync(key, { force: true });
  }
}

export { createSystemTestCertificate };
