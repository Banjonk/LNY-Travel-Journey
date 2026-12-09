/**
 * LNY Travel Journey - Precision Landmark Harvester
 * ดึงภาพวิวแท้ 5-8 ภาพตรงจาก Wikimedia Commons ด้วย Search Keyword & Coordinates
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const SEED_FILE = path.join(__dirname, 'seed_landmarks.json');
const DEST_FILE = path.join(__dirname, '..', 'web', 'destinations.json');
const WAREHOUSE_FILE = path.join(__dirname, '..', 'warehouse', 'locations_master.json');

const TARGET_IMAGES = 6; // ดึง 6 ภาพวิวต่อสถานที่

function requestHttps(url) {
  return new Promise((resolve) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) LNYTravelPlatform/4.0'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { resolve(null); }
      });
    }).on('error', () => resolve(null));
  });
}

// 1. ค้นหาภาพวิวแลนด์มาร์กผ่าน Wikimedia Search API
async function searchCommonsImages(query) {
  if (!query) return [];
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=30&prop=imageinfo&iiprop=url|mime&iiurlwidth=800&format=json&origin=*`;
  const res = await requestHttps(url);
  if (!res || !res.query || !res.query.pages) return [];

  const bannedKeywords = [
    'leaf', 'leaves', 'flora', 'flower', 'plant', 'tree', 'insect', 'beetle',
    'specimen', 'macro', 'frog', 'bird', 'map', 'icon', 'logo', 'flag', 'plan',
    'location', 'locator', 'diagram', 'route', 'sign', 'emblem', 'stamp'
  ];

  const results = [];
  for (const page of Object.values(res.query.pages)) {
    if (!page.imageinfo || !page.imageinfo[0]) continue;
    const info = page.imageinfo[0];
    const targetUrl = info.thumburl || info.url || '';
    const lower = targetUrl.toLowerCase();
    const titleLower = (page.title || '').toLowerCase();

    // รับเฉพาะไฟล์รูปภาพวิว
    if (!lower.endsWith('.jpg') && !lower.endsWith('.jpeg') && !lower.endsWith('.png')) continue;

    // กรองภาพที่ไม่ใช่วิวทิ้ง
    const isBanned = bannedKeywords.some(b => lower.includes(b) || titleLower.includes(b));
    if (!isBanned) {
      let finalUrl = targetUrl.startsWith('http://') ? targetUrl.replace('http://', 'https://') : targetUrl;
      results.push(finalUrl);
    }
  }
  return results;
}

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function runHarvester() {
  console.log('========================================================================');
  console.log('LNY Precision Landmark Harvester: Starting Multi-Angle Image Search...');
  console.log('========================================================================\n');

  if (!fs.existsSync(DEST_FILE)) {
    console.error('Error: destinations.json not found!');
    return;
  }

  // อ่านข้อมูล Seed เพื่อเอา search_keyword ที่สมบูรณ์
  let seedMap = {};
  if (fs.existsSync(SEED_FILE)) {
    try {
      const seeds = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
      seeds.forEach(s => { seedMap[s.id] = s; });
    } catch (e) {}
  }

  const destinations = JSON.parse(fs.readFileSync(DEST_FILE, 'utf8'));

  for (let i = 0; i < destinations.length; i++) {
    const dest = destinations[i];
    const seed = seedMap[dest.id] || {};
    const query = seed.search_keyword || dest.english_name || dest.name;

    console.log(`[${i + 1}/${destinations.length}] Harvesting: ${dest.id} -> Query: "${query}"`);

    let images = await searchCommonsImages(query);

    // ถ้ายังได้รูปไม่พอ ให้ค้นด้วยชื่อภาษาอังกฤษ
    if (images.length < TARGET_IMAGES && (seed.english_name || dest.english_name)) {
      const fallbackQuery = seed.english_name || dest.english_name;
      let pass2 = await searchCommonsImages(fallbackQuery);
      images.push(...pass2);
    }

    const uniqueGallery = [...new Set(images)].slice(0, TARGET_IMAGES);

    if (uniqueGallery.length > 0) {
      dest.gallery = uniqueGallery;
      dest.default_thumbnail = uniqueGallery[0];
      dest.updated_at = new Date().toISOString();
      console.log(`   -> SUCCESS: Harvested ${uniqueGallery.length} genuine landmark photos!`);
    } else {
      console.log(`   -> WARNING: No images found for query.`);
    }

    await wait(600);
  }

  fs.writeFileSync(DEST_FILE, JSON.stringify(destinations, null, 2), 'utf8');
  if (fs.existsSync(WAREHOUSE_FILE)) {
    fs.writeFileSync(WAREHOUSE_FILE, JSON.stringify(destinations, null, 2), 'utf8');
  }

  console.log('\n========================================================================');
  console.log('SUCCESS: All landmark images updated into web/destinations.json');
  console.log('========================================================================\n');
}

runHarvester();