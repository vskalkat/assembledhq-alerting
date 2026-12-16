import { QueryClientProvider } from "@tanstack/react-query";
import type { AppProps } from "next/app";
import { AppNavbar } from "@/components/navigation/app-navbar";
import { getQueryClient } from "@/lib/query/client";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <AppNavbar />
      <main>
        <Component {...pageProps} />
      </main>
    </QueryClientProvider>
  );
}
