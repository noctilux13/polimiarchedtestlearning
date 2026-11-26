import { artData } from '../data/artData.js';

const ARTWORK_INDEX = new Map();
artData.forEach(movement => {
  (movement.artists || []).forEach(artist => {
    (artist.artworks || []).forEach(work => {
      ARTWORK_INDEX.set(work.id, work);
    });
  });
});

// Compact SC -> TC character mapping for artwork proper nouns when titleZhTW isn't explicitly defined
const SC_CHARS = '圣礼迹广兰旧宫领亚锡纳总佛罗伦萨顶齐灵门托里东后蒂冈美院图马劳书馆阶贝费钻尔内塞维琴奥圆厅别稣茱喷依禄华盖诺尸苏剧凯旋吉尼国门伦水埃铁爱观展族塔离派地站出汉学楼时绍校舍砖乡住构范沃厦柏术流庄约根海博赛寓朗鲁勒起中城长廊骚乱发象自车手动连独形开无政义葬张参战示威骑而缪限愁条神与忧郁令赫克刻反号散灰树红黄蓝汇爵乐下梯女带须丽遮蔽轮提记忆永恒伟淫诱诞叶叛恋达胁凶复制作农绚翅笑鸟走科菲耐环画头汤枪击玛莲露丝绒猫绿当节奏概洞系列待割痕艺粪蓬欧心舞房毕鄂华犹太界贸易会璃桥黎芬';
const TC_CHARS = '聖禮跡廣蘭舊宮領亞錫納總佛羅倫薩頂齊靈門託裡東後蒂岡美院圖馬勞書館階貝費鑽爾內塞維琴奧圓廳別穌茱噴依祿華蓋諾屍蘇劇凱旋吉尼國門倫水埃鐵愛觀展族塔離派地站出漢學樓時紹校舍磚鄉住構範沃廈柏術流莊約根海博賽寓朗魯勒起中城長廊騷亂發象自車手動連獨形開無政義葬張參戰示威騎而繆限愁條神與憂鬱令赫克刻反號散灰樹紅黃藍匯爵樂下梯女帶須麗遮蔽輪提記憶永恆偉淫誘誕葉叛戀達脅凶複製作農絢翅笑鳥走科菲耐環畫頭湯槍擊瑪蓮露絲絨貓綠當節奏概洞系列待割痕藝糞蓬歐心舞房畢鄂華猶太界貿易會璃橋黎芬';

const SC_TO_TC_MAP = new Map();
for (let i = 0; i < Math.min(SC_CHARS.length, TC_CHARS.length); i++) {
  if (SC_CHARS[i] !== TC_CHARS[i]) {
    SC_TO_TC_MAP.set(SC_CHARS[i], TC_CHARS[i]);
  }
}

export function toTraditionalChinese(text) {
  if (!text || typeof text !== 'string') return text;
  let out = '';
  for (const ch of text) {
    out += SC_TO_TC_MAP.get(ch) || ch;
  }
  return out;
}

/**
 * Format an artwork's title based on ARCHED Track ('en' | 'it') and UI Language ('zh' | 'zh-TW' | 'en' | 'it' | 'es').
 * Rule: The primary name is FIXED to English (when EN ARCHED) or Italian (when IT ARCHED),
 * followed by the active UI language's translation (unless redundant).
 */
export function getArtworkTitleParts(artwork, { archedTrack = 'en', language = 'zh' } = {}) {
  if (!artwork) {
    return { primary: '', translation: null, full: '', hasTranslation: false };
  }

  const canonical = artwork.id ? ARTWORK_INDEX.get(artwork.id) : null;
  const merged = canonical ? { ...canonical, ...artwork } : artwork;

  const titleEn = (merged.titleEn || merged.title || '').trim();
  const titleIt = (merged.titleIt || titleEn).trim();
  const titleZh = (merged.titleZh || '').trim();
  const titleEs = (merged.titleEs || titleEn).trim();

  const primary = archedTrack === 'it' ? (titleIt || titleEn) : (titleEn || titleIt);

  let translation = '';
  if (language === 'zh') {
    translation = titleZh;
  } else if (language === 'zh-TW') {
    translation = merged.titleZhTW || toTraditionalChinese(titleZh);
  } else if (language === 'it') {
    translation = titleIt;
  } else if (language === 'es') {
    translation = titleEs;
  } else {
    // language === 'en' or unknown
    translation = titleEn;
  }

  translation = (translation || '').trim();
  const isDuplicate =
    !translation ||
    translation.toLowerCase() === primary.toLowerCase();

  if (isDuplicate) {
    return {
      primary,
      translation: null,
      full: primary,
      hasTranslation: false
    };
  }

  return {
    primary,
    translation,
    full: `${primary} (${translation})`,
    hasTranslation: true
  };
}

export function formatArtworkTitle(artwork, options = {}) {
  return getArtworkTitleParts(artwork, options).full;
}
