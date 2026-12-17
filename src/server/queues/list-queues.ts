import type { QueueListType } from "@/api/queues/queue-list-contract";
import { getDb } from "@/server/db";
import { queues } from "@/server/db/schema";

export async function listQueues(): Promise<QueueListType> {
  return getDb()
    .select({ id: queues.id, name: queues.name })
    .from(queues)
    .orderBy(queues.name, queues.id);
}
