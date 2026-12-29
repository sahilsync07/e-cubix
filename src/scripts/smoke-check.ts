import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decodeAndParseStockJsonBytes } from '../lib/tally/decode-json-bytes';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cubix-smoke-'));
const tmpDb = path.join(tmpDir, 'local-db.json');
const port = process.env.SMOKE_PORT || '3109';
const env: NodeJS.ProcessEnv = {
  ...process.env,
  LOCAL_DB_PATH: tmpDb,
  PORT: port,
};

if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim();
  }
}

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const srv = spawn(process.execPath, [nextBin, 'start', '-p', port], {
  env,
  stdio: ['ignore', 'ignore', 'pipe'],
});
srv.stderr?.on('data', (d: Buffer) => process.stderr.write(`[srv] ${d.toString()}`));

async function waitReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return await r.json();
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not start in time');
}

async function run() {
  let exitCode = 0;
  try {
    const health = await waitReady();
    console.log('1. Health:', JSON.stringify(health));

    const unauth = await fetch(`http://127.0.0.1:${port}/api/catalog`);
    console.log('2. Unauth /api/catalog:', unauth.status);
    if (unauth.status !== 401) throw new Error('Expected 401 for unauthenticated catalog');

    const saPhone = env.SEED_SUPER_ADMIN_PHONE || '9999999999';
    const saPin = env.SEED_SUPER_ADMIN_PIN || '123456';
    const saLogin = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: saPhone, pin: saPin }),
    });
    if (saLogin.status !== 200) throw new Error(`Super Admin login failed: ${saLogin.status}`);
    const saBody = (await saLogin.json()) as { token?: string };
    if (!saBody.token) throw new Error('Expected Bearer token in login response for mobile app');
    const saCookie = saLogin.headers.get('set-cookie')!.split(';')[0];
    console.log('3. Super Admin login:', saLogin.status);

    const bearerSession = await fetch(`http://127.0.0.1:${port}/api/auth/session`, {
      headers: { Authorization: `Bearer ${saBody.token}` },
    });
    if (bearerSession.status !== 200) {
      throw new Error(`Bearer token session check failed: ${bearerSession.status}`);
    }
    console.log('3b. Bearer token session check:', bearerSession.status);

    const dcRes = await fetch(`http://127.0.0.1:${port}/api/admin/daily-code`, {
      headers: { Cookie: saCookie },
    });
    const dc = (await dcRes.json()) as { todayIst: string; todayCode: string };
    console.log('4. Daily code IST:', dc.todayIst, 'code:', dc.todayCode);

    const plantPhone = '9961289967';
    const badLogin = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: plantPhone, pin: '112233' }),
    });
    console.log('5. Plant Head without daily code:', badLogin.status);
    if (badLogin.status !== 401) throw new Error('Expected 401 without daily code');

    const okLogin = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: plantPhone, pin: '112233', dailyCode: dc.todayCode }),
    });
    if (okLogin.status !== 200) throw new Error(`Plant Head login failed: ${okLogin.status}`);
    const fawasCookie = okLogin.headers.get('set-cookie')!.split(';')[0];
    console.log('6. Plant Head login with daily code:', okLogin.status);

    const forbid = await fetch(`http://127.0.0.1:${port}/api/stock/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: fawasCookie },
      body: JSON.stringify({ plantId: 'risingstar', rawJson: [] }),
    });
    console.log('7. Cross-plant upload guard:', forbid.status);
    if (forbid.status !== 403) throw new Error('Expected 403 on unauthorized plant');

    const tallyPath = process.env.SMOKE_TALLY_PATH;
    const tally = tallyPath && fs.existsSync(tallyPath)
      ? (decodeAndParseStockJsonBytes(fs.readFileSync(tallyPath)) as {
          dspaccbody: { dspaccline: { dspstkinfo: { dspstkcl: Record<string, unknown> }[] }[] };
        })
      : {
          dspaccbody: {
            dspaccline: [
              {
                dspaccname: { dspdispname: 'CB 10276 IVORY 06/10 MRP559/-' },
                dspstkinfo: [{ dspstkcl: {} }],
              },
              {
                dspaccname: { dspdispname: 'CB 20086 GRN 10/12 MRP359/-' },
                dspstkinfo: [{ dspstkcl: {} }],
              },
            ],
          },
        };

    tally.dspaccbody.dspaccline[0].dspstkinfo[0].dspstkcl = { dspclqty: '50 PAIR' };
    tally.dspaccbody.dspaccline[1].dspstkinfo[0].dspstkcl = { dspclqty: '35 PAIR' };

    const pubRes = await fetch(`http://127.0.0.1:${port}/api/stock/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: fawasCookie },
      body: JSON.stringify({ plantId: 'eurostar', fileName: 'StkGrpSum.json', rawJson: tally }),
    });
    const pubData = (await pubRes.json()) as {
      preview: { totalRows: number; matchedImages: number; unmatchedImages: number };
    };
    console.log(
      '8. Publish Eurostar:',
      pubRes.status,
      'rows:',
      pubData.preview.totalRows,
      'matchedImages:',
      pubData.preview.matchedImages,
      'unmatched:',
      pubData.preview.unmatchedImages,
    );

    const catRes = await fetch(`http://127.0.0.1:${port}/api/catalog`, {
      headers: { Cookie: fawasCookie },
    });
    const catData = (await catRes.json()) as {
      totalCatalogStyles: number;
      items: {
        code: string;
        color: string;
        category: string;
        totalQty: number;
        plants: { plantName: string; qty: number }[];
        imageUrl: string | null;
      }[];
    };
    console.log('9. Live catalog styles:', catData.totalCatalogStyles);
    for (const item of catData.items) {
      console.log(
        '   Card:',
        item.code,
        item.color,
        item.category,
        'qty:',
        item.totalQty,
        'plants:',
        item.plants.map((p) => `${p.plantName}:${p.qty}`).join(','),
        'img:',
        item.imageUrl,
      );
    }
  } catch (err) {
    console.error(err);
    exitCode = 1;
  } finally {
    srv.kill('SIGKILL');
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    process.exit(exitCode);
  }
}

void run();
