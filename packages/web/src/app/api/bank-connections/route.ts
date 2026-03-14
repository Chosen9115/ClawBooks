import { NextResponse } from "next/server";
import { join } from "node:path";
import {
  loadConnections,
  saveConnection,
  removeConnection,
  exchangeToken,
  fetchAccounts,
} from "@clawbooks/core";
import { getWorkspacePath } from "@/lib/workspace";

function getConnectionsPath(): string {
  return join(getWorkspacePath(), ".clawbooks", "connections.yaml");
}

/**
 * GET /api/bank-connections
 * List all configured bank connections.
 */
export async function GET() {
  try {
    const connections = await loadConnections(getConnectionsPath());
    return NextResponse.json({ connections });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load connections" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/bank-connections
 * Create a new bank connection.
 *
 * Body: { setupToken: string, name: string, mappedAccount: string }
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { setupToken, name, mappedAccount } = body;

    if (!setupToken || !name || !mappedAccount) {
      return NextResponse.json(
        { error: "Missing required fields: setupToken, name, mappedAccount" },
        { status: 400 },
      );
    }

    // Exchange the setup token for an access URL
    const accessUrl = await exchangeToken(setupToken);

    // Verify the connection works by fetching accounts
    const accountSet = await fetchAccounts(accessUrl);

    // Generate a stable ID from the connection name
    const id = `sfin_${Date.now().toString(36)}`;

    const connection = {
      id,
      provider: "simplefin" as const,
      name,
      accessUrl,
      mappedAccount,
      lastSync: undefined,
      status: "active" as const,
    };

    await saveConnection(getConnectionsPath(), connection);

    // Return the connection (without the access URL) and discovered accounts
    const { accessUrl: _removed, ...safeConnection } = connection;
    return NextResponse.json({
      connection: safeConnection,
      discoveredAccounts: accountSet.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        org: a.org.name,
        balance: a.balance,
        currency: a.currency,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create connection" },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/bank-connections
 * Remove a bank connection.
 *
 * Body: { id: string }
 */
export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing required field: id" }, { status: 400 });
    }

    await removeConnection(getConnectionsPath(), id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to remove connection" },
      { status: 500 },
    );
  }
}
