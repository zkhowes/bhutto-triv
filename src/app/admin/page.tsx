import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-auth";
import Dashboard from "./Dashboard";

export default async function AdminPage() {
  const { error } = await requireSuperAdmin();
  if (error?.status === 401) redirect("/");
  if (error) return <main className="p-8"><h1>Access Denied</h1><Link href="/">Return home</Link></main>;
  return <Dashboard />;
}
