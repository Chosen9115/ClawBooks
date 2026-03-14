import { TopBar } from "@/components/layout/top-bar";
import { DashboardContent } from "../dashboard-content";

export default function DashboardPage() {
  return (
    <>
      <TopBar title="Dashboard" />
      <main className="flex-1 overflow-auto p-6">
        <DashboardContent />
      </main>
    </>
  );
}
