// Finds skin & hair clinics in Coimbatore with no website of their own, from the Google Places API (New).
// Run:  GOOGLE_PLACES_API_KEY=... node leads/find-clinics.mjs [target=300]
// Each page of results is one billed Places request (at most ~600 in a full run). It stops once the target is reached.
import { writeFileSync } from "node:fs";

const key = process.env.GOOGLE_PLACES_API_KEY;
if (!key) { console.error("Set GOOGLE_PLACES_API_KEY first."); process.exit(1); }
const target = Number(process.argv[2] || 300);

const KEYWORDS = ["skin clinic", "hair clinic", "dermatologist", "hair transplant clinic", "cosmetology clinic"];
const AREAS = ["RS Puram", "Gandhipuram", "Peelamedu", "Saibaba Colony", "Ganapathy", "Saravanampatti", "Singanallur", "Ramanathapuram",
  "Race Course", "Tatabad", "Town Hall", "Ukkadam", "Vadavalli", "Thudiyalur", "Kovaipudur", "Kuniyamuthur", "Sundarapuram", "Podanur",
  "Kavundampalayam", "Hope College", "Kalapatti", "Ondipudur", "Sulur", "Selvapuram", "Kurichi", "Eachanari", "Perur", "Vilankurichi",
  "Ramnagar", "Sitra", "Kinathukadavu", "Karamadai", "Periyanaickenpalayam", "Annur", "Mettupalayam", "Pollachi", "Trichy Road", "Avinashi Road",
  "Mettupalayam Road", "Sathy Road"];
const FIELDS = ["id", "displayName", "formattedAddress", "nationalPhoneNumber", "websiteUri", "googleMapsUri", "rating", "userRatingCount", "businessStatus", "primaryTypeDisplayName"]
  .map((name) => `places.${name}`).concat("nextPageToken").join(",");
// A social or directory page is not a website of their own.
const NOT_OWN = /(^|\.)(facebook\.com|instagram\.com|youtube\.com|wa\.me|whatsapp\.com|linktr\.ee|justdial\.com|practo\.com|lybrate\.com|indiamart\.com|sulekha\.com|google\.com|business\.site)$/i;
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ""; } };
const RELEVANT = /skin|hair|derma|cosmet|tricho|aesthet|laser|cutis|scalp/i;
const SALON = /salon|parlou?r|barber|spa\b|academy|store|shop|wig/i;

async function search(textQuery, pageToken) {
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({ textQuery, pageSize: 20, regionCode: "IN", ...(pageToken ? { pageToken } : {}),
      locationRestriction: { rectangle: { low: { latitude: 10.6, longitude: 76.75 }, high: { latitude: 11.35, longitude: 77.3 } } } }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Google answered ${response.status}`);
  return data;
}

const seen = new Set();
const leads = [];
let requests = 0;
outer: for (const keyword of KEYWORDS) {
  for (const area of AREAS) {
    let token;
    do {
      const data = await search(`${keyword} in ${area}, Coimbatore`, token);
      requests += 1;
      for (const place of data.places ?? []) {
        if (seen.has(place.id)) continue;
        seen.add(place.id);
        const name = place.displayName?.text ?? "";
        const type = place.primaryTypeDisplayName?.text ?? "";
        if (place.businessStatus && place.businessStatus !== "OPERATIONAL") continue;
        if (!RELEVANT.test(`${name} ${type}`) || SALON.test(`${name} ${type}`)) continue;
        const host = hostOf(place.websiteUri);
        if (host && !NOT_OWN.test(host)) continue;
        leads.push([name, type, place.formattedAddress, place.nationalPhoneNumber, place.websiteUri ? `Only a ${host} page` : "None on Google", place.rating, place.userRatingCount, place.googleMapsUri]);
        if (leads.length >= target) break outer;
      }
      token = data.nextPageToken;
    } while (token);
  }
  console.log(`${keyword}: ${leads.length} clinics without a website so far`);
}
const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const rows = [["Clinic", "Type", "Address", "Phone", "Website", "Rating", "Reviews", "Google Maps"], ...leads];
writeFileSync(new URL("./coimbatore-no-website.csv", import.meta.url), "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\n"));
console.log(`${leads.length} clinics without a website, from ${seen.size} places and ${requests} requests → leads/coimbatore-no-website.csv`);
