import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import React from "react";
import { trpc } from "utils/trpc";
import FootballLogoMark from "../../assets/images/football.svg";
import styles from "./index.module.scss";

const NavItems: { title: string; closedTitle?: string; url: string }[] = [
  { title: "Standings", url: "/" },
  { title: "Teams", url: "/teams" },
  { title: "Make Picks", closedTitle: "My Picks", url: "/play" },
];

const AdminNavItems = [
  { title: "Overview", url: "/admin" },
  { title: "Entries", url: "/admin/participants" },
  { title: "Picks grid", url: "/admin/picks-grid" },
  { title: "Games", url: "/admin/games" },
];

const Nav: React.FC = () => {
  const { pathname } = useRouter();
  const { data: session } = useSession();
  const { data: isAdmin } = trpc.admin.isAdmin.useQuery(undefined, {
    retry: false,
    enabled: !!session,
  });
  const { data: status } = trpc.entry.status.useQuery(undefined, {
    staleTime: 60 * 1000,
  });
  const picksClosed = status?.picksOpen === false;

  return (
    <>
      <nav className={styles["primary-nav"]}>
        <Link href="/">
          <Image
            src={FootballLogoMark.src}
            alt="Football"
            width={41}
            height={26}
            className={styles["logo-mark"]}
          />
        </Link>
        <ul>
          {[
            ...NavItems,
            // Extras reveal picks, so they appear once picks are public.
            ...(picksClosed || isAdmin?.ok
              ? [{ title: "Extras", url: "/extras" }]
              : []),
          ].map(({ title, closedTitle, url }: typeof NavItems[number]) => (
            <li key={url}>
              <Link
                href={url}
                className={` ${styles["nav-item"]} ${
                  pathname === url || pathname.startsWith(`${url}/`)
                    ? styles.active
                    : styles.inactive
                }`}
              >
                {picksClosed && closedTitle ? closedTitle : title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {session?.user && isAdmin?.ok && (
        <div className={styles["external-admin-nav"]}>
          <p>{session.user?.email} (Admin)</p>
          <ul>
            {AdminNavItems.map(({ title, url }) => (
              <li key={url}>
                <Link href={url}>{title}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
};

export default Nav;
