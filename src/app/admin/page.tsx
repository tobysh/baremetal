import { DashboardPage } from "./dashboard";
export { metadata } from "./dashboard";

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return <DashboardPage searchParams={searchParams} />;
}
