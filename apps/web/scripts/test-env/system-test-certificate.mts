import { mkdir, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";

import { subprocesses } from "../../test/support/subprocess-test-kit.mts";

const CERTIFICATE_BUDGET = { name: "system test certificate", timeout: 10_000 };

interface SystemTestCertificate {
  readonly path: string;
  readonly cert: Buffer;
  readonly key: Buffer;
}

// Keep the public certificate beside the results directory. Only the
// server uses the private key, so remove its file after reading it.
async function createSystemTestCertificate(
  runDirectory: string,
): Promise<SystemTestCertificate> {
  await mkdir(runDirectory, { recursive: true, mode: 0o700 });
  const path = resolve(runDirectory, "localhost-cert.pem");
  const key = resolve(runDirectory, "localhost-key.pem");
  try {
    const subprocess = subprocesses(CERTIFICATE_BUDGET);
    await subprocess.run("openssl", [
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
    ]);
    const [cert, privateKey] = await Promise.all([
      readFile(path),
      readFile(key),
    ]);
    return { path, cert, key: privateKey };
  } finally {
    await rm(key, { force: true });
  }
}

export { createSystemTestCertificate, type SystemTestCertificate };
