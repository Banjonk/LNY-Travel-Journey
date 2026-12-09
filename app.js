/* ==========================================================================
   LNY Travel Journey - Client Core Application (Just-In-Time Architecture)
   ========================================================================== */

// 🔒 ตั้งค่าจำนวนการ์ดต่อรอบ (24 การ์ด = หน้าจอคอม 6 แถว / มือถือ 12 แถว)
const PAGE_SIZE = 24;
let currentPage = 1;
let currentPlaceList = []; // เก็บรายการที่ต้องแสดงผลปัจจุบัน

let allDestinations = [];
let currentFilteredList = [];
let activeSeason = 'all';
let activeRegionFilter = 'all-th';

// RAM Cache สำหรับเก็บภาพที่เคยโหลดแล้ว ไม่ต้อง fetch ซ้ำ
const runtimeMediaCache = new Map();

// ตัวแปรควบคุม Modal และ Slider
let currentDestination = null;
let currentGalleryImages = [];
let currentGalleryIdx = 0;
let leafletMap = null;
let leafletMarker = null;

// สไลด์ Hero แนะนำด้านบน
const heroSlidesData = [
  {
    id: "th-kan-heritage-001",
    tag: "🇹🇭 ธรรมชาติใกล้กรุง",
    title: "กาญจนบุรี ล่องแพริมน้ำแควน้อย & สะพานข้ามแม่น้ำแคว",
    desc: "สัมผัสทางรถไฟสายมรณะเลียบผาถ้ำกระแซ นั่งแพริมน้ำ และเดินเล่นตลาดเมืองเก่า",
    bg: "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&auto=format&fit=crop&q=80"
  },
  {
    id: "th-loei-phukradueng-001",
    tag: "❄️ ทะเลหมอกหน้าหนาว",
    title: "อุทยานแห่งชาติภูกระดึง ลมหนาว ผานกแอ่น & ผาหล่มสัก",
    desc: "พิชิตยอดภู สัมผัสความงามของใบเมเปิลแดงและวิวพระอาทิตย์ตกดินอันเลื่องชื่อ",
    bg: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80"
  },
  {
    id: "as-jp-fuji-001",
    tag: "🇯🇵 แลนด์มาร์กระดับโลก",
    title: "ทะเลสาบคาวากุจิโกะ & วิวพาโนรามาภูเขาไฟฟูจิ",
    desc: "สัมผัสมุมมองยอดนิยม เจดีย์แดงชูเรโต บ่อน้ำศักดิ์สิทธิ์โอชิโนะฮักไก",
    bg: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=1200&auto=format&fit=crop&q=80"
  }
];
let currentHeroIdx = 0;
let heroInterval = null;

/* --------------------------------------------------------------------------
   1. เริ่มต้นระบบเมื่อหน้าเว็บโหลดเสร็จ (Initialize)
   -------------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', async () => {
  setupHeroSlider();
  setupEventListeners();
  await loadDestinationsData();
});

/* --------------------------------------------------------------------------
   2. โหลดข้อมูล Master Skeleton (destinations.json)
   -------------------------------------------------------------------------- */
async function loadDestinationsData() {
  const badgeEl = document.getElementById('placesCountBadge');
  try {
    const res = await fetch('./destinations.json?t=' + Date.now());
    if (!res.ok) throw new Error('Cannot load destinations.json');
    allDestinations = await res.json();
    applyFilters();
  } catch (err) {
    console.error('Data Load Error:', err);
    if (badgeEl) badgeEl.textContent = 'โหลดข้อมูลไม่สำเร็จ';
  }
}

/* --------------------------------------------------------------------------
   3. ตัวกรองข้อมูล (Filter Engine: Season + Region)
   -------------------------------------------------------------------------- */
function applyFilters() {
  currentFilteredList = allDestinations.filter(item => {
    const matchSeason = (activeSeason === 'all') || (item.season === activeSeason) || (item.season === 'all');

    let matchRegion = true;
    if (activeRegionFilter === 'all-th') {
      matchRegion = item.country === 'TH';
    } else if (activeRegionFilter !== 'world-all') {
      matchRegion = item.region === activeRegionFilter;
    }

    return matchSeason && matchRegion;
  });

  renderPlacesGrid(currentFilteredList);
}

/* --------------------------------------------------------------------------
   4. แสดงผลการ์ดสถานที่บนกริด (Grid Renderer - 24 Cards Pagination)
   -------------------------------------------------------------------------- */
function renderPlacesGrid(list) {
  const grid = document.getElementById('placesGrid');
  const badgeEl = document.getElementById('placesCountBadge');
  if (!grid) return;

  // ตรวจสอบและจำชุดข้อมูล
  if (Array.isArray(list)) {
    currentPlaceList = list;
    currentPage = 1;
  } else if (!currentPlaceList || currentPlaceList.length === 0) {
    currentPlaceList = allDestinations;
  }

  // อัปเดตตัวเลขจำนวนพิกัดทั้งหมด
  if (badgeEl) {
    badgeEl.textContent = `${currentPlaceList.length} พิกัด`;
  }

  // กล่องสำหรับปุ่ม "ดูต่อ"
  let loadMoreWrapper = document.getElementById('loadMorePlacesContainer');
  if (!loadMoreWrapper) {
    loadMoreWrapper = document.createElement('div');
    loadMoreWrapper.id = 'loadMorePlacesContainer';
    loadMoreWrapper.style.cssText = 'grid-column: 1/-1; text-align: center; margin: 32px 0 20px 0; width: 100%;';
    if (grid.parentNode) {
      grid.parentNode.insertBefore(loadMoreWrapper, grid.nextSibling);
    }
  }

  // กรณีไม่พบข้อมูล
  if (!currentPlaceList || currentPlaceList.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 48px 16px; color: #64748b;">
        <p style="font-size: 1.1rem; margin-bottom: 8px;">🍂 ไม่พบพิกัดที่เปิดในหมวดหมู่นี้</p>
        <small>สามารถเลือก "แสดงทั้งหมด (ทั้งปี)" หรือพิมพ์ค้นหาพิกัดใหม่ได้จากช่องค้นหาด้านบน</small>
      </div>
    `;
    if (loadMoreWrapper) loadMoreWrapper.innerHTML = '';
    return;
  }

  // ตัดแบ่งแสดงผลทีละ 24 ใบ
  const limit = currentPage * PAGE_SIZE;
  const itemsToShow = currentPlaceList.slice(0, limit);

  // วาดการ์ด
  grid.innerHTML = itemsToShow.map(item => {
    const isClosed = item.official_status && item.official_status.is_closed;
    const badgeText = isClosed ? '⛔ ปิดตามประกาศ' : (item.province || item.country || 'ประเทศไทย');
    const badgeStyle = isClosed ? 'background: #dc2626;' : '';
    const thumbnail = item.default_thumbnail || (item.gallery && item.gallery[0]) || 'https://images.unsplash.com/photo-1528181304800-259b08848526?w=800&auto=format&fit=crop&q=80';

    return `
      <div class="place-card" onclick="openDestinationModal('${item.id}')">
        <div class="place-img-wrap">
          <img src="${thumbnail}" alt="${item.name || ''}" loading="lazy">
          <span class="card-badge" style="${badgeStyle}">${badgeText}</span>
        </div>
        <div class="card-body">
          <div class="card-province">${item.province ? item.province + ' • ' : ''}${item.country || 'TH'}</div>
          <h3 class="card-title">${item.name || 'ไม่ระบุชื่อ'}</h3>
          <div class="card-footer">
            <span class="card-price">${isClosed ? 'แจ้งปิดพื้นที่' : 'พิกัดพร้อมเดินทาง'}</span>
            <span class="btn-card-action">ดูข้อมูล &gt;</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // ตรวจสอบและแสดงปุ่ม "ดูต่อ"
  if (loadMoreWrapper) {
    if (limit < currentPlaceList.length) {
      const remaining = currentPlaceList.length - limit;
      const nextBatch = Math.min(PAGE_SIZE, remaining);
      loadMoreWrapper.innerHTML = `
        <button onclick="handleLoadMorePlaces()" style="
          padding: 12px 36px;
          background: #0284c7;
          color: #ffffff;
          border: none;
          border-radius: 9999px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(2, 132, 199, 0.25);
          transition: all 0.2s ease;
        " onmouseover="this.style.background='#0369a1'" onmouseout="this.style.background='#0284c7'">
          ดูต่อ (แสดงอีก ${nextBatch} แห่ง / เหลือ ${remaining} แห่ง)
        </button>
      `;
    } else {
      loadMoreWrapper.innerHTML = `
        <p style="color: #94a3b8; font-size: 0.9rem; margin-top: 8px;">
          ✨ แสดงครบทั้งหมด ${currentPlaceList.length} พิกัดแล้ว
        </p>
      `;
    }
  }
}

// ฟังก์ชันเมื่อกดปุ่ม "ดูต่อ"
function handleLoadMorePlaces() {
  currentPage++;
  renderPlacesGrid(currentPlaceList);
}

/* --------------------------------------------------------------------------
   5. ระบบค้นหา Real-Time Discovery Search (พิมพ์คำไหน เจอคำนั้น)
   -------------------------------------------------------------------------- */

// 🛰️ ฟังก์ชันวิ่งออกไปกวาดพิกัดและดึงภาพจริงแบบสดๆ เมื่อในคลังยังไม่มี
async function discoverLocationOnline(query) {
  try {
    const searchUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + ' Thailand')}&format=json&addressdetails=1&limit=1`;
    const res = await fetch(searchUrl, { headers: { 'User-Agent': 'LNYTravelPlatform/2.0' } });
    const data = await res.json();

    if (!data || data.length === 0) return null;

    const place = data[0];
    const lat = parseFloat(place.lat);
    const lon = parseFloat(place.lon);
    const province = place.address?.province || place.address?.state || place.address?.city || 'ประเทศไทย';

    // ดึงภาพถ่ายดาวเทียม 15 กม. จาก Wikimedia Commons
    let images = [];
    const geoUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=15000&ggslimit=10&prop=imageinfo&iiprop=url&iiurlwidth=800&format=json&origin=*`;
    const imgRes = await fetch(geoUrl).then(r => r.json());

    if (imgRes && imgRes.query && imgRes.query.pages) {
      for (const p of Object.values(imgRes.query.pages)) {
        if (p.imageinfo && p.imageinfo[0]) {
          const u = p.imageinfo[0].thumburl || p.imageinfo[0].url;
          if (u.match(/\.(jpg|jpeg|png)$/i) && !u.toLowerCase().includes('map')) {
            images.push(u);
          }
        }
      }
    }

    images = [...new Set(images)].slice(0, 10);
    if (images.length === 0) {
      images = ["https://images.unsplash.com/photo-1528181304800-259b08848526?w=800&auto=format&fit=crop&q=80"];
    }

    return {
      id: `live-osm-${place.osm_id}`,
      name: query,
      english_name: place.display_name.split(',')[0],
      province: province,
      country: 'TH',
      region: 'th-all',
      coords: { lat: lat, lng: lon },
      default_thumbnail: images[0],
      gallery: images,
      video_anchor: `https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' ท่องเที่ยว')}`,
      line_oa: "https://line.me/R/ti/p/@lnytravel",
      official_status: { is_closed: false, notice: "พิกัดพร้อมเดินทาง" },
      amenities: {
        lodging_5km: [{ name: `โรงแรมและที่พักใกล้เคียง (${province})`, radius_km: 3.5, booking_partner: "Agoda" }],
        checkin_15km: [{ name: `จุดเช็กอิน & คาเฟ่ (${province})`, radius_km: 8.0 }]
      }
    };
  } catch (err) {
    console.error('Discover Online Failed:', err);
    return null;
  }
}

// 🔍 ฟังก์ชันหลักคุมการค้นหา
async function handleSearch(keyword) {
  if (!keyword) {
    applyFilters();
    return;
  }

  const query = keyword.trim().toLowerCase();
  console.log('🔍 กำลังค้นหา:', query);

  const contentSection = document.querySelector('.content-header-bar');
  if (contentSection) {
    contentSection.scrollIntoView({ behavior: 'smooth' });
  }

  // 1. ค้นหาในแคชของระบบก่อน
  const matched = allDestinations.filter(item => {
    const nameMatch = item.name && item.name.toLowerCase().includes(query);
    const provMatch = item.province && item.province.toLowerCase().includes(query);
    const engMatch = item.english_name && item.english_name.toLowerCase().includes(query);
    const titleMatch = item.title && item.title.toLowerCase().includes(query);
    const descMatch = item.desc && item.desc.toLowerCase().includes(query);
    return nameMatch || provMatch || engMatch || titleMatch || descMatch;
  });

  if (matched.length > 0) {
    console.log(`✅ พบในระบบ ${matched.length} พิกัด`);
    const titleEl = document.getElementById('currentGridTitle');
    if (titleEl) titleEl.textContent = `ผลการค้นหา: "${keyword}"`;
    renderPlacesGrid(matched);
    return;
  }

  // 2. ถ้าในเครื่องไม่มี ให้สำรวจพิกัดใหม่สดๆ
  showSearchLoading(true);
  try {
    const newPlace = await discoverLocationOnline(query);
    if (newPlace) {
      console.log('🌐 กวาดพิกัดใหม่สำเร็จ:', newPlace.name);
      allDestinations.unshift(newPlace);

      const titleEl = document.getElementById('currentGridTitle');
      if (titleEl) titleEl.textContent = `ค้นพบพิกัดใหม่: "${keyword}"`;
      
      renderPlacesGrid([newPlace]);
    } else {
      renderNotFound(query);
    }
  } catch (err) {
    console.error('Realtime Search Error:', err);
    renderNotFound(query);
  } finally {
    showSearchLoading(false);
  }
}

function showSearchLoading(loading) {
  const grid = document.getElementById('placesGrid');
  if (loading && grid) {
    grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #0284c7;">🔍 กำลังตรวจสอบพิกัดดาวเทียมแบบเรียลไทม์...</div>';
  }
}

function renderNotFound(q) {
  const grid = document.getElementById('placesGrid');
  if (grid) {
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #e11d48;">❌ ไม่พบพิกัดสำหรับ "${q}" กรุณาลองใช้ชื่อสถานที่สำคัญ เช่น "ภูกระดึง" หรือ "ดอยอินทนนท์"</div>`;
  }
}

/* --------------------------------------------------------------------------
   6. Multi-Media Modal & On-Demand Engine (โหลดภาพ & สภาพอากาศเฉพาะตอนกด)
   -------------------------------------------------------------------------- */
async function openDestinationModal(destinationId) {
  const dest = allDestinations.find(d => d.id === destinationId);
  if (!dest) return;

  currentDestination = dest;
  const modal = document.getElementById('mediaPortalModal');
  const titleEl = document.getElementById('modalTitle');
  const badgeEl = document.getElementById('modalBadge');
  const statusBanner = document.getElementById('modalStatusBanner');
  const btnDirectYt = document.getElementById('modalBtnDirectYt');
  const coordText = document.getElementById('radarCoordText');
  const gmapsLink = document.getElementById('btnOpenGoogleMaps');
  const policeName = document.getElementById('safetyStationName');
  const policeTel = document.getElementById('safetyStationTel');
  const btnCall = document.getElementById('btnCallPolice');
  const btnHotel = document.getElementById('btnModalHotel');

  titleEl.textContent = dest.name;
  badgeEl.textContent = dest.province ? `${dest.province} • ${dest.country}` : dest.country;
  btnDirectYt.href = dest.video_anchor || '#';
  coordText.textContent = `${dest.coords.lat.toFixed(4)}, ${dest.coords.lng.toFixed(4)}`;
  gmapsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${dest.coords.lat},${dest.coords.lng}`;
  
  if (dest.emergency) {
    policeName.textContent = dest.emergency.police || 'สถานีตำรวจในพื้นที่';
    policeTel.textContent = `โทรฉุกเฉิน: ${dest.emergency.tel || '191'}`;
    btnCall.href = `tel:${dest.emergency.tel || '191'}`;
  }

  if (btnHotel) {
    btnHotel.href = `https://www.agoda.com/search?text=${encodeURIComponent(dest.name)}`;
  }

  if (dest.official_status && dest.official_status.is_closed) {
    statusBanner.style.display = 'block';
    statusBanner.style.background = '#fef2f2';
    statusBanner.style.border = '1px solid #fecaca';
    statusBanner.style.color = '#991b1b';
    statusBanner.innerHTML = `<strong>${dest.official_status.notice}</strong><br><small>หน่วยงาน: ${dest.official_status.authority || 'หน่วยงานท้องถิ่น'}</small>`;
  } else if (dest.official_status) {
    statusBanner.style.display = 'block';
    statusBanner.style.background = '#f0fdf4';
    statusBanner.style.border = '1px solid #bbf7d0';
    statusBanner.style.color = '#166534';
    statusBanner.innerHTML = `<span>🟢 ${dest.official_status.notice}</span>`;
  } else {
    statusBanner.style.display = 'none';
  }

  switchModalTab('gallery');
  fetchRealtimeWeather(dest.coords.lat, dest.coords.lng);
  await loadGalleryOnDemand(dest);

  modal.classList.add('show');
}

/* ==========================================================================
   Hybrid Multi-Tier Image Engine (Tier 1 ➔ 2 ➔ 3)
   ========================================================================== */
const GOOGLE_PLACES_API_KEY = ""; 

async function loadGalleryOnDemand(dest) {
  const wrap = document.getElementById('modalGallerySlideWrap');
  if (!wrap) return;

  if (runtimeMediaCache.has(dest.id)) {
    currentGalleryImages = runtimeMediaCache.get(dest.id);
    renderGallerySlider();
    return;
  }

  if (dest.gallery && Array.isArray(dest.gallery) && dest.gallery.length > 0) {
    currentGalleryImages = dest.gallery;
    runtimeMediaCache.set(dest.id, dest.gallery);
    renderGallerySlider();
    return;
  }

  const fallbackGallery = buildContextualFallbackGallery(dest);
  currentGalleryImages = fallbackGallery;
  runtimeMediaCache.set(dest.id, fallbackGallery);
  renderGallerySlider();
}

function buildContextualFallbackGallery(dest) {
  const cover = dest.default_thumbnail || dest.img;
  
  if (dest.category === 'island' || (dest.name && (dest.name.includes('เกาะ') || dest.name.includes('หาด')))) {
    return [
      cover || "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1448375240586-882707db888b?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=1200&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&auto=format&fit=crop&q=80"
    ];
  }

  return [
    cover || "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1448375240586-882707db888b?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1426604966848-d7adac402bff?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1511497584788-87676104235f?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&auto=format&fit=crop&q=80"
  ];
}

function renderGallerySlider() {
  const wrap = document.getElementById('modalGallerySlideWrap');
  const dotsWrap = document.getElementById('galDotsWrap');
  if (!wrap || !dotsWrap) return;
  currentGalleryIdx = 0;

  wrap.innerHTML = currentGalleryImages.map((src, i) => `
    <img src="${src}" class="gal-img ${i === 0 ? 'active' : ''}" alt="รูปสถานที่จริง" loading="lazy">
  `).join('');

  dotsWrap.innerHTML = currentGalleryImages.map((_, i) => `
    <div class="g-dot ${i === 0 ? 'active' : ''}" onclick="gotoGallerySlide(${i})"></div>
  `).join('');

  updateGalleryCounter();
}

function updateGalleryCounter() {
  const counterEl = document.getElementById('galleryCounter');
  if (counterEl) {
    counterEl.textContent = `${currentGalleryIdx + 1} / ${currentGalleryImages.length}`;
  }
  const imgs = document.querySelectorAll('#modalGallerySlideWrap .gal-img');
  const dots = document.querySelectorAll('#galDotsWrap .g-dot');
  imgs.forEach((img, i) => img.classList.toggle('active', i === currentGalleryIdx));
  dots.forEach((dot, i) => dot.classList.toggle('active', i === currentGalleryIdx));
}

function gotoGallerySlide(idx) {
  if (idx >= 0 && idx < currentGalleryImages.length) {
    currentGalleryIdx = idx;
    updateGalleryCounter();
  }
}

/* ตรวจสอบสภาพอากาศ & มรสุม (Open-Meteo) */
async function fetchRealtimeWeather(lat, lng) {
  const container = document.getElementById('modalWeatherAlertWrap');
  if (!container) return;
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=precipitation,wind_speed_10m,temperature_2m`);
    const data = await res.json();
    const cur = data.current;

    if (cur.precipitation > 10 || cur.wind_speed_10m > 35) {
      container.innerHTML = `
        <div class="weather-toast-alert danger" id="weatherToast">
          <span>⚠️ <strong>ตรวจพบสภาวะคลื่นลมแรง/ฝนตกหนัก:</strong> ลม ${cur.wind_speed_10m} km/h, ฝนสะสม ${cur.precipitation} mm ควรระมัดระวังคลื่นลมและการลื่นไถล</span>
          <button type="button" class="btn-close-toast" onclick="document.getElementById('weatherToast').remove()">&times;</button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="weather-toast-alert" id="weatherToast">
          <span>☀️ <strong>สภาพอากาศปัจจุบัน:</strong> ${cur.temperature_2m}°C, ลม ${cur.wind_speed_10m} km/h (ปลอดโปร่ง)</span>
          <button type="button" class="btn-close-toast" onclick="document.getElementById('weatherToast').remove()">&times;</button>
        </div>
      `;
    }
  } catch (e) {
    container.innerHTML = '';
  }
}

/* สลับแท็บใน Modal: แกลเลอรีภาพถ่าย <-> เรดาร์แผนที่ Leaflet */
function switchModalTab(tabName) {
  const tabGallery = document.getElementById('tabBtnGallery');
  const tabRadar = document.getElementById('tabBtnRadar');
  const viewGallery = document.getElementById('modalViewStateGallery');
  const viewRadar = document.getElementById('modalViewStateRadar');
  if (!tabGallery || !tabRadar || !viewGallery || !viewRadar) return;

  if (tabName === 'gallery') {
    tabGallery.classList.add('active');
    tabRadar.classList.remove('active');
    viewGallery.classList.remove('hidden');
    viewRadar.classList.add('hidden');
  } else {
    tabRadar.classList.add('active');
    tabGallery.classList.remove('active');
    viewRadar.classList.remove('hidden');
    viewGallery.classList.add('hidden');

    renderLeafletRadar();
  }
}

function renderLeafletRadar() {
  if (!currentDestination) return;
  const container = document.getElementById('radarMapContainer');
  if (!container) return;
  const { lat, lng } = currentDestination.coords;

  setTimeout(() => {
    if (!leafletMap) {
      leafletMap = L.map(container).setView([lat, lng], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
      }).addTo(leafletMap);
    } else {
      leafletMap.invalidateSize();
      leafletMap.setView([lat, lng], 13);
    }

    if (leafletMarker) leafletMap.removeLayer(leafletMarker);
    leafletMarker = L.marker([lat, lng]).addTo(leafletMap)
      .bindPopup(`<b>${currentDestination.name}</b>`)
      .openPopup();
  }, 150);
}

/* --------------------------------------------------------------------------
   7. ควบคุม Hero Slider ด้านบน
   -------------------------------------------------------------------------- */
function setupHeroSlider() {
  const dotsWrap = document.getElementById('heroDotsWrap');
  if (!dotsWrap) return;

  dotsWrap.innerHTML = heroSlidesData.map((_, i) => `
    <div class="s-dot ${i === 0 ? 'active' : ''}" onclick="gotoHeroSlide(${i})"></div>
  `).join('');

  updateHeroView();
  startHeroAutoPlay();
}

function updateHeroView() {
  const slide = heroSlidesData[currentHeroIdx];
  const bgOverlay = document.getElementById('heroBgOverlay');
  const tagEl = document.getElementById('heroTag');
  const titleEl = document.getElementById('heroTitle');
  const descEl = document.getElementById('heroDesc');
  const dots = document.querySelectorAll('#heroDotsWrap .s-dot');

  if (bgOverlay) bgOverlay.style.backgroundImage = `url('${slide.bg}')`;
  if (tagEl) tagEl.textContent = slide.tag;
  if (titleEl) titleEl.textContent = slide.title;
  if (descEl) descEl.textContent = slide.desc;

  dots.forEach((dot, i) => dot.classList.toggle('active', i === currentHeroIdx));
}

function gotoHeroSlide(idx) {
  currentHeroIdx = idx;
  updateHeroView();
  resetHeroAutoPlay();
}

function startHeroAutoPlay() {
  heroInterval = setInterval(() => {
    currentHeroIdx = (currentHeroIdx + 1) % heroSlidesData.length;
    updateHeroView();
  }, 6000);
}

function resetHeroAutoPlay() {
  clearInterval(heroInterval);
  startHeroAutoPlay();
}

/* --------------------------------------------------------------------------
   8. ตั้งค่า Event Listeners ทั้งหมด
   -------------------------------------------------------------------------- */
function setupEventListeners() {
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  const searchCloseBtn = document.getElementById('searchCloseBtn');

  if (searchInput) {
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSearch(searchInput.value);
      }
    });

    if (searchBtn) {
      searchBtn.addEventListener('click', (e) => {
        e.preventDefault();
        handleSearch(searchInput.value);
      });
    }

    if (searchCloseBtn) {
      searchCloseBtn.addEventListener('click', () => {
        searchInput.value = '';
        applyFilters();
      });
    }
  }

  // Accordion Drawer ทางซ้าย
  document.querySelectorAll('.acc-header').forEach(header => {
    header.addEventListener('click', () => {
      const item = header.parentElement;
      item.classList.toggle('open');
    });
  });

  // ตัวกรองภูมิภาคย่อย (Sidebar Items)
  document.querySelectorAll('.acc-sub-item').forEach(subItem => {
    subItem.addEventListener('click', () => {
      document.querySelectorAll('.acc-sub-item').forEach(el => el.classList.remove('active'));
      subItem.classList.add('active');
      activeRegionFilter = subItem.dataset.filter;
      applyFilters();
    });
  });

  // ตัวกรองชิปฤดูกาล (Season Chips)
  document.querySelectorAll('.chip-season').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip-season').forEach(el => el.classList.remove('active'));
      chip.classList.add('active');
      activeSeason = chip.dataset.season;
      applyFilters();
    });
  });

  // สวิตช์แท็บ Modal
  document.getElementById('tabBtnGallery')?.addEventListener('click', () => switchModalTab('gallery'));
  document.getElementById('tabBtnRadar')?.addEventListener('click', () => switchModalTab('radar'));

  // ปิด Modal
  const modal = document.getElementById('mediaPortalModal');
  document.getElementById('modalCloseBtn')?.addEventListener('click', () => modal.classList.remove('show'));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('show');
  });

  // ปุ่มเลื่อนแกลเลอรีภาพถ่าย
  document.getElementById('galPrevBtn')?.addEventListener('click', () => {
    gotoGallerySlide((currentGalleryIdx - 1 + currentGalleryImages.length) % currentGalleryImages.length);
  });
  document.getElementById('galNextBtn')?.addEventListener('click', () => {
    gotoGallerySlide((currentGalleryIdx + 1) % currentGalleryImages.length);
  });

  // ปุ่ม Hero Slider
  document.getElementById('heroPrevBtn')?.addEventListener('click', () => {
    gotoHeroSlide((currentHeroIdx - 1 + heroSlidesData.length) % heroSlidesData.length);
  });
  document.getElementById('heroNextBtn')?.addEventListener('click', () => {
    gotoHeroSlide((currentHeroIdx + 1) % heroSlidesData.length);
  });
  document.getElementById('btnHeroOpen')?.addEventListener('click', () => {
    const slide = heroSlidesData[currentHeroIdx];
    openDestinationModal(slide.id);
  });
}