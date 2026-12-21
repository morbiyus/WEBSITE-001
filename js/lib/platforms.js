// VAZEDGAME — the platforms of the catalog. PUBG Mobile and
// Delta Force are on sale; the rest are announced so the shelf is ready when they open. To open one, set its
// status to 'live' and give it a panel in js/views/catalog.js.
//
// glyph: the small drawing on the platform's tile (no game artwork):
//   coin = in-game currency, gem = diamonds, card = gift card, disc = games.

export const PLATFORMS = [
  {
    slug: 'pubg-mobile', name: 'PUBG Mobile', product: 'UC paketləri', glyph: 'coin', status: 'live',
  },
  {
    slug: 'delta-force', name: 'Delta Force', product: 'Delta Coin paketləri', glyph: 'coin', status: 'live',
  },
  {
    slug: 'reqemsal', name: 'Rəqəmsal oyunlar', product: 'PC və konsol oyunları', glyph: 'disc', status: 'live',
    blurb: 'Oyun açarları və hesab üçün rəqəmsal oyunlar.',
  },
  {
    slug: 'free-fire', name: 'Free Fire', product: 'Almaz paketləri', glyph: 'gem', status: 'soon',
    blurb: 'Oyun ID-si ilə almaz yükləmə.',
  },
  {
    slug: 'mobile-legends', name: 'Mobile Legends', product: 'Almaz paketləri', glyph: 'gem', status: 'soon',
    blurb: 'Oyun və server ID-si ilə almaz yükləmə.',
  },
  {
    slug: 'valorant', name: 'Valorant', product: 'VP paketləri', glyph: 'coin', status: 'soon',
    blurb: 'Riot hesabı üçün Valorant Points.',
  },
  {
    slug: 'roblox', name: 'Roblox', product: 'Robux', glyph: 'coin', status: 'soon',
    blurb: 'Hesaba Robux yükləmə və hədiyyə kartları.',
  },
  {
    slug: 'steam', name: 'Steam', product: 'Cüzdan kartları', glyph: 'card', status: 'soon',
    blurb: 'Steam cüzdanını artırmaq üçün kodlar.',
  },
  {
    slug: 'playstation', name: 'PlayStation', product: 'PSN kartları', glyph: 'card', status: 'soon',
    blurb: 'PlayStation Store hədiyyə kartları və abunələr.',
  },
];

export const DEFAULT_PLATFORM = 'pubg-mobile';

export function platformBySlug(slug) {
  return PLATFORMS.find((p) => p.slug === slug) || null;
}
