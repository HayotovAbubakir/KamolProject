import assert from 'node:assert/strict'
import test from 'node:test'
import { detectRequestCountry } from '../src/country.js'
import { normalizeUzPhone } from '../src/phone.js'

test('uses the country Cloudflare detected for the request', () => {
  assert.equal(detectRequestCountry({ cf: { country: 'UZ' } }), 'UZ')
  assert.equal(detectRequestCountry({ cf: { country: 'us' } }), 'US')
})

test('does not trust missing or unknown edge country values', () => {
  assert.equal(detectRequestCountry({ cf: { country: 'XX' } }), '')
  assert.equal(detectRequestCountry({ cf: { country: 'invalid' } }), '')
  assert.equal(detectRequestCountry({}), '')
})

test('SMS recipients must be valid Uzbekistan mobile numbers', () => {
  assert.equal(normalizeUzPhone('+998 90 123 45 67'), '+998901234567')
  assert.equal(normalizeUzPhone('+1 202 555 0143'), null)
  assert.equal(normalizeUzPhone('+44 20 7946 0958'), null)
})
