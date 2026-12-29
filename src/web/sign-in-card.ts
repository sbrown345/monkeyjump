import { type SignInRequest, valuesIn } from "../sim/sign-in.ts";
import { button, h } from "./debug/dom.ts";

const WEB = /^https?:\/\//i;
const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url);

// A page can't read where another site's tab ends up, so the player brings the address back.
export class SignInCard {
  readonly root = h("aside", { id: "signin", className: "values", hidden: true, ariaLabel: "Sign in" });

  constructor(private give: (values: Record<string, string>) => void) {}

  close() { this.root.hidden = true; }

  show(request: SignInRequest) {
    const { url, resultUrl, keys } = request, host = hostOf(url);
    const problem = h("p", { className: "wrong", hidden: true });
    const address = h("input", { placeholder: `${resultUrl}?…`, spellcheck: false, autocomplete: "off", ariaLabel: "The address the sign-in ended on" });
    const give = () => {
      problem.hidden = true;
      try {
        const values = valuesIn(address.value, request);
        this.close();
        this.give(values);
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        problem.textContent = `${why[0]!.toUpperCase()}${why.slice(1)}.`;
        problem.hidden = false;
        this.root.hidden = false;
      }
    };
    this.root.replaceChildren(
      h("h2", { textContent: "The app wants you to sign in" }),
      h("p", { textContent: "1. Sign in on this page, which opens in a new tab:" }),
      WEB.test(url) ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer", textContent: `Sign in at ${host}`, title: url }) : h("p", { className: "wrong", textContent: `${url} isn't a web address, so it can't be opened.` }),
      h("p", { textContent: `2. It ends on an address that starts with ${resultUrl}. That page may not load, which is fine. Copy the whole address and paste it here:` }),
      address,
      problem,
      h("div", { className: "buttons" }, button("Give it to the app", give), button("Not now", () => this.close())),
      h("p", { className: "small", textContent: `The app gets only ${new Intl.ListFormat("en-GB").format(keys.map(([name]) => name))} from it. A report or recording you save from this page holds them too, so don't share one from a real account.` }));
    address.addEventListener("keydown", (e) => { if (e.key === "Enter") give(); });
    this.root.hidden = false;
  }
}
