/**
 * An id as one part of a server address. Ids come from the page's own address
 * too, where a link can put anything: it can never reach another address.
 */
export const pathPart = (id: string) =>
  id === "" || id === "." || id === ".." ? "none" : encodeURIComponent(id);
