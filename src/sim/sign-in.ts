export const SIGN_IN_MODULES = ["Communications", "Authentication"] as const;
export type SignInModule = (typeof SIGN_IN_MODULES)[number];

// What makeOAuthRequest asked the phone for. keys: each name in the result page's address, and what the app calls it (valueToJson).
export interface SignInRequest { module: SignInModule; url: string; resultUrl: string; keys: [name: string, as: unknown][] }
export interface SignInMessage { module: SignInModule; values: [as: unknown, value: string][] }

const page = (address: string) => address.split(/[?#]/)[0]!.replace(/\/$/, "").toLowerCase();

// The values the app asked for, out of the address its sign-in ended on.
export function valuesIn(address: string, { resultUrl, keys }: SignInRequest): Record<string, string> {
  const given = address.trim();
  if (!/^[a-z][\w+.-]*:\/\//i.test(given)) throw new Error(`paste the whole address, starting with ${resultUrl}`);
  if (page(given) !== page(resultUrl)) throw new Error(`that isn't the page the sign-in ends on, ${resultUrl}`);
  const [, query = "", fragment = ""] = /^[^?#]*(?:\?([^#]*))?(?:#(.*))?$/s.exec(given)!;
  const found = new Map([...new URLSearchParams(query), ...new URLSearchParams(fragment)]);
  const values = Object.fromEntries(keys.flatMap(([name]) => (found.has(name) ? [[name, found.get(name)!]] : [])));
  if (Object.keys(values).length) return values;
  const refused = found.get("error_description") ?? found.get("error");
  throw new Error(`that address has none of the values the app asks for (${keys.map(([name]) => name).join(", ")})${refused ? `. It says: ${refused}` : ""}`);
}

export const answerTo = ({ module, keys }: SignInRequest, values: Record<string, string>): SignInMessage =>
  ({ module, values: keys.flatMap(([name, as]) => (values[name] === undefined ? [] : [[as, values[name]] as [unknown, string]])) });
