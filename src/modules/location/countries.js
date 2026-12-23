// 国家/地区英文名（X AboutAccountQuery.account_based_in）到 ISO-2 / 区域的映射与展示格式化
const TWEMOJI_BASE = 'https://abs-0.twimg.com/emoji/v2/svg/';

const ISO_PAIRS = [
  ['afghanistan', 'AF'], ['albania', 'AL'], ['algeria', 'DZ'], ['andorra', 'AD'], ['angola', 'AO'],
  ['antigua and barbuda', 'AG'], ['argentina', 'AR'], ['armenia', 'AM'], ['australia', 'AU'], ['austria', 'AT'],
  ['azerbaijan', 'AZ'], ['bahamas', 'BS'], ['bahrain', 'BH'], ['bangladesh', 'BD'], ['barbados', 'BB'],
  ['belarus', 'BY'], ['belgium', 'BE'], ['belize', 'BZ'], ['benin', 'BJ'], ['bhutan', 'BT'],
  ['bolivia', 'BO'], ['bosnia and herzegovina', 'BA'], ['bosnia', 'BA'], ['botswana', 'BW'], ['brazil', 'BR'],
  ['brunei', 'BN'], ['brunei darussalam', 'BN'], ['bulgaria', 'BG'], ['burkina faso', 'BF'], ['burundi', 'BI'],
  ['cambodia', 'KH'], ['cameroon', 'CM'], ['canada', 'CA'], ['cape verde', 'CV'], ['cabo verde', 'CV'],
  ['central african republic', 'CF'], ['chad', 'TD'], ['chile', 'CL'], ['china', 'CN'], ['colombia', 'CO'],
  ['comoros', 'KM'], ['congo', 'CG'], ['republic of the congo', 'CG'], ['congo-brazzaville', 'CG'],
  ['democratic republic of the congo', 'CD'], ['dr congo', 'CD'], ['congo-kinshasa', 'CD'],
  ['costa rica', 'CR'], ['croatia', 'HR'], ['cuba', 'CU'], ['cyprus', 'CY'], ['czech republic', 'CZ'],
  ['czechia', 'CZ'], ['denmark', 'DK'], ['djibouti', 'DJ'], ['dominica', 'DM'], ['dominican republic', 'DO'],
  ['east timor', 'TL'], ['timor-leste', 'TL'], ['ecuador', 'EC'], ['egypt', 'EG'], ['el salvador', 'SV'],
  ['equatorial guinea', 'GQ'], ['eritrea', 'ER'], ['estonia', 'EE'], ['eswatini', 'SZ'], ['swaziland', 'SZ'],
  ['ethiopia', 'ET'], ['fiji', 'FJ'], ['finland', 'FI'], ['france', 'FR'], ['gabon', 'GA'],
  ['gambia', 'GM'], ['georgia', 'GE'], ['germany', 'DE'], ['ghana', 'GH'], ['greece', 'GR'],
  ['grenada', 'GD'], ['guatemala', 'GT'], ['guinea', 'GN'], ['guinea-bissau', 'GW'], ['guyana', 'GY'],
  ['haiti', 'HT'], ['honduras', 'HN'], ['hong kong', 'HK'], ['hungary', 'HU'], ['iceland', 'IS'],
  ['india', 'IN'], ['indonesia', 'ID'], ['iran', 'IR'], ['iraq', 'IQ'], ['ireland', 'IE'],
  ['israel', 'IL'], ['italy', 'IT'], ['ivory coast', 'CI'], ["cote d'ivoire", 'CI'], ['jamaica', 'JM'],
  ['japan', 'JP'], ['jordan', 'JO'], ['kazakhstan', 'KZ'], ['kenya', 'KE'], ['kiribati', 'KI'],
  ['korea', 'KR'], ['south korea', 'KR'], ['republic of korea', 'KR'], ['north korea', 'KP'],
  ['kosovo', 'XK'], ['kuwait', 'KW'], ['kyrgyzstan', 'KG'], ['laos', 'LA'], ['latvia', 'LV'],
  ['lebanon', 'LB'], ['lesotho', 'LS'], ['liberia', 'LR'], ['libya', 'LY'], ['liechtenstein', 'LI'],
  ['lithuania', 'LT'], ['luxembourg', 'LU'], ['macao', 'MO'], ['macau', 'MO'], ['madagascar', 'MG'],
  ['malawi', 'MW'], ['malaysia', 'MY'], ['maldives', 'MV'], ['mali', 'ML'], ['malta', 'MT'],
  ['marshall islands', 'MH'], ['mauritania', 'MR'], ['mauritius', 'MU'], ['mexico', 'MX'], ['micronesia', 'FM'],
  ['moldova', 'MD'], ['monaco', 'MC'], ['mongolia', 'MN'], ['montenegro', 'ME'], ['morocco', 'MA'],
  ['mozambique', 'MZ'], ['myanmar', 'MM'], ['burma', 'MM'], ['namibia', 'NA'], ['nauru', 'NR'],
  ['nepal', 'NP'], ['netherlands', 'NL'], ['new zealand', 'NZ'], ['nicaragua', 'NI'], ['niger', 'NE'],
  ['nigeria', 'NG'], ['north macedonia', 'MK'], ['macedonia', 'MK'], ['norway', 'NO'], ['oman', 'OM'],
  ['pakistan', 'PK'], ['palau', 'PW'], ['palestine', 'PS'], ['state of palestine', 'PS'], ['panama', 'PA'],
  ['papua new guinea', 'PG'], ['paraguay', 'PY'], ['peru', 'PE'], ['philippines', 'PH'], ['poland', 'PL'],
  ['portugal', 'PT'], ['puerto rico', 'PR'], ['qatar', 'QA'], ['romania', 'RO'], ['russia', 'RU'],
  ['russian federation', 'RU'], ['rwanda', 'RW'], ['saint kitts and nevis', 'KN'], ['saint lucia', 'LC'],
  ['saint vincent and the grenadines', 'VC'], ['samoa', 'WS'], ['san marino', 'SM'],
  ['sao tome and principe', 'ST'], ['saudi arabia', 'SA'], ['senegal', 'SN'], ['serbia', 'RS'],
  ['seychelles', 'SC'], ['sierra leone', 'SL'], ['singapore', 'SG'], ['slovakia', 'SK'], ['slovenia', 'SI'],
  ['solomon islands', 'SB'], ['somalia', 'SO'], ['south africa', 'ZA'], ['south sudan', 'SS'], ['spain', 'ES'],
  ['sri lanka', 'LK'], ['sudan', 'SD'], ['suriname', 'SR'], ['sweden', 'SE'], ['switzerland', 'CH'],
  ['syria', 'SY'], ['taiwan', 'TW'], ['tajikistan', 'TJ'], ['tanzania', 'TZ'], ['thailand', 'TH'],
  ['togo', 'TG'], ['tonga', 'TO'], ['trinidad and tobago', 'TT'], ['tunisia', 'TN'], ['turkey', 'TR'],
  ['turkiye', 'TR'], ['turkmenistan', 'TM'], ['tuvalu', 'TV'], ['uganda', 'UG'], ['ukraine', 'UA'],
  ['united arab emirates', 'AE'], ['uae', 'AE'], ['united kingdom', 'GB'], ['uk', 'GB'],
  ['great britain', 'GB'], ['britain', 'GB'], ['united states', 'US'], ['united states of america', 'US'],
  ['usa', 'US'], ['us', 'US'], ['uruguay', 'UY'], ['uzbekistan', 'UZ'], ['vanuatu', 'VU'],
  ['vatican city', 'VA'], ['holy see', 'VA'], ['venezuela', 'VE'], ['vietnam', 'VN'], ['viet nam', 'VN'],
  ['yemen', 'YE'], ['zambia', 'ZM'], ['zimbabwe', 'ZW'],
  // 常见属地与特别区域
  ['aland islands', 'AX'], ['american samoa', 'AS'], ['anguilla', 'AI'], ['aruba', 'AW'], ['bermuda', 'BM'],
  ['bonaire', 'BQ'], ['british virgin islands', 'VG'], ['cayman islands', 'KY'], ['christmas island', 'CX'],
  ['cook islands', 'CK'], ['curacao', 'CW'], ['falkland islands', 'FK'], ['faroe islands', 'FO'],
  ['french guiana', 'GF'], ['french polynesia', 'PF'], ['gibraltar', 'GI'], ['greenland', 'GL'],
  ['guadeloupe', 'GP'], ['guam', 'GU'], ['guernsey', 'GG'], ['isle of man', 'IM'], ['jersey', 'JE'],
  ['martinique', 'MQ'], ['mayotte', 'YT'], ['montserrat', 'MS'], ['new caledonia', 'NC'],
  ['norfolk island', 'NF'], ['northern mariana islands', 'MP'], ['niue', 'NU'], ['reunion', 'RE'],
  ['saint barthelemy', 'BL'], ['saint helena', 'SH'], ['saint martin', 'MF'],
  ['saint pierre and miquelon', 'PM'], ['sint maarten', 'SX'], ['svalbard', 'SJ'], ['tokelau', 'TK'],
  ['turks and caicos islands', 'TC'], ['us virgin islands', 'VI'], ['u.s. virgin islands', 'VI'],
  ['united states virgin islands', 'VI'], ['wallis and futuna', 'WF'], ['western sahara', 'EH'],
  ['european union', 'EU'], ['antarctica', 'AQ']
];

const ISO_BY_NAME = new Map(ISO_PAIRS);

const SUBDIVISIONS = new Map([
  ['england', { emoji: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', zh: '英格兰', en: 'England' }],
  ['scotland', { emoji: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', zh: '苏格兰', en: 'Scotland' }],
  ['wales', { emoji: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', zh: '威尔士', en: 'Wales' }]
]);

const REGIONS = new Map([
  ['africa', { emoji: '🌍', zh: '非洲', en: 'Africa' }],
  ['asia', { emoji: '🌏', zh: '亚洲', en: 'Asia' }],
  ['australasia', { emoji: '🌏', zh: '澳大拉西亚', en: 'Australasia' }],
  ['caribbean', { emoji: '🌎', zh: '加勒比', en: 'Caribbean' }],
  ['central asia', { emoji: '🌏', zh: '中亚', en: 'Central Asia' }],
  ['east asia', { emoji: '🌏', zh: '东亚', en: 'East Asia' }],
  ['east asia & pacific', { emoji: '🌏', zh: '东亚与太平洋', en: 'East Asia & Pacific' }],
  ['eastern europe (non-eu)', { emoji: '🌍', zh: '东欧（非欧盟）', en: 'Eastern Europe' }],
  ['europe', { emoji: '🇪🇺', zh: '欧洲', en: 'Europe' }],
  ['latin america', { emoji: '🌎', zh: '拉美', en: 'Latin America' }],
  ['middle east', { emoji: '🌍', zh: '中东', en: 'Middle East' }],
  ['north africa', { emoji: '🌍', zh: '北非', en: 'North Africa' }],
  ['north america', { emoji: '🌎', zh: '北美', en: 'North America' }],
  ['oceania', { emoji: '🌏', zh: '大洋洲', en: 'Oceania' }],
  ['south america', { emoji: '🌎', zh: '南美', en: 'South America' }],
  ['south asia', { emoji: '🌏', zh: '南亚', en: 'South Asia' }],
  ['southeast asia', { emoji: '🌏', zh: '东南亚', en: 'Southeast Asia' }],
  ['sub-saharan africa', { emoji: '🌍', zh: '撒哈拉以南非洲', en: 'Sub-Saharan Africa' }],
  ['west asia', { emoji: '🌍', zh: '西亚', en: 'West Asia' }]
]);

let dnZh = null;
let dnEn = null;

function regionNameOf(code, zh) {
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const fmt = zh
        ? (dnZh ||= new Intl.DisplayNames(['zh-CN'], { type: 'region', style: 'short', fallback: 'none' }))
        : (dnEn ||= new Intl.DisplayNames(['en'], { type: 'region', style: 'short', fallback: 'none' }));
      const name = fmt.of(code);
      if (name) return name;
    }
  } catch {}
  return '';
}

export function normalizeLocationKey(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function isoToFlagEmoji(code) {
  if (typeof code !== 'string' || !/^[A-Za-z]{2}$/.test(code)) return '🌐';
  const u = code.toUpperCase();
  return String.fromCodePoint(0x1f1e6 + u.charCodeAt(0) - 65, 0x1f1e6 + u.charCodeAt(1) - 65);
}

export function emojiToTwemojiUrl(emoji) {
  const pts = [];
  for (const ch of Array.from(String(emoji || ''))) {
    const cp = ch.codePointAt(0);
    if (cp && cp !== 0xfe0f) pts.push(cp.toString(16));
  }
  return pts.length ? `${TWEMOJI_BASE}${pts.join('-')}.svg` : '';
}

export function resolveLocationMeta(rawName, zh = true) {
  const raw = typeof rawName === 'string' ? rawName.trim() : '';
  if (!raw) return null;
  const key = normalizeLocationKey(raw);
  const sub = SUBDIVISIONS.get(key);
  if (sub) {
    return { kind: 'country', code: '', emoji: sub.emoji, iconUrl: emojiToTwemojiUrl(sub.emoji), label: zh ? sub.zh : sub.en, raw };
  }
  const iso = ISO_BY_NAME.get(key);
  if (iso) {
    const emoji = isoToFlagEmoji(iso);
    const label = regionNameOf(iso, zh) || raw;
    return { kind: 'country', code: iso, emoji, iconUrl: emojiToTwemojiUrl(emoji), label, raw };
  }
  const reg = REGIONS.get(key);
  if (reg) {
    return { kind: 'region', code: '', emoji: reg.emoji, iconUrl: emojiToTwemojiUrl(reg.emoji), label: zh ? reg.zh : reg.en, raw };
  }
  // 去掉括号补充后再试一次（如 "Myanmar (Burma)" / "Iran (Islamic Republic of)"）
  const bare = key.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  if (bare && bare !== key) {
    const iso2 = ISO_BY_NAME.get(bare);
    if (iso2) {
      const emoji = isoToFlagEmoji(iso2);
      return { kind: 'country', code: iso2, emoji, iconUrl: emojiToTwemojiUrl(emoji), label: regionNameOf(iso2, zh) || raw, raw };
    }
  }
  return { kind: 'unknown', code: '', emoji: '🌐', iconUrl: emojiToTwemojiUrl('🌐'), label: raw, raw };
}

export function formatLocationTooltip(entry, zh = true) {
  if (!entry) return '';
  const meta = entry.country ? resolveLocationMeta(entry.country, zh) : null;
  const lines = [];
  if (meta) {
    lines.push(zh ? `账号归属地：${meta.label}${meta.label !== meta.raw ? ` (${meta.raw})` : ''}` : `Account based in: ${meta.raw}`);
  }
  if (entry.source) {
    lines.push(zh ? `连接来源：${entry.source}` : `Connected via: ${entry.source}`);
  }
  if (entry.accurate === false) {
    lines.push(zh ? '⚠ 位置可能不准确（可能使用代理/VPN）' : '⚠ Location may not be accurate (proxy/VPN)');
  }
  return lines.join('\n');
}
