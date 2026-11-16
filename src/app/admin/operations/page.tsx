import { DashboardPage } from "../dashboard";

export const metadata = { title: "Admin: operations", robots: { index: false, follow: false } };

export default function OperationsPage({ searchParams }: PageProps<"/admin/operations">) {
  return <DashboardPage searchParams={searchParams} operations />;
}
