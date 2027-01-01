// The owner's choice (docs/development/CAPITALS.md): a game window's
// title and buttons in main words. The words come from the server and from
// this page as they are said inside a sentence ("Choose a creature"), so they
// are capitalized here, where they are drawn, and nowhere else.

import { Children, cloneElement, createContext, Fragment, isValidElement, useContext } from "react";
import type { ReactNode } from "react";
import { mainWords } from "../../base/words";
import { ManaText } from "../card/ManaCost";

/** The players' and cards' names in this game, which stay as they are written. */
export const OwnNames = createContext<readonly string[]>([]);

type Said = { children?: ReactNode; text?: string };

/** Every piece of text in [node], in order, as [write] gives it back, its costs as mana symbols; what stands in its own element is left alone. */
function pieces(node: ReactNode, write: (text: string) => string): ReactNode {
  return Children.map(node, (child) => {
    if (typeof child === "string") {
      const said = write(child);
      return said.includes("{") ? <ManaText text={said} /> : said;
    }
    if (typeof child === "number") return write(String(child));
    if (!isValidElement<Said>(child)) return child;
    if (child.type === Fragment) return <>{pieces(child.props.children, write)}</>;
    if (child.type === ManaText)
      return cloneElement(child, { text: write(child.props.text ?? "") });
    return child;
  });
}

function titled(node: ReactNode, names: readonly string[]): ReactNode {
  let count = 0;
  void pieces(node, (text) => (/\w/.test(text) && count++, text));
  let at = 0;
  return pieces(node, (text) => {
    if (!/\w/.test(text)) return text;
    at++;
    return mainWords(text, names, at === 1, at === count);
  });
}

/** [children] in main words; anything drawn inside its own element (a note under a button's word) is left alone. */
export function Titled({ children }: { children: ReactNode }) {
  return <>{titled(children, useContext(OwnNames))}</>;
}
