import Head from "next/head";
import { InboxView } from "@/features/inbox/inbox-view";

export default function InboxPage() {
  return (
    <>
      <Head>
        <title>Inbox | Intraday</title>
      </Head>
      <InboxView />
    </>
  );
}
