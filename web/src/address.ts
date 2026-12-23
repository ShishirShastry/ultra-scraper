/** The website's addresses: "#search" is the tool, "#search?say=cafes in Pune" fills in its form, "#runs" holds the past runs. */
export interface Address { name: string; say: string }
export function readAddress(hash: string): Address {
  const [name, rest = ''] = hash.replace(/^#/, '').split(/\?(.*)/s)
  return { name, say: new URLSearchParams(rest).get('say') ?? '' }
}
export const addressNow = () => readAddress(location.hash)
export const onTool = (a: Address) => a.name === 'search' || a.name === 'runs'
export const searchFor = (sentence: string) => '#search?' + new URLSearchParams({ say: sentence })
