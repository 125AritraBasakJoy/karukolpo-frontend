const API_BASE = 'https://api.karukolpocrafts.com';
const SITE_ORIGIN = 'https://karukolpocrafts.com';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/assets/hero-banner.webp`;
/**
 * Only link previews and search engines read the tags of the first HTML. In a browser Angular sets them,
 * so people must not wait for the API here: that took a second on every product link.
 */
const CRAWLER =
  /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-|whatsapp|telegram|viber|skype|slack|discord|linkedin|pinterest|embedly|preview|lighthouse|googleother|google-/i;
const RESERVED_PRODUCT_SEGMENTS = new Set(['hot-deals', 'best-sellers', 'discount']);

interface SeoMeta {
  title: string;
  description: string;
  image: string;
  url: string;
  ogType: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtml(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 160) : fallback;
}

function resolveImageUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return DEFAULT_IMAGE;
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  let cleanPath = trimmed.startsWith('/') ? trimmed.substring(1) : trimmed;
  if (!cleanPath.startsWith('uploads/') && !cleanPath.startsWith('assets/')) {
    cleanPath = `uploads/${cleanPath}`;
  }
  return `${API_BASE}/${cleanPath}`;
}

function getImageCandidate(img: Record<string, unknown> | undefined): unknown {
  if (!img) return undefined;
  return (
    img['image_large'] ??
    img['image_medium'] ??
    img['image_thumb'] ??
    img['image_path'] ??
    img['image_url'] ??
    img['url']
  );
}

function pickProductImage(product: Record<string, unknown>): string {
  const images = Array.isArray(product['images']) ? product['images'] : [];
  const primary = images.find(
    (img): img is Record<string, unknown> =>
      !!img && typeof img === 'object' && Boolean((img as Record<string, unknown>)['is_primary'])
  );
  const first = images.find(
    (img): img is Record<string, unknown> => !!img && typeof img === 'object'
  );
  const candidate =
    getImageCandidate(primary) ??
    getImageCandidate(first) ??
    product['primary_image_url'] ??
    product['image_url'] ??
    product['imageUrl'] ??
    product['image'];
  return resolveImageUrl(candidate);
}

async function fetchProductMeta(ref: string): Promise<SeoMeta | null> {
  const res = await fetch(`${API_BASE}/products/${encodeURIComponent(ref)}`, {
    signal: AbortSignal.timeout(2500),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;

  const product = (await res.json()) as Record<string, unknown>;
  const name = typeof product['name'] === 'string' ? product['name'].trim() : '';
  if (!name) return null;

  const slug = typeof product['slug'] === 'string' && product['slug'].trim()
    ? product['slug'].trim()
    : ref;

  return {
    title: `${name} | Karukolpo`,
    description: stripHtml(product['description'], 'Handmade crafts from Karukolpo'),
    image: pickProductImage(product),
    url: `${SITE_ORIGIN}/products/${encodeURIComponent(slug)}`,
    ogType: 'product',
  };
}

async function fetchCategoryMeta(ref: string): Promise<SeoMeta | null> {
  const res = await fetch(`${API_BASE}/categories/${encodeURIComponent(ref)}`, {
    signal: AbortSignal.timeout(2500),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;

  const category = (await res.json()) as Record<string, unknown>;
  const name = typeof category['name'] === 'string' ? category['name'].trim() : '';
  if (!name) return null;

  const slug = typeof category['slug'] === 'string' && category['slug'].trim()
    ? category['slug'].trim()
    : ref;

  return {
    title: `${name} | Karukolpo Handicrafts`,
    description: `Browse authentic handcrafted ${name} from Bangladesh.`,
    image: DEFAULT_IMAGE,
    url: `${SITE_ORIGIN}/category/${encodeURIComponent(slug)}`,
    ogType: 'website',
  };
}

function replaceMetaTag(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): string {
  const escaped = escapeHtml(content);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*content=["'])[^"']*(["'][^>]*>)`,
    'i'
  );
  return html.replace(pattern, `$1${escaped}$2`);
}

function applySeoToHtml(html: string, meta: SeoMeta): string {
  let updated = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(meta.title)}</title>`
  );

  updated = replaceMetaTag(updated, 'name', 'description', meta.description);
  updated = replaceMetaTag(updated, 'property', 'og:type', meta.ogType);
  updated = replaceMetaTag(updated, 'property', 'og:url', meta.url);
  updated = replaceMetaTag(updated, 'property', 'og:title', meta.title);
  updated = replaceMetaTag(updated, 'property', 'og:description', meta.description);
  updated = replaceMetaTag(updated, 'property', 'og:image', meta.image);

  updated = replaceMetaTag(updated, 'property', 'twitter:url', meta.url);
  updated = replaceMetaTag(updated, 'property', 'twitter:title', meta.title);
  updated = replaceMetaTag(updated, 'property', 'twitter:description', meta.description);
  updated = replaceMetaTag(updated, 'property', 'twitter:image', meta.image);

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(meta.url)}"/>`;
  if (/<link\s+[^>]*rel=["']canonical["'][^>]*>/i.test(updated)) {
    updated = updated.replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/i, canonicalTag);
  } else {
    updated = updated.replace(/<\/head>/i, `  ${canonicalTag}\n</head>`);
  }

  return updated;
}

export default async function handler(
  request: Request,
  context: { next: () => Promise<Response> }
): Promise<Response> {
  const response = await context.next();
  if (!CRAWLER.test(request.headers.get('user-agent') ?? '')) {
    return response;
  }
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length !== 2) {
    return response;
  }

  const [section, rawRef] = segments;
  let ref: string;
  try {
    ref = decodeURIComponent(rawRef);
  } catch {
    return response;
  }

  if (!ref || (section === 'products' && RESERVED_PRODUCT_SEGMENTS.has(ref))) {
    return response;
  }

  try {
    const meta =
      section === 'products'
        ? await fetchProductMeta(ref)
        : section === 'category'
          ? await fetchCategoryMeta(ref)
          : null;

    if (!meta) {
      return response;
    }

    const html = await response.text();
    const updatedHtml = applySeoToHtml(html, meta);
    const headers = new Headers(response.headers);
    headers.delete('content-length');

    return new Response(updatedHtml, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return response;
  }
}
