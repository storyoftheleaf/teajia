// Small bike previews from Mario Antiques, Batuan Kaler, 27 Dec 2026.
// Round the pre-discount price to the nearest Rp10.000 (Rp5.000 below
// Rp30.000). These are guides only. Sales confirms the fare for the pin.
const estimates: Readonly<Record<string, number | null>> = {
  Amed: null,
  Bedugul: 150_000,
  Canggu: 80_000,
  Denpasar: 50_000,
  Gianyar: 30_000,
  Jimbaran: 120_000,
  Kintamani: 120_000,
  Klungkung: 70_000,
  Kuta: 100_000,
  Lovina: null,
  Mas: 15_000,
  'Nusa Dua': 130_000,
  'Padang Bai': 110_000,
  Sanur: 50_000,
  Sayan: 40_000,
  Seminyak: 80_000,
  Sidemen: 110_000,
  Sukawati: 15_000,
  Tabanan: 70_000,
  'Tanah Lot': 90_000,
  Tegallalang: 50_000,
  Ubud: 30_000,
  Uluwatu: 150_000,
  'Other area': null,
};

// Use the existing location field so an edited area also changes the request
// identity. The exact address or pin travels separately and stays private.
export const GO_SEND_AREAS = Object.entries(estimates).map(([name, estimateIdr]) => ({
  name, estimateIdr, location: `${name}, Bali, Indonesia`,
}));

export function goSendArea(location?: string | null) {
  return GO_SEND_AREAS.find(area => area.location === location);
}
