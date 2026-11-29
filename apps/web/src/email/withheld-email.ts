// An email the site was asked for and chose not to send, such as a sign-in
// link past its rate limit. Resend is told nothing; the end-to-end tests'
// outbox keeps a note of it, so a test can see the request's work finish
// with no email.
import { writeWithheldToOutbox } from "@/email/outbox.ts";
import { readEmailOutboxDir, readEmailTransport } from "@/env.ts";

// Records that no email was sent to the address. With EMAIL_TRANSPORT
// "outbox", the note joins the outbox after every email sent before it.
export async function withholdEmail(to: string): Promise<void> {
  if (readEmailTransport() === "outbox") {
    await writeWithheldToOutbox(to, readEmailOutboxDir());
  }
}
