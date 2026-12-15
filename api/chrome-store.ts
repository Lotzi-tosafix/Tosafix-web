const parseCompactCount = (raw: string): number => {
  const cleaned = raw.replace(/[\u200e\u200f\s,+]/g, '');
  if (!cleaned) return 0;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)([KMB])?$/i);
  if (!match) {
    const digits = cleaned.replace(/\D/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }
  const base = parseFloat(match[1]);
  const suffix = match[2]?.toUpperCase();
  const multiplier = suffix === 'K' ? 1_000 : suffix === 'M' ? 1_000_000 : suffix === 'B' ? 1_000_000_000 : 1;
  return Math.round(base * multiplier);
};

const parseRatingsCount = (raw: string): number | null => {
  const cleaned = raw.replace(/[\u200e\u200f]/g, '').trim();
  if (!cleaned) return null;
  if (cleaned.includes('דירוג אחד') || /^one\s+rating$/i.test(cleaned)) {
    return 1;
  }
  const numMatch = cleaned.match(/([\d.,]+\s*[KMB]?)/i);
  if (!numMatch) return null;
  const count = parseCompactCount(numMatch[1]);
  return count > 0 ? count : null;
};

export default async function handler(req: any, res: any) {
  const id = req.query.id as string;
  if (!id) {
    return res.status(400).json({ error: 'Missing ID' });
  }

  if (!/^[a-p]{32}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid ID' });
  }

  try {
    const url = `https://chromewebstore.google.com/detail/${id}?hl=he`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36' }
    });
    if (!response.ok) {
      return res.status(404).json({ error: 'Not found on store' });
    }
    const html = await response.text();

    const headerBlockMatch =
      html.match(/<div class="NipEU">([\s\S]*?)<div class="kgmDH">/) ||
      html.match(/<section class="lwrbTd"[\s\S]*?<div class="kgmDH">/);
    const scopeHtml = headerBlockMatch ? (headerBlockMatch[1] || headerBlockMatch[0]) : html;

    const ratingMatch =
      scopeHtml.match(/<span[^>]*class="[^"]*\bVq0ZA\b[^"]*"[^>]*>([\d.]+)<\/span>/) ||
      scopeHtml.match(/(?:דירוג ממוצע של|Average rating)\s*([\d.]+)\s*(?:מתוך|out of)\s*5/);
    const rating = ratingMatch ? ratingMatch[1] : null;

    const ratingsCountMatch =
      scopeHtml.match(/<a[^>]*href="[^"]*\/reviews"[^>]*class="[^"]*\bOPaHCf\b[^"]*"[^>]*>([^<]+)<\/a>/i) ||
      scopeHtml.match(/<a[^>]*class="[^"]*\bOPaHCf\b[^"]*\bbFqprc\b[^"]*"[^>]*>([^<]+)<\/a>/i) ||
      scopeHtml.match(/<a[^>]*href="[^"]*\/reviews"[^>]*>([^<]+)<\/a>/i);
    const ratingCount = ratingsCountMatch ? parseRatingsCount(ratingsCountMatch[1]) : null;

    let users = 0;
    const usersMatch =
      scopeHtml.match(/<div[^>]*class="[^"]*\bx5MnV\b[^"]*"[^>]*>\s*<span[^>]*class="[^"]*\bMH16jb\b[^"]*"[^>]*>([^<]+)<\/span>\s*<span[^>]*class="[^"]*\bOPaHCf\b[^"]*"[^>]*>\s*(?:משתמשים|users)\s*<\/span>\s*<\/div>/i) ||
      scopeHtml.match(/<span[^>]*class="[^"]*\bMH16jb\b[^"]*"[^>]*>([^<]+)<\/span>\s*<span[^>]*class="[^"]*\bOPaHCf\b[^"]*"[^>]*>\s*(?:משתמשים|users)\s*<\/span>/i) ||
      html.match(/<div class="F9iKBc">.*?<\/a>([^<]+)<\/div>/) ||
      html.match(/<div class="F9iKBc">.*?([^>]+משתמשים|[^>]+users)<\/div>/);
    if (usersMatch && usersMatch[1]) {
      users = parseCompactCount(usersMatch[1]);
    }

    return res.status(200).json({
      rating,
      ratingCount,
      users: users ? `${users.toLocaleString()} משתמשים` : null,
      usersCount: users || null
    });
  } catch (e) {
    console.error("Error fetching extension", id, e);
    return res.status(500).json({ error: 'Server error' });
  }
}
