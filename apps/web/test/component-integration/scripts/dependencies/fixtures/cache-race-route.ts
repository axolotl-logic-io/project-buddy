import { cacheTag, revalidateTag } from "next/cache";
import { connection } from "next/server";

const TAG = "test-value";
const NO_CONTENT = 204;

async function readValue(origin: string): Promise<string> {
  "use cache";
  cacheTag(TAG);
  const response = await fetch(origin, { cache: "no-store" });
  return response.text();
}

async function GET(request: Request): Promise<Response> {
  await connection();
  const origin = new URL(request.url).searchParams.get("origin");
  if (origin === null) {
    throw new Error("Missing the test value server");
  }
  return new Response(await readValue(origin));
}

function POST(): Response {
  revalidateTag(TAG, { expire: 0 });
  return new Response(null, { status: NO_CONTENT });
}

export { GET, POST };
