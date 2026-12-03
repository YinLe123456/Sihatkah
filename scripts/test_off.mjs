// Replicate the exact function code path for 9556023331597
const OFF_BARCODE_URL = 'https://world.openfoodfacts.org/api/v2/product'
const barcode = '9556023331597'
const url = `${OFF_BARCODE_URL}/${encodeURIComponent(barcode)}.json`
console.log('URL:', url)
const res = await fetch(url, { headers: { 'User-Agent': 'Sihatkah/1.0 (health tracking app)' } })
console.log('status:', res.status)
const data = await res.json()
console.log('status field:', data.status, '| has product:', !!data.product)
