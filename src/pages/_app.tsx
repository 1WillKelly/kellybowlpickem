import { type AppType } from "next/app";
import { type Session } from "next-auth";
import { SessionProvider } from "next-auth/react";

import { trpc } from "../utils/trpc";

import "../styles/globals.css";
import Script from "next/script";
import { Inter } from "next/font/google";
import { useEffect } from "react";
import { markHydrated } from "utils/hydrated";

// Self-hosted and preloaded, with a size-matched fallback, so text doesn't
// reflow when the font arrives.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const MyApp: AppType<{ session: Session | null }> = ({
  Component,
  pageProps: { session, ...pageProps },
}) => {
  useEffect(markHydrated, []);
  return (
    <SessionProvider session={session}>
      <style jsx global>{`
        :root {
          --font-inter: ${inter.style.fontFamily};
        }
      `}</style>
      {process.env.NODE_ENV === "production" && (
        <Script
          defer
          src="https://umami.ndella.com/script.js"
          data-website-id="2a130eb1-8e27-4fca-940e-d6ea925d097b"
        />
      )}

      <Component {...pageProps} />
    </SessionProvider>
  );
};

export default trpc.withTRPC(MyApp);
