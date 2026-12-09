/**
 * LNY Auto-Discovery Harvester (Overpass OSM & Geo-Coordinates)
 * ทำหน้าที่กวาดสถานที่ท่องเที่ยวจริงระดับหมื่นจุดโดยไม่ต้องพิมพ์มือ
 */
const https = require('https');

function fetchOverpassAttractions(provinceName = 'เชียงใหม่', limit = 20) {
  return new Promise((resolve) => {
    // Overpass QL Query: ดึงสถานที่ท่องเที่ยว จุดชมวิว และอุทยาน
    const query = `
      [out:json][timeout:25];
      area["name:th"="${provinceName}"]->.searchArea;
      (
        node["tourism"~"attraction|viewpoint|museum"](area.searchArea);
        node["leisure"="nature_reserve"](area.searchArea);
      );
      out body ${limit};
    `;

    const postData = 'data=' + encodeURIComponent(query);
    const options = {
      hostname: 'overpass-api.de',
      port: 443,
      path: '/api/interpreter',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
        'User-Agent': 'LNYTravelAutoDiscovery/3.0'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const results = [];
          if (json.elements) {
            for (const el of json.elements) {
              const name = el.tags['name:th'] || el.tags.name;
              if (!name) continue;

              results.push({
                id: `osm-${el.id}`,
                name: name,
                english_name: el.tags['name:en'] || '',
                province: provinceName,
                coords: { lat: el.lat, lng: el.lon },
                category: el.tags.tourism === 'viewpoint' ? 'nature' : 'heritage',
                type: 'evergreen',
                official_status: {
                  is_closed: false,
                  notice: 'เปิดตามเวลาทำการพื้นที่',
                  authority: 'องค์การบริหารส่วนท้องถิ่น / อุทยาน'
                },
                video_anchor: `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' ท่องเที่ยว')}`
              });
            }
          }
          resolve(results);
        } catch (e) {
          resolve([]);
        }
      });
    });

    req.on('error', () => resolve([]));
    req.write(postData);
    req.end();
  });
}

module.exports = { fetchOverpassAttractions };