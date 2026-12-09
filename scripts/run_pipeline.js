const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

// โหลดตัวส่ง LINE Notifier (ถ้ามีไฟล์นี้อยู่คู่กัน)
let sendLineReport = null;
try {
  sendLineReport = require('./line_notifier').sendLineReport;
} catch (e) {
  sendLineReport = null;
}

const DESTINATIONS_FILE = path.join(__dirname, '..', 'destinations.json');

// ฟังก์ชันเช็กว่า URL รูปภาพยังเปิดได้อยู่หรือไม่
function isUrlAlive(url) {
  return new Promise((resolve) => {
    if (!url || !url.startsWith('http')) return resolve(false);
    try {
      const parsed = new URL(url);
      const req = https.request({
        method: 'HEAD',
        host: parsed.host,
        path: parsed.pathname + parsed.search,
        timeout: 5000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) LNYTravelBot/3.0' }
      }, (res) => {
        resolve(res.statusCode >= 200 && res.statusCode < 400);
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
      req.end();
    } catch (e) {
      resolve(false);
    }
  });
}

async function main() {
  console.log('====================================================');
  console.log('🌙 [LNY Sentinel Bot] เริ่มกระบวนการตรวจสอบประจำคืน...');
  console.log('====================================================');

  const beforeCount = fs.existsSync(DESTINATIONS_FILE) 
    ? JSON.parse(fs.readFileSync(DESTINATIONS_FILE, 'utf8')).length 
    : 0;

  // 1. เรียก Pipeline กวาดพิกัดและเติมรูปภาพทำงาน
  console.log('\n[1/3] กำลังรัน Crawler Pipeline...');
  try {
    execSync('node bot/crawler_pipeline.js', { stdio: 'inherit' });
  } catch (err) {
    console.error('❌ รัน crawler_pipeline เกิดข้อผิดพลาด:', err.message);
  }

  // 2. ตรวจสอบสุขภาพลิงก์รูปภาพใน destinations.json (Link Health Check)
  console.log('\n[2/3] กำลังสแกนตรวจสุขภาพรูปภาพในคลัง...');
  let destinations = [];
  try {
    destinations = JSON.parse(fs.readFileSync(DESTINATIONS_FILE, 'utf8'));
  } catch (e) {
    destinations = [];
  }

  let deadLinksCount = 0;
  let totalImagesCount = 0;

  for (const dest of destinations) {
    if (dest.gallery && Array.isArray(dest.gallery)) {
      const validGallery = [];
      for (const imgUrl of dest.gallery) {
        const alive = await isUrlAlive(imgUrl);
        if (alive) {
          validGallery.push(imgUrl);
        } else {
          deadLinksCount++;
          console.log(`   ⚠️ ตัดรูปภาพเสียทิ้ง: ${imgUrl}`);
        }
      }
      // ถ้าโดนตัดหมด ให้ใส่รูปสำรองไว้ 1 รูป
      if (validGallery.length === 0) {
        validGallery.push("https://images.unsplash.com/photo-1528181304800-259b08848526?w=800&auto=format&fit=crop&q=80");
      }
      dest.gallery = validGallery;
      dest.default_thumbnail = validGallery[0];
      totalImagesCount += validGallery.length;
    }
  }

  // เซฟไฟล์ destinations.json ที่กรองรูปลิงก์เสียออกแล้ว
  fs.writeFileSync(DESTINATIONS_FILE, JSON.stringify(destinations, null, 2), 'utf8');

  const afterCount = destinations.length;
  const newPlaces = Math.max(0, afterCount - beforeCount);

  // 3. สรุปผลและส่งแจ้งเตือนเข้า LINE
  console.log('\n[3/3] สรุปรายงานสถานะระบบ:');
  console.log(`   - จุดท่องเที่ยวใหม่: +${newPlaces} แห่ง`);
  console.log(`   - รูปภาพเสียที่คัดทิ้ง: ${deadLinksCount} ลิงก์`);
  console.log(`   - รูปภาพสมบูรณ์ในระบบ: ${totalImagesCount} ภาพ`);
  console.log(`   - รวมสถานที่ทั้งหมด: ${afterCount} แห่ง`);

  if (sendLineReport) {
    await sendLineReport({
      newPlaces: newPlaces,
      deadLinksRemoved: deadLinksCount,
      totalImages: totalImagesCount,
      totalPlaces: afterCount
    });
  } else {
    console.log('ℹ️ ยังไม่ได้ตั้งค่า line_notifier.js ข้ามขั้นตอนส่ง LINE');
  }

  console.log('\n====================================================');
  console.log('✅ [LNY Sentinel Bot] ทำงานเสร็จสมบูรณ์เรียบร้อย');
  console.log('====================================================');
}

main();