import Head from "next/head";
import { RulesView } from "@/features/rules/rules-view";

export default function RulesPage() {
  return (
    <>
      <Head>
        <title>Rules | Intraday</title>
      </Head>
      <RulesView />
    </>
  );
}
