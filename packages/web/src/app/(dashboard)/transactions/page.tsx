import { TopBar } from "@/components/layout/top-bar";
import { TransactionsTable } from "./transactions-table";

export default function TransactionsPage() {
  return (
    <>
      <TopBar title="Transactions" />
      <main className="flex-1 overflow-auto p-6">
        <TransactionsTable />
      </main>
    </>
  );
}
