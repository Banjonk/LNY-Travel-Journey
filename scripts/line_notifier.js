const https = require('https');

/**
 * LNY Sentinel - LINE Messaging Notifier
 * ส่งสรุปรายงานผลการตรวจสอบคลังข้อมูลเข้า LINE อัตโนมัติ
 */
async function sendLineReport(summary) {
  // ดึงค่า Token และ User ID จาก GitHub Secrets หรือ Environment Variable
  const channelAccessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const adminUserId = process.env.LINE_ADMIN_USER_ID;

  if (!channelAccessToken || !adminUserId) {
    console.log('⚠️ [LINE Notifier] ไม่พบ LINE_CHANNEL_ACCESS_TOKEN หรือ LINE_ADMIN_USER_ID (ข้ามการส่งข้อความ)');
    return false;
  }

  // รูปแบบข้อความรายงานประจำวัน
  const messageText = 
`📊 [LNY Sentinel] รายงานประจำวัน 🕛
━━━━━━━━━━━━━━━━━━━━
✨ จุดท่องเที่ยวใหม่: +${summary.newPlaces} แห่ง
🗑️ ลิงก์ภาพเสียที่คัดทิ้ง: ${summary.deadLinksRemoved} ลิงก์
📸 รูปภาพสมบูรณ์ในระบบ: ${summary.totalImages} ภาพ
📍 สถานที่พร้อมบริการทั้งหมด: ${summary.totalPlaces} แห่ง
━━━━━━━━━━━━━━━━━━━━
🚀 สถานะระบบ: สมบูรณ์ 100%
⏰ ตรวจสอบเมื่อ: ${new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}`;

  const payload = JSON.stringify({
    to: adminUserId,
    messages: [
      {
        type: 'text',
        text: messageText
      }
    ]
  });

  const options = {
    hostname: 'api.line.me',
    port: 443,
    path: '/v2/bot/message/push',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${channelAccessToken}`,
      'Content-Length': Buffer.byteLength(payload)
    }
  };

  return new Promise((resolve) => {
    const req = https.request(options, (res) => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log('📡 [LINE Notifier] ส่งรายงานเข้า LINE สำเร็จเรียบร้อย!');
          resolve(true);
        } else {
          console.error(`❌ [LINE Notifier] ส่งไม่ผ่าน (HTTP ${res.statusCode}):`, resBody);
          resolve(false);
        }
      });
    });

    req.on('error', (e) => {
      console.error('❌ [LINE Notifier] ข้อผิดพลาดเครือข่าย:', e.message);
      resolve(false);
    });

    req.write(payload);
    req.end();
  });
}

module.exports = { sendLineReport };