import { readFileSync, writeFileSync } from 'node:fs'

// 离线处理 GeoNames 的 cities500.txt。保留首都、人口十万以上的城市和常见机房所在地。
// 同一地区的同名城市按人口优先，机房常用缩写只在对应地区匹配。
const hosts = {
  US: {
    'New York City': 'New York|NY|NYC|JFK|LGA|纽约', 'Los Angeles': 'LA|LAX|DC6|DC9|洛杉矶|洛杉磯',
    'San Jose': 'SJC|Silicon Valley|圣何塞|圣荷西|聖何塞|硅谷', 'San Francisco': 'SF|SFO|旧金山|三藩|三藩市',
    Seattle: 'SEA|西雅图', Chicago: 'ORD|CHI|芝加哥', Dallas: 'DFW|达拉斯', Honolulu: 'HNL|檀香山|夏威夷',
    Ashburn: 'IAD|US East 1|阿什本|阿什伯恩|弗吉尼亚', Washington: 'DCA|Washington DC|华盛顿|華盛頓', Atlanta: 'ATL|亚特兰大',
    Miami: 'MIA|迈阿密', Boston: 'BOS|波士顿', Phoenix: 'PHX|凤凰城', Denver: 'DEN|丹佛', Portland: 'PDX|波特兰',
    'Las Vegas': 'LAS|拉斯维加斯', 'Kansas City': 'MCI|堪萨斯城', 'Salt Lake City': 'SLC|盐湖城', Buffalo: 'BUF|水牛城',
    Houston: 'IAH|休斯顿', 'San Diego': 'SAN|圣迭戈', Newark: 'EWR|纽瓦克', Fremont: 'FMT|弗里蒙特', Piscataway: '皮斯卡特维',
    'Santa Clara': '圣克拉拉', Secaucus: '锡考克斯', Hillsboro: '希尔斯伯勒', Reston: '雷斯顿', Herndon: '赫恩登',
    'Council Bluffs': '康瑟尔布拉夫斯', Sunnyvale: '桑尼维尔', 'Mountain View': '山景城', 'Palo Alto': '帕洛阿尔托'
  },
  CA: { Toronto: 'YYZ|多伦多', Montreal: 'YUL|蒙特利尔', Vancouver: 'YVR|温哥华', Beauharnois: 'BHS|博阿努瓦' },
  JP: { Tokyo: 'TYO|NRT|HND|东京', Osaka: 'OSA|KIX|大阪', Nagoya: 'NGO|名古屋', Fukuoka: 'FUK|福冈', Yokohama: '横滨' },
  HK: { 'Hong Kong': 'HKG|香港', 'Sha Tin': '沙田', 'Kwai Chung': '葵涌', 'Tseung Kwan O': '将军澳|將軍澳',
    Kowloon: '九龙', 'Kowloon City': '九龙城', 'Kowloon City Centre': '九龙城中心', 'Tuen Mun': '屯门',
    'Sham Shui Po': '深水埗', 'Wong Tai Sin': '黄大仙', 'Tin Shui Wai': '天水围', 'Ma On Shan': '马鞍山', Fanling: '粉岭|粉嶺',
    'Kwun Tong': '观塘|觀塘', 'Wan Chai': '湾仔|灣仔', 'Tsuen Wan': '荃湾|荃灣', 'Fo Tan': '火炭', 'Tai Po': '大埔' },
  TW: { Taipei: 'TPE|台北|臺北', 'New Taipei City': 'New Taipei|新北', Kaohsiung: 'KHH|高雄', Taichung: '台中|臺中' },
  KR: { Seoul: 'SEL|首尔|首爾|汉城', Incheon: 'ICN|仁川', Busan: 'PUS|釜山', Chuncheon: '春川' },
  CN: { Beijing: 'PEK', Shanghai: 'PVG|SHA', Shenzhen: 'SZX', Guangzhou: 'CAN', Hangzhou: 'HGH', Chengdu: 'CTU', "Xi'an": '西安' },
  SG: { Singapore: 'SIN|新加坡|狮城' }, MY: { 'Kuala Lumpur': 'KUL|吉隆坡', 'Johor Bahru': 'JHB|新山' },
  IN: { Mumbai: 'BOM|Bombay|孟买', Bengaluru: 'BLR|Bangalore|班加罗尔', 'New Delhi': 'DEL|新德里', Chennai: 'MAA|钦奈' },
  TH: { Bangkok: 'BKK|曼谷' }, VN: { Hanoi: 'HAN|河内', 'Ho Chi Minh City': 'SGN|Ho Chi Minh|Saigon|胡志明' },
  ID: { Jakarta: 'CGK|JKT|雅加达' }, PH: { Manila: 'MNL|马尼拉' }, AU: { Sydney: 'SYD|悉尼|雪梨', Melbourne: 'MEL|墨尔本' },
  DE: { 'Frankfurt am Main': 'FRA|Frankfurt|法兰克福|法蘭克福', Duesseldorf: 'DUS|Dusseldorf|杜塞尔多夫',
    Nuremberg: 'NBG|NUE|Nürnberg|Nuernberg|纽伦堡', Falkenstein: 'FSN|法尔肯施泰因', Munich: 'MUC|München|慕尼黑',
    Berlin: 'BER|柏林', Koeln: 'Cologne|科隆' },
  GB: { London: 'LHR|LON|伦敦', Manchester: 'MAN|曼彻斯特', Slough: '斯劳' },
  NL: { Amsterdam: 'AMS|阿姆斯特丹', Haarlem: '哈勒姆', Dronten: '德龙滕' },
  FR: { Paris: 'CDG|PAR|巴黎', Marseille: 'MRS|马赛', Gravelines: 'GRA|格拉沃利讷', Roubaix: 'RBX|鲁贝' },
  FI: { Helsinki: 'HEL|赫尔辛基' }, SE: { Stockholm: 'STO|ARN|斯德哥尔摩' }, NO: { Oslo: 'OSL|奥斯陆' },
  RU: { Moscow: 'MOW|SVO|莫斯科', 'Saint Petersburg': 'LED|圣彼得堡', Vladivostok: 'VVO|海参崴|海參崴' },
  CH: { Zuerich: 'ZRH|Zurich|苏黎世' }, PL: { Warsaw: 'WAW|华沙' }, IT: { Milan: 'MXP|MIL|Milano|米兰' },
  ES: { Madrid: 'MAD|马德里' }, IE: { Dublin: 'DUB|都柏林' }, AT: { Vienna: 'VIE|Wien|维也纳' },
  BR: { 'Sao Paulo': 'GRU|圣保罗' }, AE: { Dubai: 'DXB|迪拜' }, ZA: { Johannesburg: 'JNB|约翰内斯堡' }
}

const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n')
const cities = new Map()
for (const line of lines) {
  const fields = line.split('\t')
  const [, name, ascii, aliases, lat, lon, , kind, code] = fields
  const population = Number(fields[14])
  const extra = hosts[code]?.[ascii]
  if (!extra && kind !== 'PPLC' && population < 100000) continue
  const key = code + ':' + ascii
  if ((cities.get(key)?.population ?? -1) >= population) continue
  const chinese = aliases.split(',').filter(alias => /^\p{Script=Han}{2,9}$/u.test(alias))
  // 常用机房把首选中文名放在别名之前，其他语言和别称仍可检索。
  const terms = new Set([name, ascii, ...(extra ? extra.split('|') : []), ...chinese])
  const entry = [+Number(lat).toFixed(4), +Number(lon).toFixed(4), ...terms]
  cities.set(key, { code, population, entry })
}
for (const [code, places] of Object.entries(hosts)) {
  for (const place of Object.keys(places)) {
    if (!cities.has(code + ':' + place)) throw new Error('找不到城市 ' + code + ' ' + place)
  }
}

const groups = new Map()
for (const { code, entry } of [...cities.values()].sort((a, b) => b.population - a.population)) {
  if (!groups.has(code)) groups.set(code, [])
  groups.get(code).push(entry)
}
const rows = [...groups.keys()].sort().map(code => '  "' + code + '": ' + JSON.stringify(groups.get(code)))
writeFileSync(new URL('../src/assets/cities.json', import.meta.url), '{\n' + rows.join(',\n') + '\n}\n')
