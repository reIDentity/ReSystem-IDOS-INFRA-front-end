/** Short, complete descriptions for project cards: each fits in two lines without being cut off. */
const CARD_DESCRIPTIONS: Record<string, string> = {
  "d940abd9-257c-4776-9bd3-38cf07208476": "Identity operating system for access, trust and connected services.", // IDOS
  "ec716296-1b87-4df7-aa87-8e645ceffbee": "Multi-currency stablecoins pegged to USD, EUR, GBP and more.", // INFRA Global
};

export function cardDescription(project: { id: string; description?: string | null }): string {
  return CARD_DESCRIPTIONS[project.id.toLowerCase()] ?? project.description ?? "";
}
