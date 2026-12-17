import Head from "next/head";
import { QueueHealthView } from "@/features/queue-health/queue-health-view";

export default function QueueHealthPage() {
  return (
    <>
      <Head>
        <title>Queue Health | Intraday</title>
      </Head>
      <QueueHealthView />
    </>
  );
}
