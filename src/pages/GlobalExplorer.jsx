import React, { useRef, useEffect, useState, useContext, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as THREE from 'three';
import { AppContext } from '../context/AppContext';
import { geoRegions } from '../data/geoArtData';
import { isLandAt } from '../data/earthLandMask';
import GestureCameraHUD from '../components/GestureCameraHUD';
import { ArtworkImage } from '../components/ArtworkImage';
import { getAssetUrl } from '../utils/assetUrl';
import {
  Globe as GlobeIcon,
  ArrowLeft,
  Landmark,
  Palette,
  MapPin,
  ExternalLink,
  Layers,
  Compass,
  ChevronRight,
  ShieldAlert,
  Clock
} from 'lucide-react';

const ERA_TIMELINES = [
  { id: 'all', nameZh: '全部历史跨度', nameEn: 'All Eras', range: [300, 2020] },
  { id: 'renaissance', nameZh: '文艺复兴 (1400–1550)', nameEn: 'Renaissance (1400-1550)', range: [1400, 1550] },
  { id: 'baroque', nameZh: '巴洛克与矫饰 (1550–1750)', nameEn: 'Baroque & Mannerism (1550-1750)', range: [1550, 1750] },
  { id: 'neoclassical', nameZh: '新古典与启蒙 (1750–1880)', nameEn: 'Neoclassical & 19th c. (1750-1880)', range: [1750, 1880] },
  { id: 'modernism', nameZh: '现代先锋与战后 (1880–1980)', nameEn: 'Modernism & Avant-Garde (1880-1980)', range: [1880, 1980] }
];

function parseArtworkYearRange(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return [1400, 1980];
  const matches = dateStr.match(/\b\d{3,4}\b/g);
  if (!matches || matches.length === 0) return [1400, 1980];
  const years = matches.map(m => parseInt(m, 10)).filter(y => y >= 300 && y <= 2100);
  if (years.length === 0) return [1400, 1980];
  if (years.length === 1) return [years[0], years[0]];
  return [Math.min(...years), Math.max(...years)];
}

function isArtworkInEra(artwork, [startYear, endYear]) {
  const [artStart, artEnd] = parseArtworkYearRange(artwork.date);
  return artStart <= endYear && artEnd >= startYear;
}

// Math helper: Lat/Lng to 3D Cartesian coordinates on sphere
function latLngToVector3(lat, lng, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

// High-grade circular soft-radial glow sprite texture for WebGL particles
function createGlowPointTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(186, 230, 253, 1)');
  grad.addColorStop(0.60, 'rgba(56, 189, 248, 0.90)');
  grad.addColorStop(0.85, 'rgba(14, 165, 233, 0.40)');
  grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// Cultural Geographic Clusters for easy navigation and neighbor shuttling
const REGION_CLUSTERS = [
  {
    id: 'italy',
    name: '🇮🇹 意大利文艺复兴与古典重镇',
    shortName: '🇮🇹 意大利圈',
    ids: ['milan-lombardy', 'turin-piedmont', 'florence-tuscany', 'rome-vatican', 'venice-veneto']
  },
  {
    id: 'westEurope',
    name: '⚜️ 西欧低地与英伦',
    shortName: '⚜️ 西欧与低地',
    ids: ['paris-france', 'marseille-france', 'brussels-lowcountries', 'london-uk']
  },
  {
    id: 'centralIberia',
    name: '🏰 中欧与伊比利亚半岛',
    shortName: '🏰 中欧与伊比利亚',
    ids: ['berlin-germany', 'vienna-austria', 'prague-czech', 'zurich-switzerland', 'barcelona-spain', 'madrid-bilbao-spain']
  },
  {
    id: 'americasOther',
    name: '🌐 美洲与全球其他重镇',
    shortName: '🌐 美洲与其他',
    ids: ['newyork-eastcoast', 'washington-charlottesville', 'chicago-midwest', 'losangeles-westcoast', 'brasilia-brazil', 'noumea-oceania']
  }
];

// European 2nd-Level Country/Cultural Zone Organization (Solves high density clustering)
const EUROPE_COUNTRIES = [
  {
    id: 'italy',
    nameZh: '意大利',
    nameEn: 'Italy',
    flag: '🇮🇹',
    regionIds: ['milan-lombardy', 'turin-piedmont', 'florence-tuscany', 'rome-vatican', 'venice-veneto'],
    summaryZh: '文艺复兴发源地、巴洛克风暴与古典神殿',
    lat: 42.5,
    lng: 12.5
  },
  {
    id: 'france',
    nameZh: '法国',
    nameEn: 'France',
    flag: '🇫🇷',
    regionIds: ['paris-france', 'marseille-france'],
    summaryZh: '哥特大教堂、洛可可宫廷与现代柯布西耶探索',
    lat: 46.5,
    lng: 2.5
  },
  {
    id: 'spain',
    nameZh: '西班牙',
    nameEn: 'Spain',
    flag: '🇪🇸',
    regionIds: ['barcelona-spain', 'madrid-bilbao-spain'],
    summaryZh: '高迪加泰罗尼亚新艺术、伊斯兰摩尔遗风与解构先锋',
    lat: 40.2,
    lng: -3.7
  },
  {
    id: 'germany',
    nameZh: '德国',
    nameEn: 'Germany',
    flag: '🇩🇪',
    regionIds: ['berlin-germany'],
    summaryZh: '包豪斯现代主义摇篮、表现主义与普鲁士古典重器',
    lat: 52.52,
    lng: 13.40
  },
  {
    id: 'austria',
    nameZh: '奥地利',
    nameEn: 'Austria',
    flag: '🇦🇹',
    regionIds: ['vienna-austria'],
    summaryZh: '维也纳分离派、哈布斯堡巴洛克皇城与瓦格纳现代探索',
    lat: 48.20,
    lng: 16.37
  },
  {
    id: 'uk',
    nameZh: '英国',
    nameEn: 'United Kingdom',
    flag: '🇬🇧',
    regionIds: ['london-uk'],
    summaryZh: '垂直哥特式、工艺美术运动与高技派（High-Tech）建筑',
    lat: 51.50,
    lng: -0.12
  },
  {
    id: 'lowcountries',
    nameZh: '低地国家 (比利时/荷兰)',
    nameEn: 'Low Countries',
    flag: '🇧🇪',
    regionIds: ['brussels-lowcountries'],
    summaryZh: '霍塔新艺术运动有机植物形态与风格派新造型主义',
    lat: 50.85,
    lng: 4.35
  },
  {
    id: 'switzerland',
    nameZh: '瑞士',
    nameEn: 'Switzerland',
    flag: '🇨🇭',
    regionIds: ['zurich-switzerland'],
    summaryZh: '达达主义发源地与勒·柯布西耶晚期展馆',
    lat: 47.37,
    lng: 8.54
  },
  {
    id: 'czech',
    nameZh: '捷克',
    nameEn: 'Czech Republic',
    flag: '🇨🇿',
    regionIds: ['prague-czech'],
    summaryZh: '中欧百塔之城、波希米亚哥特、巴洛克与立体主义建筑实验',
    lat: 50.07,
    lng: 14.43
  }
];

const EUROPE_REGION_IDS = new Set(EUROPE_COUNTRIES.flatMap(c => c.regionIds));
const isEuropeRegion = (region) => Boolean(region && EUROPE_REGION_IDS.has(region.id));

// Geographically verified vector continent footprints ([lat, lng] polygons on equirectangular projection)
const CONTINENT_POLYGONS = [
  // 1. Iberia (Spain & Portugal)
  [[36, -6], [36.5, -9], [42, -9], [43.5, -8.5], [43.5, -1.8], [42.5, 3], [36, -6]],
  // 2. Continental Europe, Eastern Europe & Eurasia (Contiguous from France, Low Countries, Germany, Poland, Baltic, Ukraine, Russia across to China & Pacific)
  [
    [43.5, -1.8], [46, -1.5], [48.5, -4.5], [50, 1.5], [51, 2.5], [53.5, 7], [55, 8.5], [54.5, 10], 
    [54.5, 14], [54.5, 19], [56, 21], [58, 22], [59.5, 26], [60, 30], [67, 45], [72, 70], [76, 100], 
    [73, 135], [65, 175], [60, 165], [52, 142], [43, 132], [40, 124], [39, 118], [37, 122], [32, 121], 
    [22, 114], [21, 108], [11, 107], [8.5, 105], [13, 100], [21, 97], [22, 89], [20, 86], [16, 82], 
    [8, 77.5], [15, 74], [19, 73], [23, 68], [25, 62], [27, 51], [30, 48], [33, 36], [36.5, 32], 
    [38, 27], [41, 29], [44.5, 29], [46, 31], [45, 36], [42, 41], [40, 50], [46, 48], [48, 24], 
    [45, 20], [45.5, 13.5], [43.8, 7.5], [43, 6], [43.5, 3.5], [43.5, -1.8]
  ],
  // 3. British Isles (Great Britain & Ireland)
  [[50, -5.5], [50.5, 1.5], [53, 0.5], [56, -2], [58.5, -3.5], [58.5, -5], [55.5, -5], [53.5, -3], [51.5, -5], [50, -5.5]],
  [[51.5, -9.5], [52, -6], [54.5, -5.5], [55.3, -7.5], [54, -10], [51.5, -9.5]],
  // 4. Scandinavia & Finland (Norway, Sweden, Finland)
  [[55.5, 12.5], [58, 11], [62, 5], [69, 15], [71, 26], [70, 28], [65, 25], [60, 24], [60, 30], [60, 20], [56, 13], [55.5, 12.5]],
  // 5. Italian Peninsula ("the boot") & Sicily
  [[44, 8], [44, 12.5], [41.5, 15.8], [40, 18], [40, 16], [38, 16], [38, 15.5], [40.5, 14.5], [43.5, 10.5], [44, 8]],
  [[37, 12.5], [38.2, 13.5], [38, 15.5], [36.7, 15], [37, 12.5]],
  // 6. Balkans & Greece (Peloponnese, Attica & Aegean)
  [[45, 15], [45, 20], [44, 28], [41.5, 27], [40.5, 23], [38, 24], [36.5, 23], [37, 21.5], [39.5, 20], [42, 18], [45, 15]],
  // 7. Turkey / Anatolia
  [[41, 26.5], [42, 28.5], [41.5, 35], [41, 41.5], [37, 43], [36.5, 36], [36, 32], [37, 27], [40, 26], [41, 26.5]],
  // 8. Arabian Peninsula & Levant
  [[30, 34], [31, 36], [30, 48], [25, 55], [23, 59], [17, 54], [13, 45], [12.5, 43.5], [20, 40], [28, 35], [30, 34]],
  // 9. Sri Lanka
  [[9.5, 80], [8.5, 81.5], [6, 81], [6, 80], [8, 79.5], [9.5, 80]],
  // 10. Japan (Honshu, Hokkaido, Kyushu)
  [[31, 130.5], [33.5, 130], [35.5, 135.5], [37, 137], [41, 140], [45, 142], [43, 145.5], [39, 142], [35.5, 140.5], [33.5, 135.5], [31, 130.5]],
  // 11. Korean Peninsula
  [[34.5, 126], [37.5, 126], [38.5, 128.5], [35.5, 129.5], [34.5, 126]],
  // 12. Taiwan & Hainan
  [[25.3, 121.5], [24, 122], [22, 121], [22, 120], [25, 121], [25.3, 121.5]],
  [[20, 110.5], [19.5, 111], [18.2, 109.5], [18.5, 108.5], [19.8, 108.5], [20, 110.5]],
  // 13. Southeast Asia (Indochina & Malay Peninsula)
  [[21, 108], [11, 107], [8.5, 105], [1.5, 104], [3, 101], [6, 100], [13, 100], [18, 96], [21, 97], [21, 108]],
  // 14. Indonesian Archipelago: Sumatra, Java, Borneo, Philippines, New Guinea
  [[5.5, 95.5], [3, 98.5], [-2.5, 104], [-5.5, 106], [-3.5, 102], [0, 99], [5.5, 95.5]],
  [[-6, 106], [-7, 110], [-7.5, 114], [-8.5, 114], [-8, 108], [-6, 106]],
  [[6.5, 117], [5, 119], [-3.5, 116], [-3.5, 111], [1.5, 109], [4, 114], [6.5, 117]],
  [[18, 120.5], [16, 122], [13, 124], [7, 126], [6, 124.5], [10, 122], [14, 120], [18, 120.5]],
  [[-0.5, 131], [-3, 136], [-8, 147], [-9.5, 149], [-8, 141], [-4, 135], [-0.5, 131]],
  // 15. Africa
  [[36, -6], [37, 10], [33, 11], [32, 24], [31.5, 32], [28, 34], [22, 37], [12, 44], [11.5, 51], [5, 48], [-11, 40], [-25, 33], [-34.5, 26], [-34.5, 18.5], [-22, 14.5], [-5, 12], [4.5, 8.5], [5, 1.5], [4.5, -4], [5, -7.5], [15, -17], [28, -13], [36, -6]],
  // 16. Madagascar
  [[-12, 49.5], [-16, 50.5], [-25, 47], [-25.5, 44], [-16, 44], [-12, 49.5]],
  // 17. North America (USA, Canada, Alaska, Mexico, Florida, Yucatan with accurate Gulf of Mexico)
  [
    [25, -80], [30, -81.5], [35, -75.5], [41, -72], [44, -66], [47, -64], [52, -55.5], [59, -64], 
    [62, -66], [71, -70], [70, -125], [71, -156], [65, -168], [58, -158], [55, -132], [49, -125], 
    [38, -123], [32, -117], [24, -110], [23, -107], [20, -105], [16, -97], [16, -94], [18.5, -96], 
    [21.5, -97.5], [26, -97], [29, -94], [30, -88], [29.5, -84], [25, -80]
  ],
  // 18. Yucatan Peninsula
  [[21.5, -87], [21.5, -90.5], [18.5, -91], [18.5, -88], [21.5, -87]],
  // 19. Central America & Panama Isthmus (Seamless connection from North to South America)
  [[16, -94], [15, -88], [14, -83.5], [9, -77.5], [8, -77], [7.5, -80], [8.5, -83.5], [13.5, -87.5], [16, -94]],
  // 20. Greenland
  [[60, -44], [65, -53], [76, -70], [83, -30], [76, -18], [65, -35], [60, -44]],
  // 21. Caribbean (Cuba & Greater Antilles)
  [[23, -82], [22, -84.5], [20, -75], [21.5, -74], [23, -82]],
  // 22. South America
  [[8, -77], [12, -72], [10.5, -62], [6, -51], [-5, -35], [-14, -39], [-23, -42], [-35, -57], [-45, -65], [-55, -66], [-55, -71], [-45, -75], [-35, -73], [-18, -71], [-5, -81], [5, -77.5], [8, -77]],
  // 23. Australia
  [[-11, 142], [-15, 145.5], [-24, 153], [-33, 152], [-38, 147], [-38, 141], [-35, 136], [-32, 132], [-35, 118], [-26, 113], [-20, 119], [-15, 124], [-12, 131], [-12, 136], [-17, 139], [-11, 142]],
  // 24. Tasmania
  [[-41, 145], [-41, 148], [-43.5, 147.5], [-43, 145], [-41, 145]],
  // 25. New Zealand (North & South Islands)
  [[-35, 173], [-37, 175], [-39, 178], [-41.5, 175], [-39, 174], [-35, 173]],
  [[-41, 173], [-44, 171], [-46.5, 168], [-46, 166.5], [-42, 171], [-41, 173]],
  // 26. Antarctica
  [[-65, -180], [-65, 180], [-88, 180], [-88, -180], [-65, -180]]
];

export default function GlobalExplorer() {
  const { isDark, formatArtworkTitle } = useContext(AppContext);

  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const globeRef = useRef(null);
  const pinsGroupRef = useRef(null);
  const pinMeshesRef = useRef([]);

  const [selectedRegion, setSelectedRegion] = useState(geoRegions[0]);
  const [hoveredRegion, setHoveredRegion] = useState(null);
  const [activeClusterFilter, setActiveClusterFilter] = useState('all');
  const [europeNavMode, setEuropeNavMode] = useState('artwork_view'); // 'artwork_view' by default; 'country_select' triggered by fist when facing Europe
  const [activeCountryIndex, setActiveCountryIndex] = useState(0);
  const [isAirBrakeActive, setIsAirBrakeActive] = useState(false);

  // 4D Spatiotemporal Timeline Scrubber State (1400 - 1980)
  const [selectedEra, setSelectedEra] = useState('all');
  const activeYearRange = useMemo(() => {
    return ERA_TIMELINES.find(e => e.id === selectedEra)?.range || [300, 2020];
  }, [selectedEra]);
  const activeYearRangeRef = useRef(activeYearRange);
  useEffect(() => {
    activeYearRangeRef.current = activeYearRange;
  }, [activeYearRange]);

  const isEraActive = selectedEra !== 'all';
  const displayedArtworks = useMemo(() => {
    if (!isEraActive) return selectedRegion.artworks.map(w => ({ ...w, isMatchingEra: true }));
    const matching = [];
    const others = [];
    selectedRegion.artworks.forEach(w => {
      if (isArtworkInEra(w, activeYearRange)) {
        matching.push({ ...w, isMatchingEra: true });
      } else {
        others.push({ ...w, isMatchingEra: false });
      }
    });
    return [...matching, ...others];
  }, [selectedRegion, isEraActive, activeYearRange]);

  // Decoupled Zero-React-Re-render City Labels: Direct GPU transform DOM element cache
  const cityLabelsLayerRef = useRef(null);
  const cityLabelDomsRef = useRef({});

  // Dynamic Interruption and Air-Brake hooks
  const triggerShockwaveRef = useRef(null);
  const airBrakeRefCurrent = useRef({ active: false, lastActiveTime: 0, opacity: 0 });

  // Keep references to state so Three.js render loop and callbacks don't trigger unmounts
  const selectedRegionRef = useRef(selectedRegion);
  useEffect(() => {
    selectedRegionRef.current = selectedRegion;
  }, [selectedRegion]);

  const hoveredRegionRef = useRef(hoveredRegion);
  useEffect(() => {
    hoveredRegionRef.current = hoveredRegion;
  }, [hoveredRegion]);

  const europeNavModeRef = useRef(europeNavMode);
  useEffect(() => {
    europeNavModeRef.current = europeNavMode;
  }, [europeNavMode]);

  const activeCountryIndexRef = useRef(activeCountryIndex);
  useEffect(() => {
    activeCountryIndexRef.current = activeCountryIndex;
  }, [activeCountryIndex]);

  // 1. Rotation & Pan Sensitivity (persisted in localStorage)
  const [rotationSensitivity, setRotationSensitivity] = useState(() => {
    try {
      const saved = localStorage.getItem('art_gesture_rot_sens');
      if (saved) {
        const parsed = parseFloat(saved);
        if (!Number.isNaN(parsed) && parsed >= 0.4 && parsed <= 2.4) return parsed;
      }
    } catch {}
    return 1.0;
  });

  const rotationSensitivityRef = useRef(rotationSensitivity);
  useEffect(() => {
    rotationSensitivityRef.current = rotationSensitivity;
    try {
      localStorage.setItem('art_gesture_rot_sens', String(rotationSensitivity));
    } catch {}
  }, [rotationSensitivity]);

  // 2. Zoom Sensitivity (persisted in localStorage)
  const [zoomSensitivity, setZoomSensitivity] = useState(() => {
    try {
      const saved = localStorage.getItem('art_gesture_zoom_sens');
      if (saved) {
        const parsed = parseFloat(saved);
        if (!Number.isNaN(parsed) && parsed >= 0.4 && parsed <= 2.4) return parsed;
      }
    } catch {}
    return 1.0;
  });

  const zoomSensitivityRef = useRef(zoomSensitivity);
  useEffect(() => {
    zoomSensitivityRef.current = zoomSensitivity;
    try {
      localStorage.setItem('art_gesture_zoom_sens', String(zoomSensitivity));
    } catch {}
  }, [zoomSensitivity]);

  // Timestamp tracker to ensure strictly ONE discrete step per European country navigation action
  const lastCountryStepTimeRef = useRef(0);

  // Orbital Controls State with Momentum & Hand Pan Inertia + Elastic Shock Absorption
  const controlsRef = useRef({
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    prevMouseX: 0,
    prevMouseY: 0,
    velocityX: 0,
    velocityY: 0,
    lastMoveTime: 0,
    targetTheta: 1.731,
    targetPhi: 0.777,
    currentTheta: 1.731,
    currentPhi: 0.777,
    targetDist: 3.8,
    currentDist: 3.8,
    autoRotate: true,
    lastInteractionTime: Date.now(),
    // Elastic Kinetic Interruption Physics (Harmonic oscillator squash & rebound)
    interruptSquash: 1.0,
    interruptVelocity: 0
  });

  // Focus and select European Country by index (with smooth spherical camera guidance)
  const focusCountryByIndex = useCallback((index) => {
    const safeIdx = (index + EUROPE_COUNTRIES.length) % EUROPE_COUNTRIES.length;
    setActiveCountryIndex(safeIdx);
    const country = EUROPE_COUNTRIES[safeIdx];
    if (!country) return;

    // Point to the primary representative region
    const primaryReg = geoRegions.find(r => r.id === country.regionIds[0]);
    if (primaryReg) {
      setSelectedRegion(primaryReg);
    }

    const P = latLngToVector3(country.lat, country.lng, 1.0);
    const targetPhi = Math.acos(Math.max(-0.999, Math.min(0.999, P.y)));
    const targetTheta = Math.atan2(P.x, P.z);

    const c = controlsRef.current;
    const currentMod = c.currentTheta % (Math.PI * 2);
    let diff = (targetTheta - currentMod) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;

    c.targetTheta = c.currentTheta + diff;
    c.targetPhi = Math.max(0.18, Math.min(Math.PI - 0.18, targetPhi));
    c.targetDist = 3.5;
    c.velocityX = 0;
    c.velocityY = 0;
    c.autoRotate = false;
    c.lastInteractionTime = Date.now();

    const cardElem = document.getElementById(`europe-country-${country.id}`);
    if (cardElem) {
      cardElem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  const focusCountryByIndexRef = useRef(focusCountryByIndex);
  useEffect(() => {
    focusCountryByIndexRef.current = focusCountryByIndex;
  }, [focusCountryByIndex]);

  // Smoothly Focus Camera onto a Region with 100% Exact Mathematical Centering & Adaptive European Zoom
  const focusRegion = useCallback((region, enterArtworkView = true) => {
    if (!region) return;
    setSelectedRegion(region);

    const isEurope = isEuropeRegion(region);
    if (isEurope) {
      const cIdx = EUROPE_COUNTRIES.findIndex(c => c.regionIds.includes(region.id));
      if (cIdx !== -1) {
        setActiveCountryIndex(cIdx);
      }
      if (enterArtworkView) {
        setEuropeNavMode('artwork_view');
      }
    } else {
      setEuropeNavMode('artwork_view');
    }

    // Exact spherical vector from origin to region pin
    const P = latLngToVector3(region.lat, region.lng, 1.0);
    const targetPhi = Math.acos(Math.max(-0.999, Math.min(0.999, P.y)));
    const targetTheta = Math.atan2(P.x, P.z);

    const c = controlsRef.current;
    // Shortest angular travel path around the globe
    const currentMod = c.currentTheta % (Math.PI * 2);
    let diff = (targetTheta - currentMod) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;

    c.targetTheta = c.currentTheta + diff;
    c.targetPhi = Math.max(0.18, Math.min(Math.PI - 0.18, targetPhi));

    // Adaptive Zoom Distance: Close-up 3.4 for dense European clusters to spread out pins; 4.5 for others
    c.targetDist = isEurope ? 3.4 : 4.5;

    c.velocityX = 0;
    c.velocityY = 0;
    c.autoRotate = false;
    c.lastInteractionTime = Date.now();
  }, []);

  const focusRegionRef = useRef(focusRegion);
  useEffect(() => {
    focusRegionRef.current = focusRegion;
  }, [focusRegion]);

  // Stable Gesture Action Dispatcher (Handles hand pan translation with physical inertia damping)
  // Stable Gesture Action Dispatcher (Handles hand pan translation with physical inertia damping)
  const handleGestureAction = useCallback((action) => {
    if (action.type === 'no_hand') {
      // Hand out of frame: let physical inertia glide naturally
      return;
    }

    if (action.type === 'hand_hover') {
      // Active Air-Brake Interruption Animation:
      // Holding hand steady actively interrupts and dampens any spinning inertia with smooth spring settle
      const c = controlsRef.current;
      const cutSpeed = Math.hypot(c.velocityX, c.velocityY);
      
      if (cutSpeed > 0.0006) {
        // Trigger air-brake holographic visual field and HUD
        if (airBrakeRefCurrent.current) {
          airBrakeRefCurrent.current.active = true;
          airBrakeRefCurrent.current.lastActiveTime = Date.now();
        }
        setIsAirBrakeActive(true);

        // Elastic cushion
        const impulse = Math.min(0.04, 0.012 + cutSpeed * 1.4);
        c.interruptSquash = 1.0 - impulse;
        c.interruptVelocity = -impulse * 0.35;
        triggerShockwaveRef.current?.(Math.min(1.2, 0.5 + cutSpeed * 10));
      }

      // Strong aerodynamic drag
      c.velocityX *= 0.62;
      c.velocityY *= 0.62;
      c.targetTheta += (c.currentTheta - c.targetTheta) * 0.28;
      c.targetPhi += (c.currentPhi - c.targetPhi) * 0.28;
      if (Math.abs(c.velocityX) < 0.0002) c.velocityX = 0;
      if (Math.abs(c.velocityY) < 0.0002) c.velocityY = 0;
      return;
    }

    const inEurope = isEuropeRegion(selectedRegionRef.current);
    const inCountrySelect = inEurope && europeNavModeRef.current === 'country_select';

    // =========================================================================
    // 1. ISOLATED EUROPEAN COUNTRY SELECTION MODE:
    // Earth/Globe hand gestures are COMPLETELY SUSPENDED to prevent conflict!
    // =========================================================================
    if (inCountrySelect) {
      // User shows gesture "4" (or exit action):
      // Exits European country selection mode, restoring standard globe gesture control!
      if (action.type === 'exit_europe' || action.type === 'gesture_four') {
        setEuropeNavMode('artwork_view');
        return;
      }

      // Vertical hand pan: navigate between European countries
      // FIXED: Strictly ONE discrete step (+1 or -1) per hand motion, regardless of swipe amplitude or speed
      if (action.type === 'hand_pan') {
        const now = Date.now();
        if (now - lastCountryStepTimeRef.current < 550) {
          return; // Debounce lock: single action triggers exactly one country switch
        }
        lastCountryStepTimeRef.current = now;

        if (action.direction === 'pan_up') {
          focusCountryByIndexRef.current?.(activeCountryIndexRef.current - 1);
        } else if (action.direction === 'pan_down') {
          focusCountryByIndexRef.current?.(activeCountryIndexRef.current + 1);
        }
        // Deliberately discard pan_left and pan_right to prevent rotating globe!
        return;
      }

      // Fist confirms the country selection and enters artwork detail view
      if (action.type === 'fist') {
        setEuropeNavMode('artwork_view');
        const country = EUROPE_COUNTRIES[activeCountryIndexRef.current];
        if (country) {
          const primaryReg = geoRegions.find(r => r.id === country.regionIds[0]);
          if (primaryReg) {
            focusRegionRef.current?.(primaryReg, true);
          }
        }
        return;
      }

      // Discard zoom and any other gestures in country select mode
      return;
    }

    // =========================================================================
    // 2. NORMAL GLOBE EXPLORATION MODE:
    // =========================================================================
    if (action.type === 'exit_europe' || action.type === 'gesture_four') {
      // If user makes gesture 4 while in artwork view, safely return
      return;
    }

    const c = controlsRef.current;
    c.autoRotate = false;
    c.lastInteractionTime = Date.now();

    if (action.type === 'hand_pan') {
      // Hand Translation: smooth natural rotation with satisfying physical momentum & immediate interruption
      // Reverse sign so the visible front face of the globe rotates in the direction the hand moves
      // Scaled by independent rotation sensitivity
      const rotSens = rotationSensitivityRef.current || 1.0;
      const panSensX = 3.6 * rotSens;
      const panSensY = 2.8 * rotSens;

      // Interrupt previous flight by starting from live on-screen presentation value:
      c.targetTheta = c.currentTheta - action.deltaX * panSensX;
      c.targetPhi = Math.max(0.18, Math.min(Math.PI - 0.18, c.currentPhi + action.deltaY * panSensY));

      // Natural impulse velocity (scaled with rotation sensitivity)
      const impulseMultiplier = 0.85 * Math.pow(rotSens, 0.75);
      c.velocityX = -action.deltaX * panSensX * impulseMultiplier;
      c.velocityY = action.deltaY * panSensY * impulseMultiplier;
    } else if (action.type === 'zoom') {
      // Interrupt ongoing rotation during zoom for a steady, focused viewport
      c.velocityX *= 0.5;
      c.velocityY *= 0.5;
      c.targetTheta = c.currentTheta;
      c.targetPhi = c.currentPhi;

      const zoomSens = zoomSensitivityRef.current || 1.0;
      const zoomStep = 1.8 * zoomSens;
      c.targetDist = Math.max(3.2, Math.min(7.8, c.targetDist + action.delta * zoomStep));
    } else if (action.type === 'fist') {
      // Hard stop rotation on selection with elastic shock absorption cushion
      const cutSpeed = Math.hypot(c.velocityX, c.velocityY);
      if (cutSpeed > 0.0008) {
        const impulse = Math.min(0.045, 0.015 + cutSpeed * 1.5);
        c.interruptSquash = 1.0 - impulse;
        c.interruptVelocity = -impulse * 0.4;
        triggerShockwaveRef.current?.(1.0);
      }
      c.velocityX = 0;
      c.velocityY = 0;
      c.targetTheta = c.currentTheta;
      c.targetPhi = c.currentPhi;
      // Center-of-Screen Selection (Fixed: Locks onto region closest to central line of sight)
      const cam = cameraRef.current;
      if (cam) {
        const camDir = cam.position.clone().normalize();
        let centerRegion = null;
        let maxDot = -Infinity;

        geoRegions.forEach((reg) => {
          const pinVec = latLngToVector3(reg.lat, reg.lng, 1.0).normalize();
          const dot = pinVec.dot(camDir);
          if (dot > maxDot) {
            maxDot = dot;
            centerRegion = reg;
          }
        });

        if (centerRegion && maxDot > 0.12) {
          if (isEuropeRegion(centerRegion)) {
            const cIdx = EUROPE_COUNTRIES.findIndex(c => c.regionIds.includes(centerRegion.id));
            if (cIdx !== -1) {
              setActiveCountryIndex(cIdx);
            }
            setEuropeNavMode('country_select');
            focusRegionRef.current?.(centerRegion, false);
          } else {
            focusRegionRef.current?.(centerRegion, true);
          }
        }
      }
    } else if (action.type === 'fist_again') {
      if (inEurope && europeNavModeRef.current === 'artwork_view') {
        // Return to European country select list
        setEuropeNavMode('country_select');
      } else {
        const sidebarBody = document.querySelector('.explorer-sidebar-body');
        if (sidebarBody) {
          sidebarBody.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    }
  }, []);

  // Three.js WebGL Scene Initialization (ONLY RUNS ONCE ON MOUNT / THEME CHANGE)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // 1. Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 2. Camera
    const baseFov = 45;
    const mobileHorizontalFov = 56;
    const aspect = width / height;
    const fov = aspect < 1.0 
      ? 2 * Math.atan(Math.tan((mobileHorizontalFov * Math.PI) / 360) / aspect) * (180 / Math.PI)
      : baseFov;

    // 2. Camera: Dynamically scale portrait FOV so the 3D globe is framed comfortably on mobile screens
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
    const initialDist = aspect < 1.0 ? 4.0 : 3.8;
    camera.position.set(0, 0, initialDist);
    controlsRef.current.currentDist = initialDist;
    controlsRef.current.targetDist = initialDist;
    controlsRef.current.currentTheta = 1.731;
    controlsRef.current.targetTheta = 1.731;
    controlsRef.current.currentPhi = 0.777;
    controlsRef.current.targetPhi = 0.777;
    cameraRef.current = camera;

    // 3. Renderer with calibrated dynamic range exposure
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.82 : 1.68;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 4. Multi-Source Sci-Fi Lighting (Brightened, high-vibrancy specular & diffuse)
    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 2.8 : 3.0);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xfffaf0, isDark ? 3.6 : 3.2);
    dirLight1.position.set(6, 8, 7);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x7dd3fc, isDark ? 2.4 : 2.0);
    dirLight2.position.set(-7, -2, -5);
    scene.add(dirLight2);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.4);
    scene.add(hemiLight);

    // 5. High-Fidelity 2D Glowing Sci-Fi Continent Particle Globe (高密度柔光粒子网格)
    const globeRadius = 2.4;
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // 5a. Inner Dark Void Core (Occludes backside particles for authentic 3D spherical depth)
    const coreGeo = new THREE.SphereGeometry(globeRadius * 0.992, 48, 48);
    const coreMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x050811 : 0x0a1628
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    globeGroup.add(coreMesh);

    // 5b. Particle Sprite Texture (Circular radial soft glow for atmosphere and background)
    const glowTex = createGlowPointTexture();

    // 5c. True 2D High-Density Luminous Points Mesh (THREE.Points with Additive Glow)
    const particleCount = 55000;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleColors = new Float32Array(particleCount * 3);

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: isDark ? 0.040 : 0.034,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: isDark ? 0.96 : 0.90,
      blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false
    });

    const particleMesh = new THREE.Points(particleGeo, particleMat);
    globeGroup.add(particleMesh);
    globeRef.current = particleMesh;

    const goldenPhi = Math.PI * (Math.sqrt(5) - 1);
    const tempColor = new THREE.Color();

    // Offscreen Canvas for Geographic Sampling (1024x512 equirectangular map)
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 1024;
    sampleCanvas.height = 512;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    // Step 1: Draw instant offline continent vector polygons (White ocean = 255, Black land = 0)
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, 1024, 512);
    sCtx.fillStyle = '#000000';

    CONTINENT_POLYGONS.forEach(poly => {
      sCtx.beginPath();
      poly.forEach(([lat, lng], idx) => {
        const px = Math.round(((lng + 180) / 360) * 1024);
        const py = Math.round(((90 - lat) / 180) * 512);
        if (idx === 0) sCtx.moveTo(px, py);
        else sCtx.lineTo(px, py);
      });
      sCtx.closePath();
      sCtx.fill();
    });

    function computeParticles(data, w, h) {
      let count = 0;
      const totalSamples = 175000;

      for (let i = 0; i < totalSamples && count < particleCount; i++) {
        const yNorm = 1 - (i / (totalSamples - 1)) * 2;
        const phi = Math.acos(Math.max(-0.999, Math.min(0.999, yNorm)));
        const lat = 90 - (phi * 180) / Math.PI;
        const theta = (goldenPhi * i) % (Math.PI * 2);
        const lng = ((theta * 180) / Math.PI) - 180;

        // 1. Ground truth land check using true NASA 1024x512 Blue Marble landmask
        let isLand = isLandAt(lat, lng);

        // 2. Also check canvas data if available
        let brightness = 1.0;
        if (data && w && h) {
          const u = Math.max(0, Math.min(1, (lng + 180) / 360));
          const v = Math.max(0, Math.min(1, (90 - lat) / 180));
          const px = Math.min(w - 1, Math.floor(u * w));
          const py = Math.min(h - 1, Math.floor(v * h));
          const dIdx = (py * w + px) * 4;
          brightness = (data[dIdx] * 0.299 + data[dIdx + 1] * 0.587 + data[dIdx + 2] * 0.114) / 255;
          if (brightness < 0.50) {
            isLand = true;
          }
        }

        // Ocean reference matrix (1 in 48 samples or near equator)
        const isOceanBeacon = (!isLand) && ((i % 48 === 0) || Math.abs(lat) < 0.35);

        if (!isLand && !isOceanBeacon) {
          continue;
        }

        let radiusOffset = 1.002;

        if (isLand) {
          // Coastlines & islands vs interior continent highlands
          const isCoast = !isLandAt(lat + 0.6, lng) || !isLandAt(lat - 0.6, lng) || !isLandAt(lat, lng + 0.8) || !isLandAt(lat, lng - 0.8) || brightness >= 0.25;

          if (isCoast) {
            // Coastlines & island edges: sparkling diamond contrast
            radiusOffset = 1.006;
            if (isDark) {
              tempColor.setRGB(1.00, 1.00, 1.00); // Brilliant pure white highlight
            } else {
              tempColor.setRGB(0.12, 0.88, 0.98); // Crystal turquoise
            }
          } else {
            // Continent interior: luminous electric cyan
            radiusOffset = 1.003;
            if (isDark) {
              tempColor.setRGB(0.38, 0.94, 1.00); // Luminous electric cyan
            } else {
              tempColor.setRGB(0.08, 0.58, 0.98); // Vibrant Mediterranean cobalt
            }
          }
        } else {
          // Ocean reference markers
          radiusOffset = 1.001;
          if (isDark) {
            tempColor.setRGB(0.06, 0.20, 0.42); // Dim celestial navy
          } else {
            tempColor.setRGB(0.72, 0.82, 0.92); // Soft misty blue
          }
        }

        const pt = latLngToVector3(lat, lng, globeRadius * radiusOffset);
        const idx3 = count * 3;
        particlePositions[idx3] = pt.x;
        particlePositions[idx3 + 1] = pt.y;
        particlePositions[idx3 + 2] = pt.z;

        particleColors[idx3] = tempColor.r;
        particleColors[idx3 + 1] = tempColor.g;
        particleColors[idx3 + 2] = tempColor.b;

        count++;
      }

      for (let k = count; k < particleCount; k++) {
        const k3 = k * 3;
        particlePositions[k3] = 0;
        particlePositions[k3 + 1] = 0;
        particlePositions[k3 + 2] = 0;
        particleColors[k3] = 0;
        particleColors[k3 + 1] = 0;
        particleColors[k3 + 2] = 0;
      }

      particleGeo.attributes.position.needsUpdate = true;
      particleGeo.attributes.color.needsUpdate = true;
    }

    // Run initial computation immediately with vector continents + landmask
    computeParticles(sCtx.getImageData(0, 0, 1024, 512).data, 1024, 512);

    // Step 2: Asynchronously load NASA specular high-res texture to refine coastlines & islands
    const specularImg = new Image();
    specularImg.crossOrigin = 'anonymous';
    specularImg.src = getAssetUrl('textures/earth_specular_2048.jpg');
    specularImg.onload = () => {
      sCtx.drawImage(specularImg, 0, 0, 1024, 512);
      const detailedData = sCtx.getImageData(0, 0, 1024, 512).data;
      computeParticles(detailedData, 1024, 512);
    };

    // 5d. Atmospheric Floating Halo Particles (Dimmed to subtle whisper)
    const haloGeo = new THREE.BufferGeometry();
    const haloCoords = [];
    for (let i = 0; i < 480; i++) {
      const hr = globeRadius * (1.035 + Math.random() * 0.05);
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const sinPhi = Math.sin(phi);
      haloCoords.push(
        hr * sinPhi * Math.cos(theta),
        hr * sinPhi * Math.sin(theta),
        hr * Math.cos(phi)
      );
    }
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloCoords, 3));
    const haloMat = new THREE.PointsMaterial({
      size: 0.020,
      map: glowTex,
      color: isDark ? 0x38bdf8 : 0x0284c7,
      transparent: true,
      opacity: isDark ? 0.12 : 0.07,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const haloMesh = new THREE.Points(haloGeo, haloMat);
    globeGroup.add(haloMesh);

    // 5e. Great-Circle 3D Cultural Flight Arcs with Traveling Pulses
    const arcGroup = new THREE.Group();
    globeGroup.add(arcGroup);

    const ARC_ROUTES = [
      { from: [41.9, 12.5], to: [48.8, 2.3] },    // Rome - Paris
      { from: [48.8, 2.3], to: [51.5, -0.1] },    // Paris - London
      { from: [51.5, -0.1], to: [40.7, -74.0] },  // London - New York
      { from: [41.9, 12.5], to: [43.7, 11.2] },   // Rome - Florence
      { from: [48.8, 2.3], to: [41.4, 2.2] },     // Paris - Barcelona
      { from: [41.9, 12.5], to: [45.4, 12.3] },   // Rome - Venice
      { from: [45.4, 9.19], to: [45.0, 7.69] },   // Milan - Turin
      { from: [40.7, -74.0], to: [41.8, -87.6] }  // New York - Chicago
    ];

    const arcPulseMeshes = [];
    const pulseGeo = new THREE.SphereGeometry(0.022, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95
    });

    ARC_ROUTES.forEach((route, idx) => {
      const p1 = latLngToVector3(route.from[0], route.from[1], globeRadius * 1.008);
      const p2 = latLngToVector3(route.to[0], route.to[1], globeRadius * 1.008);

      const chordDist = p1.distanceTo(p2);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const midAltitude = globeRadius * (1.06 + Math.min(0.22, chordDist * 0.07));
      const controlPoint = mid.normalize().multiplyScalar(midAltitude);

      const curve = new THREE.QuadraticBezierCurve3(p1, controlPoint, p2);
      const curvePoints = curve.getPoints(44);
      const curveGeo = new THREE.BufferGeometry().setFromPoints(curvePoints);
      const curveMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: isDark ? 0.20 : 0.14,
        blending: THREE.AdditiveBlending
      });
      const arcLine = new THREE.Line(curveGeo, curveMat);
      arcGroup.add(arcLine);

      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      pulse.position.copy(p1);
      arcGroup.add(pulse);
      arcPulseMeshes.push({ mesh: pulse, curve, offset: idx * 0.1 });
    });

    // 5f. Deep Space Starfield (Dimmed to subtle ambience)
    const starsGeo = new THREE.BufferGeometry();
    const starCoords = [];
    for (let i = 0; i < 800; i++) {
      const r = 35 + Math.random() * 25;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      starCoords.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
    }
    starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starCoords, 3));
    const starsMat = new THREE.PointsMaterial({
      size: 0.022,
      color: isDark ? 0x94a3b8 : 0xcbd5e1,
      transparent: true,
      opacity: isDark ? 0.15 : 0.08
    });
    const starsMesh = new THREE.Points(starsGeo, starsMat);
    scene.add(starsMesh);

    // 5g. Kinetic Interruption Shockwave Ripple Ring (Additive Hologram)
    const shockwaveGeo = new THREE.RingGeometry(globeRadius * 0.99, globeRadius * 1.055, 64);
    const shockwaveMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x38bdf8 : 0x0284c7,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shockwaveMesh = new THREE.Mesh(shockwaveGeo, shockwaveMat);
    shockwaveMesh.visible = false;
    scene.add(shockwaveMesh);

    const shockwaveState = {
      active: false,
      progress: 0,
      intensity: 1.0
    };

    const triggerShockwave = (intensity = 1.0) => {
      shockwaveState.active = true;
      shockwaveState.progress = 0;
      shockwaveState.intensity = Math.min(1.5, Math.max(0.6, intensity));
      shockwaveMesh.visible = true;
      shockwaveMesh.quaternion.copy(camera.quaternion);
      shockwaveMesh.position.set(0, 0, 0);
      shockwaveMesh.scale.set(1.0, 1.0, 1.0);
    };
    triggerShockwaveRef.current = triggerShockwave;

    // 5h. Cybernetic Holographic Air-Brake Rings (AI Hand Gesture Braking Field)
    const airBrakeGroup = new THREE.Group();
    airBrakeGroup.visible = false;
    scene.add(airBrakeGroup);

    const abRing1Geo = new THREE.RingGeometry(globeRadius * 1.025, globeRadius * 1.042, 64);
    const abRing1Mat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x38bdf8 : 0x0ea5e9,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const abRing1 = new THREE.Mesh(abRing1Geo, abRing1Mat);
    airBrakeGroup.add(abRing1);

    const abRing2Geo = new THREE.RingGeometry(globeRadius * 1.062, globeRadius * 1.078, 64);
    const abRing2Mat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x60a5fa : 0x2563eb,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const abRing2 = new THREE.Mesh(abRing2Geo, abRing2Mat);
    airBrakeGroup.add(abRing2);

    const airBrakeRef = airBrakeRefCurrent.current;

    // 6. Flat Planar Geographic Region Pins (Tangential Reticles)
    const pinsGroup = new THREE.Group();
    globeGroup.add(pinsGroup);
    pinsGroupRef.current = pinsGroup;
    pinMeshesRef.current = [];

    const flatCircleGeo = new THREE.CircleGeometry(0.038, 24);
    const flatRingGeo = new THREE.RingGeometry(0.048, 0.076, 32);

    geoRegions.forEach((region) => {
      const pos = latLngToVector3(region.lat, region.lng, globeRadius);

      const pinRoot = new THREE.Group();
      pinRoot.position.copy(pos.clone().multiplyScalar(1.002));
      pinRoot.lookAt(pos.clone().multiplyScalar(2)); // Tangent to sphere surface

      // Planar solid disc
      const pinCoreMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide
      });
      const pinCoreMesh = new THREE.Mesh(flatCircleGeo, pinCoreMat);
      pinCoreMesh.userData = { region };
      pinRoot.add(pinCoreMesh);

      // Planar pulse ring
      const pinRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      });
      const pinRingMesh = new THREE.Mesh(flatRingGeo, pinRingMat);
      pinRoot.add(pinRingMesh);

      pinsGroup.add(pinRoot);
      pinMeshesRef.current.push({ root: pinRoot, dot: pinCoreMesh, ring: pinRingMesh, region, pos });
    });

    // 7. Raycasting & Screen-Space Magnetic Snap (28px Magnetic Radius for European Density)
    const raycaster = new THREE.Raycaster();
    const mousePos = new THREE.Vector2();
    const SNAP_RADIUS = 28;

    const handlePointerDown = (e) => {
      try { container.setPointerCapture?.(e.pointerId); } catch {}
      const c = controlsRef.current;

      // Elastic shock absorber cushion & shockwave upon interrupting spinning rotation
      const cutSpeed = Math.hypot(c.velocityX, c.velocityY);
      if (cutSpeed > 0.0008 || c.autoRotate) {
        const impulse = Math.min(0.045, 0.012 + cutSpeed * 1.6);
        c.interruptSquash = 1.0 - impulse;
        c.interruptVelocity = -impulse * 0.42;
        triggerShockwave(Math.min(1.4, 0.6 + cutSpeed * 12));
      }

      c.isDragging = true;
      c.dragStartX = e.clientX;
      c.dragStartY = e.clientY;
      c.prevMouseX = e.clientX;
      c.prevMouseY = e.clientY;
      // Instant interruption: anchor to live on-screen orientation
      c.targetTheta = c.currentTheta;
      c.targetPhi = c.currentPhi;
      c.velocityX = 0;
      c.velocityY = 0;
      c.lastMoveTime = performance.now();
      c.autoRotate = false;
      c.lastInteractionTime = Date.now();
    };

    const handlePointerMove = (e) => {
      const c = controlsRef.current;
      if (c.isDragging) {
        const now = performance.now();
        const dt = Math.max(1, now - c.lastMoveTime);
        const deltaX = e.clientX - c.prevMouseX;
        const deltaY = e.clientY - c.prevMouseY;

        // Adaptive sensitivity scaled by camera distance
        const sensitivity = 0.0042 * (c.currentDist / 5.2);
        c.targetTheta += deltaX * sensitivity;
        c.targetPhi = Math.max(0.18, Math.min(Math.PI - 0.18, c.targetPhi - deltaY * sensitivity));

        // Velocity tracking for inertia throw
        c.velocityX = (deltaX * sensitivity) / (dt / 16);
        c.velocityY = (-deltaY * sensitivity) / (dt / 16);

        c.prevMouseX = e.clientX;
        c.prevMouseY = e.clientY;
        c.lastMoveTime = now;
      }

      const rect = container.getBoundingClientRect();
      const mousePxX = e.clientX - rect.left;
      const mousePxY = e.clientY - rect.top;

      // Screen-space 28px magnetic snap: projects front-facing pins onto 2D viewport
      let nearestRegion = null;
      let minScreenDist = Infinity;
      const camPos = camera.position.clone();

      pinMeshesRef.current.forEach(p => {
        const normal = p.pos.clone().normalize();
        const camDir = camPos.clone().normalize();
        if (normal.dot(camDir) > 0.12) {
          const screenPos = p.pos.clone().project(camera);
          const sx = ((screenPos.x + 1) / 2) * rect.width;
          const sy = ((-screenPos.y + 1) / 2) * rect.height;
          const dist = Math.hypot(mousePxX - sx, mousePxY - sy);
          if (dist < minScreenDist) {
            minScreenDist = dist;
            nearestRegion = p.region;
          }
        }
      });

      if (minScreenDist < SNAP_RADIUS && nearestRegion) {
        setHoveredRegion(nearestRegion);
        container.style.cursor = 'pointer';
      } else {
        // Fallback to 3D raycaster
        mousePos.x = (mousePxX / rect.width) * 2 - 1;
        mousePos.y = -(mousePxY / rect.height) * 2 + 1;
        raycaster.setFromCamera(mousePos, camera);

        const dots = pinMeshesRef.current.map(p => p.dot);
        const intersects = raycaster.intersectObjects(dots);
        if (intersects.length > 0) {
          setHoveredRegion(intersects[0].object.userData.region);
          container.style.cursor = 'pointer';
        } else {
          setHoveredRegion(null);
          container.style.cursor = c.isDragging ? 'grabbing' : 'grab';
        }
      }
    };

    const handlePointerUp = (e) => {
      const c = controlsRef.current;
      if (c.isDragging) {
        c.isDragging = false;
        try { container.releasePointerCapture?.(e.pointerId); } catch {}

        // Distinguish drag from click: small travel distance = click
        const distMoved = Math.hypot(e.clientX - c.dragStartX, e.clientY - c.dragStartY);
        if (distMoved < 7) {
          const rect = container.getBoundingClientRect();
          const mousePxX = e.clientX - rect.left;
          const mousePxY = e.clientY - rect.top;

          // Magnetic snap click
          let nearestRegion = null;
          let minScreenDist = Infinity;
          const camPos = camera.position.clone();

          pinMeshesRef.current.forEach(p => {
            const normal = p.pos.clone().normalize();
            const camDir = camPos.clone().normalize();
            if (normal.dot(camDir) > 0.12) {
              const screenPos = p.pos.clone().project(camera);
              const sx = ((screenPos.x + 1) / 2) * rect.width;
              const sy = ((-screenPos.y + 1) / 2) * rect.height;
              const dist = Math.hypot(mousePxX - sx, mousePxY - sy);
              if (dist < minScreenDist) {
                minScreenDist = dist;
                nearestRegion = p.region;
              }
            }
          });

          if (minScreenDist < SNAP_RADIUS && nearestRegion) {
            focusRegionRef.current?.(nearestRegion);
          } else {
            mousePos.x = (mousePxX / rect.width) * 2 - 1;
            mousePos.y = -(mousePxY / rect.height) * 2 + 1;
            raycaster.setFromCamera(mousePos, camera);

            const dots = pinMeshesRef.current.map(p => p.dot);
            const intersects = raycaster.intersectObjects(dots);
            if (intersects.length > 0) {
              focusRegionRef.current?.(intersects[0].object.userData.region);
            }
          }
        }
      }
    };

    const handleWheel = (e) => {
      e.preventDefault();
      const c = controlsRef.current;
      c.targetDist = Math.max(3.2, Math.min(7.8, c.targetDist + e.deltaY * 0.0035));
      c.autoRotate = false;
      c.lastInteractionTime = Date.now();
    };

    // Touch Event Handlers for Mobile Multi-Touch Pinch-to-Zoom
    let touchStartDist = 0;
    let touchStartTargetDist = 5.2;

    const handleTouchStart = (e) => {
      const c = controlsRef.current;
      // Elastic shock absorber cushion & shockwave upon touch interruption
      const cutSpeed = Math.hypot(c.velocityX, c.velocityY);
      if (cutSpeed > 0.0008 || c.autoRotate) {
        const impulse = Math.min(0.045, 0.012 + cutSpeed * 1.6);
        c.interruptSquash = 1.0 - impulse;
        c.interruptVelocity = -impulse * 0.42;
        triggerShockwave(Math.min(1.4, 0.6 + cutSpeed * 12));
      }

      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        touchStartDist = Math.hypot(dx, dy);
        touchStartTargetDist = controlsRef.current.targetDist;
      }
    };

    const handleTouchMove = (e) => {
      if (e.touches.length === 2 && touchStartDist > 0) {
        if (e.cancelable) e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        const scale = touchStartDist / Math.max(10, currentDist);
        const c = controlsRef.current;
        c.targetDist = Math.max(3.2, Math.min(7.8, touchStartTargetDist * scale));
        c.autoRotate = false;
        c.lastInteractionTime = Date.now();
      }
    };

    const handleTouchEnd = (e) => {
      if (e.touches.length < 2) {
        touchStartDist = 0;
      }
    };

    container.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    container.addEventListener('wheel', handleWheel, { passive: false });
    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);

    // 8. Resize Handler with Mobile Portrait Horizontal FOV Preservation
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      const aspect = w / h;
      camera.aspect = aspect;
      if (aspect < 1.0) {
        camera.fov = 2 * Math.atan(Math.tan((mobileHorizontalFov * Math.PI) / 360) / aspect) * (180 / Math.PI);
      } else {
        camera.fov = baseFov;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(container);
    }

    // Pre-allocated scratch vectors to eliminate garbage collection inside 60-120fps RAF loop
    const _camPos = new THREE.Vector3();
    const _normal = new THREE.Vector3();
    const _screenPos = new THREE.Vector3();

    // 9. Animation Loop (with 0.91 physics inertia decay and zero-re-render direct GPU DOM updates)
    let animId;
    let clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const c = controlsRef.current;

      // Resume subtle idle rotation after 7s of inactivity
      if (!c.isDragging && Date.now() - c.lastInteractionTime > 7000) {
        c.targetTheta -= 0.0008;
      }

      // Smooth inertia throw decay (0.91 damping: turns naturally and comes to a full stop)
      if (!c.isDragging) {
        c.targetTheta += c.velocityX;
        c.targetPhi = Math.max(0.18, Math.min(Math.PI - 0.18, c.targetPhi + c.velocityY));
        c.velocityX *= 0.91;
        c.velocityY *= 0.91;
        if (Math.abs(c.velocityX) < 0.0001) c.velocityX = 0;
        if (Math.abs(c.velocityY) < 0.0001) c.velocityY = 0;
      }

      // Spherical Damping Interpolation
      c.currentTheta += (c.targetTheta - c.currentTheta) * 0.085;
      c.currentPhi += (c.targetPhi - c.currentPhi) * 0.085;
      c.currentDist += (c.targetDist - c.currentDist) * 0.085;

      // Dynamic Kinetic FOV Kick proportional to transit angular speed
      const angSpeed = Math.hypot(c.targetTheta - c.currentTheta, c.targetPhi - c.currentPhi);
      const targetFov = baseFov + Math.min(3.8, angSpeed * 22);
      camera.fov += (targetFov - camera.fov) * 0.12;
      camera.updateProjectionMatrix();

      // Damped harmonic oscillator for interruption squash & elastic rebound
      if (c.interruptSquash !== 1.0 || c.interruptVelocity !== 0) {
        const k = 0.28;
        const d = 0.74;
        const delta = 1.0 - c.interruptSquash;
        c.interruptVelocity = (c.interruptVelocity + delta * k) * d;
        c.interruptSquash += c.interruptVelocity;
        if (Math.abs(1.0 - c.interruptSquash) < 0.0004 && Math.abs(c.interruptVelocity) < 0.0004) {
          c.interruptSquash = 1.0;
          c.interruptVelocity = 0;
        }
        globeGroup.scale.set(c.interruptSquash, c.interruptSquash, c.interruptSquash);
      }

      // Interruption Shockwave Ripple Animation
      if (shockwaveState.active) {
        shockwaveState.progress += 0.045; // ~22 frames (~360ms)
        if (shockwaveState.progress >= 1.0) {
          shockwaveState.active = false;
          shockwaveMesh.visible = false;
        } else {
          shockwaveMesh.visible = true;
          const p = shockwaveState.progress;
          const s = 1.0 + p * 0.38;
          shockwaveMesh.scale.set(s, s, s);
          const alpha = (1 - p) * (1 - p) * 0.85 * shockwaveState.intensity;
          shockwaveMat.opacity = alpha;
          shockwaveMesh.quaternion.copy(camera.quaternion);
        }
      }

      // Holographic Air-Brake Rings Animation
      if (airBrakeRef.active) {
        if (Date.now() - airBrakeRef.lastActiveTime > 450 && Math.hypot(c.velocityX, c.velocityY) < 0.0003) {
          airBrakeRef.active = false;
          setIsAirBrakeActive(false);
        }
      }

      if (airBrakeRef.active) {
        airBrakeRef.opacity = Math.min(1.0, airBrakeRef.opacity + 0.14);
      } else {
        airBrakeRef.opacity = Math.max(0.0, airBrakeRef.opacity - 0.08);
      }

      if (airBrakeRef.opacity > 0.01) {
        airBrakeGroup.visible = true;
        airBrakeGroup.quaternion.copy(camera.quaternion);
        abRing1.rotation.z += 0.035;
        abRing2.rotation.z -= 0.026;
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 12);
        abRing1Mat.opacity = airBrakeRef.opacity * 0.75 * pulse;
        abRing2Mat.opacity = airBrakeRef.opacity * 0.45 * pulse;
      } else {
        airBrakeGroup.visible = false;
      }

      // Update camera position from spherical coordinates
      const cx = c.currentDist * Math.sin(c.currentPhi) * Math.sin(c.currentTheta);
      const cy = c.currentDist * Math.cos(c.currentPhi);
      const cz = c.currentDist * Math.sin(c.currentPhi) * Math.cos(c.currentTheta);
      camera.position.set(cx, cy, cz);
      camera.lookAt(0, 0, 0);

      // Animate flying pulses along cultural arcs
      arcPulseMeshes.forEach(({ mesh, curve, offset }) => {
        const t = (elapsed * 0.16 + offset) % 1.0;
        const pt = curve.getPoint(t);
        mesh.position.copy(pt);
        const pScale = 1.0 + 0.4 * Math.sin(t * Math.PI);
        mesh.scale.set(pScale, pScale, pScale);
      });

      // Atmospheric halo subtle drift
      haloMesh.rotation.y = elapsed * 0.012;

      // Pulse wave ring animation on planar pins
      const currentSelected = selectedRegionRef.current;
      const currentHovered = hoveredRegionRef.current;
      const currentYearRange = activeYearRangeRef.current;
      const isEraFiltered = currentYearRange[0] > 300 || currentYearRange[1] < 2020;

      pinMeshesRef.current.forEach(({ dot, ring, region }) => {
        const isSel = currentSelected?.id === region.id;
        const isHov = currentHovered?.id === region.id;
        const hasMatching = !isEraFiltered || region.artworks.some(w => isArtworkInEra(w, currentYearRange));

        const baseScale = isSel ? 1.6 : isHov ? 1.3 : hasMatching ? 1.0 : 0.45;
        const wave = hasMatching ? (1 + 0.35 * Math.sin(elapsed * 4 + region.lat)) : 1.0;
        ring.scale.set(baseScale * wave, baseScale * wave, 1);
        ring.material.opacity = !hasMatching ? 0.12 : isSel ? 0.95 : isHov ? 0.85 : 0.55;
        if (dot?.material) {
          dot.material.opacity = !hasMatching ? 0.2 : 0.95;
        }
      });

      // Zero-React-Re-render City Labels: Direct GPU DOM Updates via translate3d
      const doms = cityLabelDomsRef.current;
      const w = container.clientWidth;
      const h = container.clientHeight;
      const dist = c.currentDist;
      const zoomOpacity = Math.max(0, Math.min(1, (5.6 - dist) / 1.4));

      _camPos.copy(camera.position).normalize();

      for (let i = 0; i < pinMeshesRef.current.length; i++) {
        const item = pinMeshesRef.current[i];
        const dom = doms[item.region.id];
        if (!dom) continue;

        if (zoomOpacity <= 0.02) {
          if (dom.style.display !== 'none') dom.style.display = 'none';
          continue;
        }

        _normal.copy(item.pos).normalize();
        const dot = _normal.dot(_camPos);

        if (dot > 0.12) {
          _screenPos.copy(item.pos).project(camera);
          const sx = ((_screenPos.x + 1) / 2) * w;
          const sy = ((-_screenPos.y + 1) / 2) * h;
          const edgeFade = Math.min(1, Math.max(0, (dot - 0.12) / 0.25));
          const hasMatchingInEra = !isEraFiltered || item.region.artworks.some(w => isArtworkInEra(w, currentYearRange));
          const eraMultiplier = hasMatchingInEra ? 1.0 : 0.25;
          const finalOpacity = Math.round((zoomOpacity * edgeFade * eraMultiplier) * 100) / 100;

          if (finalOpacity > 0.02) {
            if (dom.style.display !== 'block') dom.style.display = 'block';
            dom.style.transform = `translate3d(${Math.round(sx + 10)}px, ${Math.round(sy - 12)}px, 0)`;
            dom.style.opacity = finalOpacity;
            dom.style.pointerEvents = finalOpacity > 0.4 ? 'auto' : 'none';
          } else {
            if (dom.style.display !== 'none') dom.style.display = 'none';
          }
        } else {
          if (dom.style.display !== 'none') dom.style.display = 'none';
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();

      // WebGL Memory Cleanup
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      coreGeo.dispose();
      coreMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      glowTex.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      shockwaveGeo.dispose();
      shockwaveMat.dispose();
      abRing1Geo.dispose();
      abRing1Mat.dispose();
      abRing2Geo.dispose();
      abRing2Mat.dispose();
      arcGroup.children.forEach(child => {
        child.geometry?.dispose();
        child.material?.dispose();
      });
      starsGeo.dispose();
      starsMat.dispose();
      flatCircleGeo.dispose();
      flatRingGeo.dispose();
      renderer.dispose();
    };
  }, [isDark]);

  // Precompute stats (regions and total artworks) for each European country
  const europeCountriesWithStats = useMemo(() => {
    return EUROPE_COUNTRIES.map(c => {
      const regs = c.regionIds.map(id => geoRegions.find(r => r.id === id)).filter(Boolean);
      const count = regs.reduce((sum, r) => sum + (r.artworksCount || r.artworks?.length || 0), 0);
      return {
        ...c,
        regions: regs,
        totalArtworksCount: count
      };
    });
  }, []);

  const isEurope = isEuropeRegion(selectedRegion);
  const currentCountry = useMemo(() => {
    if (!isEurope) return null;
    return europeCountriesWithStats[activeCountryIndex] || europeCountriesWithStats[0];
  }, [isEurope, europeCountriesWithStats, activeCountryIndex]);

  // Culture Cluster Shuttle list for current selected region
  const activeCluster = useMemo(() => {
    return REGION_CLUSTERS.find(c => c.ids.includes(selectedRegion.id)) || REGION_CLUSTERS[0];
  }, [selectedRegion]);

  const neighborRegions = useMemo(() => {
    if (!activeCluster) return [];
    return activeCluster.ids.map(id => geoRegions.find(r => r.id === id)).filter(Boolean);
  }, [activeCluster]);

  // Filtered regions for topbar
  const displayedRegions = useMemo(() => {
    if (activeClusterFilter === 'all') return geoRegions;
    const cluster = REGION_CLUSTERS.find(c => c.id === activeClusterFilter);
    return cluster ? cluster.ids.map(id => geoRegions.find(r => r.id === id)).filter(Boolean) : geoRegions;
  }, [activeClusterFilter]);

  return (
    <div className="global-explorer-page">
      {/* Top Header & Navigation Breadcrumb */}
      <div className="global-explorer-topbar">
        <div className="topbar-title-row" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link
            to="/"
            className="btn btn-outline"
            style={{ borderRadius: 'var(--radius-pill)', padding: '6px 14px', fontSize: '0.82rem' }}
          >
            <ArrowLeft size={14} />
            <span>返回全景总览</span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
              <GlobeIcon size={12} />
              <span>3D 全球探索</span>
            </span>
            <span className="topbar-desc-text" style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>·</span>
            <span className="topbar-desc-text" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              21 个世界艺术与建筑重镇 · 135+ 件代表地标
            </span>
          </div>
        </div>

        {/* Region Culture Group Filter & Fast Jump Selector */}
        <div className="explorer-filter-bar" style={{ display: 'flex', alignItems: 'center', width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto' }}>
          {/* Group Category Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', borderRight: '1px solid var(--border-subtle)', paddingRight: '8px', flexShrink: 0 }}>
            <motion.button
              type="button"
              className={`btn ${activeClusterFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveClusterFilter('all')}
              whileTap={{ scale: 0.95 }}
              style={{ position: 'relative', borderRadius: 'var(--radius-pill)', padding: '3px 10px', fontSize: '0.72rem', whiteSpace: 'nowrap', overflow: 'hidden' }}
            >
              {activeClusterFilter === 'all' && (
                <motion.div
                  layoutId="explorer-cluster-pill"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'var(--accent-blue)',
                    borderRadius: 'var(--radius-pill)',
                    zIndex: 0
                  }}
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <span style={{ position: 'relative', zIndex: 1, color: activeClusterFilter === 'all' ? '#ffffff' : undefined }}>
                全部 (21)
              </span>
            </motion.button>
            {REGION_CLUSTERS.map(cluster => (
              <motion.button
                key={cluster.id}
                type="button"
                className={`btn ${activeClusterFilter === cluster.id ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setActiveClusterFilter(cluster.id)}
                whileTap={{ scale: 0.95 }}
                style={{ position: 'relative', borderRadius: 'var(--radius-pill)', padding: '3px 10px', fontSize: '0.72rem', whiteSpace: 'nowrap', overflow: 'hidden' }}
              >
                {activeClusterFilter === cluster.id && (
                  <motion.div
                    layoutId="explorer-cluster-pill"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'var(--accent-blue)',
                      borderRadius: 'var(--radius-pill)',
                      zIndex: 0
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1, color: activeClusterFilter === cluster.id ? '#ffffff' : undefined }}>
                  {cluster.shortName} ({cluster.ids.length})
                </span>
              </motion.button>
            ))}
          </div>

          {/* City Pills in Current Category: Contained scrollable strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', overflowX: 'auto', padding: '2px 0', minWidth: 0, flex: 1, WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
            {displayedRegions.map(reg => (
              <motion.button
                key={reg.id}
                type="button"
                className="btn btn-outline"
                onClick={() => focusRegion(reg, true)}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.95 }}
                style={{
                  borderRadius: 'var(--radius-pill)',
                  padding: '3px 9px',
                  fontSize: '0.72rem',
                  backgroundColor: selectedRegion?.id === reg.id ? 'var(--accent-blue-subtle)' : undefined,
                  borderColor: selectedRegion?.id === reg.id ? 'var(--accent-blue)' : undefined,
                  color: selectedRegion?.id === reg.id ? 'var(--accent-blue)' : undefined,
                  whiteSpace: 'nowrap'
                }}
              >
                {reg.nameZh}
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      {/* Split-Screen: Left = Dedicated Hand Gesture HUD Dock, Center = 3D Globe Studio, Right = Dedicated Region Inspector */}
      <div className="global-explorer-split">
        {/* Left Column: Dedicated AI Hand Gesture HUD Dock in the left blank space */}
        <div className="explorer-hud-col">
          <GestureCameraHUD
            onGestureAction={handleGestureAction}
            isRegionSelected={Boolean(selectedRegion)}
            isEuropeCountrySelect={isEurope && europeNavMode === 'country_select'}
            selectedRegion={selectedRegion}
            isDark={isDark}
            rotationSensitivity={rotationSensitivity}
            onRotationSensitivityChange={setRotationSensitivity}
            zoomSensitivity={zoomSensitivity}
            onZoomSensitivityChange={setZoomSensitivity}
          />
        </div>

        {/* Center Column: 3D Globe Viewport */}
        <div className="explorer-globe-col">
          {/* Mount Three.js WebGL Canvas */}
          <div ref={mountRef} className="explorer-globe-mount" />

          {/* Holographic Kinetic Air-Brake Active Feedback HUD */}
          <div className={`globe-airbrake-badge ${isAirBrakeActive ? 'active' : ''}`}>
            <span className="globe-airbrake-pulse-ring" />
            <ShieldAlert size={13} style={{ flexShrink: 0 }} />
            <span>动能空气阻尼制动锁定中</span>
          </div>

          {/* Floating City Badges Layer (Zero React Re-render, direct GPU compositor transforms) */}
          <div ref={cityLabelsLayerRef} className="globe-city-labels-layer">
            {geoRegions.map((reg) => (
              <div
                key={reg.id}
                ref={(el) => {
                  if (el) cityLabelDomsRef.current[reg.id] = el;
                }}
                className="globe-city-badge"
                style={{ display: 'none', transform: 'translate3d(0, 0, 0)' }}
                onClick={() => focusRegion(reg, true)}
                onMouseEnter={() => setHoveredRegion(reg)}
                onMouseLeave={() => setHoveredRegion(null)}
              >
                <div className="globe-city-badge-inner">
                  <span className="globe-city-dot" />
                  <span className="globe-city-title">{reg.nameZh}</span>
                  <span className="globe-city-sub">{reg.nameEn}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Subtle Top HUD Overlay */}
          <div className="globe-hud-top">
            <div className="globe-pill">
              <MapPin size={14} style={{ color: 'var(--accent-blue)' }} />
              {isEurope && europeNavMode === 'country_select' ? (
                <span>欧洲大区 · <strong>{currentCountry?.flag} {currentCountry?.nameZh}</strong> ({activeCountryIndex + 1}/{EUROPE_COUNTRIES.length})</span>
              ) : (
                <span>当前选定：<strong>{selectedRegion.nameZh}</strong> ({selectedRegion.countryZh})</span>
              )}
              <span style={{ color: 'var(--text-tertiary)' }}>·</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--accent-sage)', fontWeight: 650 }}>
                {isEurope && europeNavMode === 'country_select'
                  ? `${currentCountry?.totalArtworksCount || 0} 件艺术与建筑`
                  : `${selectedRegion.artworksCount} 件核心展品`}
              </span>
            </div>

            <div className="globe-pill globe-pill-desktop-hint" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              <span>
                {isEurope && europeNavMode === 'country_select'
                  ? '✋ 上/下翻选国 · ✊ 握拳进入 · 4️⃣ 做数字4退出返回地球仪'
                  : '🖱️ 鼠标拖拽/滚轮/磁吸 · 📷 手势 (✋拨转 · 🤏张开放大 · 👌捏合缩小 · ✊握拳选中)'}
              </span>
            </div>

            <div className="globe-pill globe-pill-mobile-hint" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              <span>👆 单指滑动旋转 · 双指捏合缩放</span>
            </div>
          </div>

          {/* 4D Spatiotemporal Era Scrubber (1400 - 1980) */}
          <div className="globe-timeline-scrubber">
            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', paddingRight: '4px' }}>
              <Clock size={11} style={{ color: 'var(--accent-blue)' }} /> 4D 时空轴
            </span>
            {ERA_TIMELINES.map(era => {
              const isActive = selectedEra === era.id;
              return (
                <button
                  key={era.id}
                  type="button"
                  className={`globe-timeline-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setSelectedEra(era.id)}
                >
                  {era.nameZh}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Dedicated Region Inspector Sidebar */}
        {isEurope && europeNavMode === 'country_select' ? (
          /* European Country Selection Mode (Level 1 Hierarchy) */
          <div className="explorer-sidebar-col">
            <div className="explorer-sidebar-header">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setEuropeNavMode('artwork_view')}
                style={{ borderRadius: 'var(--radius-pill)', padding: '3px 10px', fontSize: '0.72rem', marginBottom: '8px', gap: '4px', alignSelf: 'flex-start' }}
              >
                <ArrowLeft size={12} />
                <span>◂ 退出国家选择 · 返回地球仪 (手势 4️⃣)</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
                  🇪🇺 欧洲艺术与建筑文化区
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  Europe Cultural Spheres
                </span>
              </div>

              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', margin: '0.15rem 0 0.15rem 0', color: 'var(--text-primary)', fontWeight: 650 }}>
                欧洲艺术与建筑文化区
              </h2>

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', lineHeight: '1.55', margin: '0 0 0.45rem 0' }}>
                欧洲重镇与代表作高度密集。请通过手掌上下翻动或鼠标直接选择国家与地区，深入研读：
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-blue)', fontWeight: 650 }}>💡 手势导航：</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  手掌向上翻（上一国）/ 向下翻（下一国）· 再次握拳确认进入
                </span>
              </div>
            </div>

            {/* Scrollable European Country Cards List */}
            <div className="explorer-sidebar-body">
              {europeCountriesWithStats.map((country, idx) => {
                const isActive = idx === activeCountryIndex;
                return (
                  <motion.div
                    key={country.id}
                    id={`europe-country-${country.id}`}
                    className={`europe-country-card ${isActive ? 'active' : ''}`}
                    whileHover={{ scale: 1.015, transition: { type: 'spring', stiffness: 400, damping: 25 } }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => {
                      focusCountryByIndex(idx);
                      setEuropeNavMode('artwork_view');
                    }}
                    onMouseEnter={() => {
                      setActiveCountryIndex(idx);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span style={{ fontSize: '1.25rem' }}>{country.flag}</span>
                        <strong style={{ fontSize: '0.98rem', color: 'var(--text-primary)', fontWeight: 650 }}>
                          {country.nameZh}
                        </strong>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                          {country.nameEn}
                        </span>
                      </div>
                      <span className="chip chip-outline" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                        {country.regions.length} 重镇 · {country.totalArtworksCount} 杰作
                      </span>
                    </div>

                    <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0 0 8px 0', lineHeight: '1.45' }}>
                      {country.summaryZh}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {country.regions.map(r => (
                          <span key={r.id} style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border-hairline)' }}>
                            {r.nameZh}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        className={`btn ${isActive ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '0.72rem', padding: '3px 10px', borderRadius: 'var(--radius-pill)', gap: '4px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          focusCountryByIndex(idx);
                          setEuropeNavMode('artwork_view');
                        }}
                      >
                        <span>进入研读</span>
                        <ChevronRight size={12} />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Artwork Masterworks View (Level 2 Hierarchy for Europe, Direct View for others) */
          <div className="explorer-sidebar-col">
            <div className="explorer-sidebar-header">
              {/* If in Europe: Button to European Country Selector Next Page */}
              {isEurope && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setEuropeNavMode('country_select')}
                  style={{ borderRadius: 'var(--radius-pill)', padding: '3px 10px', fontSize: '0.72rem', marginBottom: '8px', gap: '5px', alignSelf: 'flex-start' }}
                >
                  <Layers size={12} style={{ color: 'var(--accent-blue)' }} />
                  <span>🇪🇺 进入欧洲国家选择 (或旋转至欧洲握拳进入下一页)</span>
                  <ChevronRight size={12} />
                </button>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
                  <MapPin size={11} /> {selectedRegion.countryZh} · {selectedRegion.nameZh}
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  {selectedRegion.nameEn}
                </span>
              </div>

              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', margin: '0.15rem 0 0.15rem 0', color: 'var(--text-primary)', fontWeight: 650 }}>
                {selectedRegion.nameZh} 代表艺术与建筑
              </h2>

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', lineHeight: '1.55', margin: 0 }}>
                {selectedRegion.summaryZh}
              </p>

              {/* If in Europe: Sub-regions/Cities in this Country */}
              {isEurope && currentCountry && currentCountry.regions.length > 1 && (
                <div className="neighbor-cities-strip" style={{ marginTop: '0.65rem' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                    <Compass size={12} style={{ color: 'var(--accent-blue)' }} />
                    <span>{currentCountry.flag} {currentCountry.nameZh} · 重镇穿梭</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {currentCountry.regions.map(reg => (
                      <button
                        key={reg.id}
                        type="button"
                        className={`neighbor-city-pill ${selectedRegion.id === reg.id ? 'active' : ''}`}
                        onClick={() => focusRegion(reg, true)}
                      >
                        <span>{reg.nameZh}</span>
                        <span style={{ opacity: 0.65, fontSize: '0.66rem' }}>({reg.artworksCount})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* If not in Europe: Neighbor Regions in the Global Cluster */}
              {!isEurope && neighborRegions.length > 1 && (
                <div className="neighbor-cities-strip" style={{ marginTop: '0.65rem' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                    <Compass size={12} style={{ color: 'var(--accent-blue)' }} />
                    <span>{activeCluster.name} · 快速穿梭</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {neighborRegions.map(reg => (
                      <button
                        key={reg.id}
                        type="button"
                        className={`neighbor-city-pill ${selectedRegion.id === reg.id ? 'active' : ''}`}
                        onClick={() => focusRegion(reg, true)}
                      >
                        <span>{reg.nameZh}</span>
                        <span style={{ opacity: 0.65, fontSize: '0.66rem' }}>({reg.artworksCount})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '0.45rem' }}>
                <span className="chip chip-outline" style={{ fontSize: '0.7rem' }}>
                  <Layers size={10} />
                  <span>{selectedRegion.artworksCount} 件代表地标</span>
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                  点击卡片研读高清图像与考点解析
                </span>
              </div>
            </div>

            {/* Scrollable Masterworks List */}
            <div className="explorer-sidebar-body">
              {displayedArtworks.map((item) => (
                <motion.div
                  key={item.id}
                  className="inspector-artwork-card"
                  style={{ opacity: isEraActive && !item.isMatchingEra ? 0.45 : 1 }}
                  whileHover={{ y: -3, transition: { type: 'spring', stiffness: 400, damping: 25 } }}
                  whileTap={{ scale: 0.985 }}
                >
                  {/* Artwork Image Frame */}
                  <div className="image-box" style={{ height: '145px', borderRadius: '8px', overflow: 'hidden' }}>
                    <ArtworkImage artworkId={item.id} alt={formatArtworkTitle ? formatArtworkTitle(item) : (item.titleZh || item.title)} fit="cover" />
                  </div>

                  {/* Info Header */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className={item.category === 'architecture' ? 'chip chip-green' : 'chip chip-blue'} style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                          {item.category === 'architecture' ? <Landmark size={10} /> : <Palette size={10} />}
                          {item.movementName}
                        </span>
                        {isEraActive && item.isMatchingEra && (
                          <span className="chip chip-sage" style={{ fontSize: '0.62rem', padding: '1px 6px' }}>
                            时期契合
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                        {item.date}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '0.98rem', fontFamily: 'var(--font-serif)', fontWeight: 600, margin: '0 0 0.2rem 0', color: 'var(--text-primary)' }}>
                      {formatArtworkTitle ? formatArtworkTitle(item) : (item.titleZh || item.title)}
                    </h3>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                      {item.artistEnglishName || item.artistName}
                    </div>

                    {item.knowledgePoints?.[0] && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-subtle)', padding: '5px 8px', borderRadius: '6px', lineHeight: '1.45', marginBottom: '0.65rem' }}>
                        💡 {item.knowledgePoints[0]}
                      </div>
                    )}
                  </div>

                  {/* Direct Link CTA */}
                  <Link
                    to={`/artwork/${item.movementId}/${item.artistId}/${item.id}`}
                    className="btn btn-outline"
                    style={{ width: '100%', fontSize: '0.76rem', padding: '6px 10px', borderRadius: 'var(--radius-pill)', justifyContent: 'center' }}
                  >
                    <span>研读考点详情</span>
                    <ExternalLink size={12} />
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
