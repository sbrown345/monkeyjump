export interface Words {
  text: string;
  bold: boolean;
}

export function boldParts(text: string): Words[] {
  const parts = text.split("**");
  if (parts.length % 2 === 0) throw new Error(`"${text}" has a ** without its partner: put ** on both sides of the bold words`);
  return parts.map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((part) => part.text);
}

export const withoutBold = (text: string) => boldParts(text).map((part) => part.text).join("");
