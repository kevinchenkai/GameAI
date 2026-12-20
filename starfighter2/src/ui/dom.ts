export const element = (id: string) => document.getElementById(id)!
export const button = (id: string) => element(id) as HTMLButtonElement
export function label(id: string, text: string) {
  const node = element(id)
  if (node.textContent !== text) node.textContent = text
}
