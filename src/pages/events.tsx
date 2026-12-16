import Head from "next/head";
import { EventLog } from "@/features/events/event-log";

export default function EventsPage() {
  return (
    <>
      <Head>
        <title>Events | Intraday</title>
      </Head>
      <EventLog />
    </>
  );
}
