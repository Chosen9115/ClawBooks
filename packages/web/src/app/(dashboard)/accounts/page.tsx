import { TopBar } from "@/components/layout/top-bar";
import { AccountsView } from "./accounts-view";

export default function AccountsPage() {
  return (
    <>
      <TopBar title="Accounts" />
      <main className="flex-1 overflow-auto p-6">
        <AccountsView />
      </main>
    </>
  );
}
