import React from "react";
import { useSession } from "next-auth/react";
import Head from "next/head";
import AdminNav from "components/navigation/AdminNav";
import FullScreenLoading from "components/FullScreenLoading";
import {
  AdminErrorScreen,
  AdminSignInScreen,
  NotAdminScreen,
} from "components/admin/AccessScreens";
import { ToastProvider } from "components/admin/toast";
import { trpc } from "utils/trpc";

interface AdminLayoutProps {
  /** Page name for the browser tab, e.g. "Entries". */
  title?: string;
  /** Let wide pages (picks grid) use the full window width. */
  fullWidth?: boolean;
}

const AdminLayout: React.FC<React.PropsWithChildren<AdminLayoutProps>> = ({
  children,
  title,
  fullWidth,
}) => {
  const { status, data: session } = useSession();
  const adminCheck = trpc.admin.isAdmin.useQuery(undefined, {
    enabled: status === "authenticated",
    retry: false,
    refetchOnWindowFocus: false,
  });

  const content = () => {
    if (status === "loading") {
      return <FullScreenLoading />;
    }
    if (status === "unauthenticated") {
      return <AdminSignInScreen />;
    }
    if (adminCheck.isLoading) {
      return <FullScreenLoading />;
    }
    if (adminCheck.error) {
      const code = adminCheck.error.data?.code;
      if (code === "FORBIDDEN") {
        return <NotAdminScreen email={session?.user?.email} />;
      }
      if (code === "UNAUTHORIZED") {
        return <AdminSignInScreen />;
      }
      return (
        <AdminErrorScreen
          message={adminCheck.error.message}
          onRetry={() => adminCheck.refetch()}
        />
      );
    }

    return (
      <ToastProvider>
        <div className="min-h-screen bg-header-bg">
          <AdminNav />
          <main
            className={`mx-auto px-4 py-6 sm:px-6 lg:py-8 ${
              fullWidth ? "max-w-none" : "max-w-7xl"
            }`}
          >
            {children}
          </main>
        </div>
      </ToastProvider>
    );
  };

  return (
    <>
      <Head>
        <title>
          {title ? `${title} · Bowl Pick'em Admin` : "Bowl Pick'em Admin"}
        </title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      {content()}
    </>
  );
};

export default AdminLayout;
