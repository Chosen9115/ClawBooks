import Anthropic from "@anthropic-ai/sdk";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

export interface OcrResult {
  vendor: string;
  date: string;
  amount: number;
  currency: string;
  items: Array<{ description: string; amount: number }>;
  rawText: string;
}

export async function extractReceiptData(
  filePath: string,
  apiKey: string,
): Promise<OcrResult> {
  const client = new Anthropic({ apiKey });
  const imageData = await readFile(filePath);
  const ext = extname(filePath).toLowerCase();

  const mediaType =
    ext === ".png"
      ? "image/png"
      : ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".gif"
          ? "image/gif"
          : ext === ".webp"
            ? "image/webp"
            : "image/jpeg";

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType,
              data: imageData.toString("base64"),
            },
          },
          {
            type: "text",
            text: `Extract receipt data from this image. Return JSON only, no markdown:
{
  "vendor": "store name",
  "date": "YYYY-MM-DD",
  "amount": 0.00,
  "currency": "USD",
  "items": [{"description": "item", "amount": 0.00}],
  "rawText": "full text from receipt"
}`,
          },
        ],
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
