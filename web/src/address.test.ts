import { expect, test } from 'vitest'
import { onTool, readAddress, searchFor } from './address'
import { FILES, systemOf } from './files'

test('the search tool has its own address, with or without a sentence', () => {
  const at = readAddress(searchFor('cafés & bars in Pune?'))
  expect(at).toEqual({ name: 'search', say: 'cafés & bars in Pune?' })
  expect(onTool(at) && onTool(readAddress('#runs')) && onTool(readAddress('#search'))).toBe(true)
  expect(onTool(readAddress('')) || onTool(readAddress('#download'))).toBe(false)
})
test('the download section knows the visitor’s system, and phones have none', () => {
  expect(systemOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
  expect(systemOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac')
  expect(systemOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('')
  expect(systemOf('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
  expect(systemOf('Mozilla/5.0 (Linux; Android 16; Pixel)')).toBe('')
  for (const s of ['windows', 'mac', 'linux']) expect(FILES.some(f => f.name.toLowerCase().startsWith(s))).toBe(true)
})
