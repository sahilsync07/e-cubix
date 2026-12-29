import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import {
  extractBearerToken,
  getDailyAccessCode,
  getIstDateString,
  hashPin,
  normalizePhone,
  signSessionToken,
  verifyDailyAccessCode,
  verifyPin,
  verifySessionToken,
} from '../src/lib/auth/crypto';
import { aggregatePlantStock } from '../src/lib/catalog/aggregate';
import { loadImageKitSeedCatalog } from '../src/lib/imagekit/seed';
import { linkStockItemsToImages, parseImageKitFileName } from '../src/lib/imagekit/sync-and-match';
import { localStore } from '../src/lib/store/local-store';
import { decodeAndParseStockJsonBytes } from '../src/lib/tally/decode-json-bytes';
import { parseStockJson, parseTallyDisplayName } from '../src/lib/tally/parser';

describe('TallyPrime StkGrpSum parser & color normalization', () => {
  it('parses TallyPrime display names with abbreviations, sizes, and MRP', () => {
    const a = parseTallyDisplayName('CB 24078 BLK 04/08 MRP367/-');
    assert.deepEqual(a, {
      code: '24078',
      rawColor: 'BLK',
      color: 'black',
      sizeRange: '04/08',
      mrp: 367,
    });

    const b = parseTallyDisplayName('CB 50433 CHIKKU 05/09 MRP349/-');
    assert.equal(b?.color, 'chiku');
    assert.equal(b?.sizeRange, '05/09');

    const c = parseTallyDisplayName('CB 24140 GRP 04/08 MRP359/-');
    assert.equal(c?.color, 'grape');

    const d = parseTallyDisplayName('CB 74020 GOLD 10/13 MRP299/-');
    assert.equal(d?.code, '74020');
    assert.equal(d?.sizeRange, '10/13');
    assert.equal(d?.mrp, 299);
  });

  it('extracts quantities from dspstkcl and defaults empty dspstkcl to 0', () => {
    const payload = {
      dspaccbody: {
        dspaccline: [
          {
            dspaccname: { dspdispname: 'CB 20086 GRN 10/12 MRP359/-' },
            dspstkinfo: [{ dspstkcl: { dspclqty: '45 PAIR' } }],
          },
          {
            dspaccname: { dspdispname: 'CB 50522 OLV 05/09 MRP389/-' },
            dspstkinfo: [{ dspstkcl: { dspstkclq: 120 } }],
          },
          {
            dspaccname: { dspdispname: 'CB 21521 BLACK 05/09 MRP318/-' },
            dspstkinfo: [{ dspstkcl: {} }],
          },
        ],
      },
    };

    const parsed = parseStockJson(payload);
    assert.equal(parsed.sourceFormat, 'tally_stkgrpsum');
    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.items[0].color, 'green');
    assert.equal(parsed.items[0].qty, 45);
    assert.equal(parsed.items[0].category, 'Women XL');
    assert.equal(parsed.items[1].color, 'olive');
    assert.equal(parsed.items[1].qty, 120);
    assert.equal(parsed.items[2].qty, 0);
    assert.equal(parsed.items[2].warnings.length, 1);
  });

  it('decodes TallyPrime UTF-16 LE BOM JSON buffers cleanly', () => {
    const jsonText = JSON.stringify({
      dspaccbody: {
        dspaccline: [
          {
            dspaccname: { dspdispname: 'CB 10276 IVORY 06/10 MRP559/-' },
            dspstkinfo: [{ dspstkcl: { dspclqty: '12 PAIR' } }],
          },
        ],
      },
    });
    const utf16Payload = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(jsonText, 'utf16le')]);
    const decodedObj = decodeAndParseStockJsonBytes(utf16Payload);
    const parsed = parseStockJson(decodedObj);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].code, '10276');
    assert.equal(parsed.items[0].qty, 12);
  });
});

describe('ImageKit auto-linker', () => {
  it('parses multi-variant filenames including -_2_.jpg and multi-word colors', () => {
    const p1 = parseImageKitFileName('74020-gold-_2_.jpg');
    assert.equal(p1?.normCode, '74020');
    assert.equal(p1?.normColor, 'gold');
    assert.equal(p1?.variantIndex, 2);

    const p2 = parseImageKitFileName('12020-sky-blue.jpg');
    assert.equal(p2?.normColor, 'sky blue');
  });

  it('auto-links Tally items to the 2,012 seeded ImageKit URLs and prefers XL variants for XL sizes', () => {
    const catalog = loadImageKitSeedCatalog();
    assert.ok(catalog.length >= 2000, `Expected >=2000 seed images, got ${catalog.length}`);

    const parsed = parseStockJson({
      dspaccbody: {
        dspaccline: [
          {
            dspaccname: { dspdispname: 'CB 20086 GRN 10/12 MRP359/-' },
            dspstkinfo: [{ dspstkcl: { dspclqty: '30 PAIR' } }],
          },
          {
            dspaccname: { dspdispname: 'CB 74020 GOLD 10/13 MRP299/-' },
            dspstkinfo: [{ dspstkcl: { dspclqty: '18 PAIR' } }],
          },
          {
            dspaccname: { dspdispname: 'CB 99999 FOSSIL 05/09 MRP499/-' },
            dspstkinfo: [{ dspstkcl: { dspclqty: '12 PAIR' } }],
          },
        ],
      },
    });

    const linked = linkStockItemsToImages(parsed.items, catalog, []);
    assert.equal(linked[0].imageUrl, 'https://ik.imagekit.io/sbesfskil/cubix/20086-green.jpg');
    assert.equal(linked[0].matchType, 'exact');

    assert.equal(linked[1].imageUrl, 'https://ik.imagekit.io/sbesfskil/cubix/74020-gold-_2_.jpg');
    assert.equal(linked[1].matchType, 'xl_variant');
    assert.ok(linked[1].galleryUrls.includes('https://ik.imagekit.io/sbesfskil/cubix/74020-gold.jpg'));

    assert.equal(linked[2].imageUrl, null);
    assert.equal(linked[2].matchType, 'none');
  });
});

describe('Auth, PIN hashing, 365-day IST daily code & session tokens', () => {
  it('normalizes Indian mobile numbers and verifies scrypt PIN hashes', () => {
    assert.equal(normalizePhone('+91 99612-89967'), '9961289967');
    assert.equal(normalizePhone('09562805309'), '9562805309');

    const h = hashPin('445566');
    assert.equal(verifyPin('445566', h), true);
    assert.equal(verifyPin('000000', h), false);
  });

  it('rotates 6-digit daily code per IST date and verifies securely', () => {
    const day1 = getDailyAccessCode('2026-12-29');
    const day2 = getDailyAccessCode('2026-12-30');
    assert.match(day1, /^[1-9]\d{5}$/);
    assert.match(day2, /^[1-9]\d{5}$/);
    assert.notEqual(day1, day2);

    const fixedDate = new Date('2026-12-29T10:00:00+05:30');
    const todayCode = getDailyAccessCode(getIstDateString(fixedDate));
    assert.equal(verifyDailyAccessCode(todayCode, fixedDate), true);
    assert.equal(verifyDailyAccessCode('000000', fixedDate), false);
  });

  it('signs and verifies session tokens while rejecting tampered tokens', () => {
    const token = signSessionToken('user-123', 3);
    const verified = verifySessionToken(token);
    assert.equal(verified?.uid, 'user-123');
    assert.equal(verified?.tv, 3);
    assert.equal(verifySessionToken(token + 'x'), null);
    assert.equal(extractBearerToken(`Bearer ${token}`), token);
    assert.equal(extractBearerToken('Basic abc'), null);
  });
});

describe('Multi-plant isolation, aggregation & rollback', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecubix-test-'));
  const tempDbPath = path.join(tempDir, 'local-db.json');
  process.env.LOCAL_DB_PATH = tempDbPath;

  after(() => {
    delete process.env.LOCAL_DB_PATH;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('isolates plant uploads, aggregates total & plant-wise stock, and rolls back cleanly', async () => {
    const catalog = await localStore.getImageCatalog();
    const plants = await localStore.getPlants();
    assert.equal(plants.length, 7);

    const p1 = linkStockItemsToImages(
      parseStockJson([
        { code: '20086', color: 'GRN', sizeRange: '10/12', mrp: 359, qty: 40 },
        { code: '21521', color: 'BLACK', sizeRange: '05/09', mrp: 318, qty: 0 },
      ]).items,
      catalog,
      [],
    );

    const p2 = linkStockItemsToImages(
      parseStockJson([
        { code: '20086', color: 'green', sizeRange: '10/12', mrp: 359, qty: 25 },
      ]).items,
      catalog,
      [],
    );

    const up1 = await localStore.publishPlantStock({
      plantId: 'eurostar',
      uploadedBy: null,
      uploadedByName: 'Fawas Sir',
      fileName: 'eurostar-1.json',
      sourceFormat: 'flat_json',
      totalRows: 2,
      inStockRows: 1,
      matchedImages: 2,
      unmatchedImages: 0,
      rawJson: [],
      items: p1,
    });

    await localStore.publishPlantStock({
      plantId: 'sunrise',
      uploadedBy: null,
      uploadedByName: 'Fawas Sir',
      fileName: 'sunrise-1.json',
      sourceFormat: 'flat_json',
      totalRows: 1,
      inStockRows: 1,
      matchedImages: 1,
      unmatchedImages: 0,
      rawJson: [],
      items: p2,
    });

    // Re-uploading Eurostar must not affect Sunrise
    const p1Updated = linkStockItemsToImages(
      parseStockJson([{ code: '20086', color: 'GRN', sizeRange: '10/12', mrp: 359, qty: 60 }]).items,
      catalog,
      [],
    );
    await localStore.publishPlantStock({
      plantId: 'eurostar',
      uploadedBy: null,
      uploadedByName: 'Fawas Sir',
      fileName: 'eurostar-2.json',
      sourceFormat: 'flat_json',
      totalRows: 1,
      inStockRows: 1,
      matchedImages: 1,
      unmatchedImages: 0,
      rawJson: [],
      items: p1Updated,
    });

    let rows = await localStore.listStockRows();
    let agg = aggregatePlantStock(rows, plants, { includeZero: false });
    assert.equal(agg.length, 1);
    assert.equal(agg[0].totalQty, 85); // 60 (Eurostar) + 25 (Sunrise)
    assert.equal(agg[0].plants.length, 2);

    // Rollback Eurostar to first upload (40 + 25 = 65)
    await localStore.rollbackUpload(up1.id, null, 'Super Admin');
    rows = await localStore.listStockRows();
    agg = aggregatePlantStock(rows, plants, { includeZero: false });
    assert.equal(agg[0].totalQty, 65);
  });
});
