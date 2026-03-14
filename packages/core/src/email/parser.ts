import Anthropic from "@anthropic-ai/sdk";

export interface ParsedEmailReceipt {
  from: string;
  subject: string;
  date: string;
  vendor: string;
  amount: number;
  currency: string;
  rawBody: string;
}

export async function parseEmailReceipt(
  emailText: string,
  apiKey: string,
): Promise<ParsedEmailReceipt> {
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Extract receipt/purchase data from this email. Return JSON only:
{"from":"","subject":"","date":"YYYY-MM-DD","vendor":"","amount":0.00,"currency":"USD","rawBody":""}

Email:
${emailText}`,
      },
    ],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";
  const jsonStr = text
    .replace(/```json?\n?/g, "")
    .replace(/```/g, "")
    .trim();
  return JSON.parse(jsonStr);
}
