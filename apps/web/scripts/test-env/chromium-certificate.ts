import { createHash, X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { playwrightCertificatePath } from "./suite-environment.ts";

// Chromium accepts the run's certificate during the TLS handshake.
async function chromiumCertificateArgument(): Promise<string> {
  const certificate = new X509Certificate(
    await readFile(playwrightCertificatePath()),
  );
  const publicKey = certificate.publicKey.export({
    format: "der",
    type: "spki",
  });
  const pin = createHash("sha256").update(publicKey).digest("base64");
  return `--ignore-certificate-errors-spki-list=${pin}`;
}

export { chromiumCertificateArgument };
