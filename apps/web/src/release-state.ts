import { z } from "zod";
import {
  isProductionDeployment,
  readDeploymentId,
  readReleaseConfigUrl,
} from "@/env.ts";

const RELEASE_STATE_FORM = /^(?:closed|verify|open):dpl_[A-Za-z0-9]+$/u;
const RELEASE_STATE = z.string().regex(RELEASE_STATE_FORM);
const TRAILING_SLASH = /\/$/u;
const CONFIG_READ_TIMEOUT_MS = 3000;

async function readReleaseState(): Promise<string | undefined> {
  const connection = readReleaseConfigUrl();
  if (connection === undefined) {
    return undefined;
  }
  try {
    const url = new URL(connection);
    const token = url.searchParams.get("token");
    if (url.origin !== "https://edge-config.vercel.com" || !token) {
      return undefined;
    }
    url.search = "";
    url.pathname = `${url.pathname.replace(TRAILING_SLASH, "")}/item/release`;
    const response = await fetch(url, {
      cache: "no-store",
      headers: { authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(CONFIG_READ_TIMEOUT_MS),
    });
    if (response.ok) {
      return RELEASE_STATE.safeParse(await response.json()).data;
    }
    await response.body?.cancel();
  } catch {
    // The connection URL holds a read token. Keep errors from fetch private.
  }
  return undefined;
}

interface ReleaseState {
  readonly deployment: string | undefined;
  readonly state: string | undefined;
}

// A production deployment with no usable config still needs to refuse writes.
async function releaseState(
  _request?: Request,
): Promise<ReleaseState | undefined> {
  if (!isProductionDeployment()) {
    return undefined;
  }
  return { deployment: readDeploymentId(), state: await readReleaseState() };
}

export type { ReleaseState };
export { releaseState };
