import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { classifyCategory, IMAGEKIT_BASE } from '@/lib/constants';
import { parseImageKitFileName } from '@/lib/imagekit/sync-and-match';
import { getStore } from '@/lib/store';

function verifyImageKitSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.IMAGEKIT_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  // Support standard HMAC-SHA1 or HMAC-SHA256 hex/base64 signatures
  const expectedSha1 = crypto.createHmac('sha1', secret).update(rawBody).digest('hex');
  const expectedSha256 = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const cleaned = signatureHeader.replace(/^sha256=|^sha1=/i, '').trim();

  for (const candidate of [expectedSha1, expectedSha256]) {
    const a = Buffer.from(cleaned, 'utf8');
    const b = Buffer.from(candidate, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get('x-ik-signature') || req.headers.get('webhook-signature');

  if (!verifyImageKitSignature(rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid or missing webhook signature' }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      type?: string;
      data?: {
        fileId?: string;
        name?: string;
        url?: string;
        filePath?: string;
      };
    };

    const folder = process.env.IMAGEKIT_FOLDER || '/cubix';
    const fileData = event.data;
    if (!fileData?.fileId) return NextResponse.json({ ok: true, ignored: true });

    const db = await getStore();

    if (event.type === 'file.deleted') {
      await db.deleteImageCatalogByFileId(fileData.fileId);
      return NextResponse.json({ ok: true, deleted: fileData.fileId });
    }

    if (
      (event.type === 'file.created' || event.type === 'file.updated') &&
      fileData.name &&
      (!fileData.filePath || fileData.filePath.startsWith(folder))
    ) {
      const parsed = parseImageKitFileName(fileData.name);
      if (!parsed) return NextResponse.json({ ok: true, skipped: 'Unrecognized filename' });

      const cleanUrl = (fileData.url || `${IMAGEKIT_BASE}${folder}/${fileData.name}`).split('?')[0];
      await db.upsertImageCatalogEntry({
        id: fileData.fileId,
        fileId: fileData.fileId,
        fileName: fileData.name,
        code: parsed.code,
        color: parsed.color,
        normCode: parsed.normCode,
        normColor: parsed.normColor,
        cat: classifyCategory(parsed.code),
        variantIndex: parsed.variantIndex,
        url: cleanUrl,
        source: 'imagekit',
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, indexed: cleanUrl });
    }

    return NextResponse.json({ ok: true, ignored: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook processing failed' },
      { status: 400 },
    );
  }
}
