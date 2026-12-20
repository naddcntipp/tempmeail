import { db, must } from "./db";

export type PublicStats = {
  mailboxes_created: number; emails_received: number; active_mailboxes: number; domains: number;
  mailboxes_24h: number; emails_24h: number;
  daily: { day: string; mailboxes: number; emails: number }[];
};

export async function getPublicStats(): Promise<PublicStats | null> {
  try {
    return must(await db().rpc("public_stats")) as unknown as PublicStats;
  } catch {
    return null;
  }
}
