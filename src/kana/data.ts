// English Boxing: the words, their Chinese meanings, and the levels.
// Adapted from Kana Boxing (MIT): glyph = English word, reading = Chinese meaning.
// Track "hiragana" = 常用基础, track "katakana" = 进阶常用 (ids kept from the original).

export type Script = "hiragana" | "katakana";

export interface Kana {
  /** The English word, e.g. "read". */
  readonly glyph: string;
  /** The Chinese meaning, e.g. "阅读". */
  readonly reading: string;
}

export interface Level {
  readonly id: string;
  readonly title: string;
  readonly kind: "kana" | "words";
  readonly kana: readonly Kana[];
  readonly review: boolean;
}

type Pair = [string, string];

const TRACKS: Record<Script, { title: string; pairs: Pair[] }[]> = {
  hiragana: [
    { title: "日常动作", pairs: [["open", "打开"], ["close", "关闭"], ["start", "开始"], ["stop", "停止"], ["wait", "等待"], ["help", "帮助"], ["ask", "询问"], ["answer", "回答"], ["speak", "说话"], ["listen", "听"], ["read", "阅读"], ["write", "写"], ["walk", "走路"], ["run", "跑步"], ["sit", "坐下"], ["stand", "站立"], ["sleep", "睡觉"], ["eat", "吃"], ["drink", "喝"], ["buy", "买"]] },
    { title: "家里生活", pairs: [["house", "房子"], ["room", "房间"], ["door", "门"], ["window", "窗户"], ["table", "桌子"], ["chair", "椅子"], ["bed", "床"], ["kitchen", "厨房"], ["bathroom", "浴室"], ["phone", "电话"], ["computer", "电脑"], ["key", "钥匙"], ["bag", "包"], ["money", "钱"], ["clothes", "衣服"], ["shoes", "鞋子"], ["food", "食物"], ["water", "水"], ["milk", "牛奶"], ["bread", "面包"]] },
    { title: "时间天气", pairs: [["today", "今天"], ["tomorrow", "明天"], ["yesterday", "昨天"], ["morning", "早上"], ["night", "夜晚"], ["week", "星期"], ["month", "月份"], ["year", "年"], ["time", "时间"], ["hour", "小时"], ["minute", "分钟"], ["weather", "天气"], ["sunny", "晴朗"], ["rainy", "下雨"], ["windy", "有风"], ["cloudy", "多云"], ["cold", "冷"], ["hot", "热"], ["warm", "温暖"], ["snow", "雪"]] },
    { title: "人与身体", pairs: [["friend", "朋友"], ["family", "家人"], ["child", "孩子"], ["man", "男人"], ["woman", "女人"], ["people", "人们"], ["head", "头"], ["hand", "手"], ["eye", "眼睛"], ["ear", "耳朵"], ["mouth", "嘴巴"], ["nose", "鼻子"], ["hair", "头发"], ["heart", "心脏"], ["body", "身体"], ["doctor", "医生"], ["teacher", "老师"], ["student", "学生"], ["driver", "司机"], ["worker", "工人"]] },
    { title: "出行交通", pairs: [["car", "汽车"], ["bus", "公交车"], ["train", "火车"], ["plane", "飞机"], ["boat", "船"], ["road", "道路"], ["street", "街道"], ["bridge", "桥"], ["station", "车站"], ["airport", "机场"], ["ticket", "票"], ["map", "地图"], ["left", "左边"], ["right", "右边"], ["near", "附近"], ["far", "远"], ["city", "城市"], ["town", "小镇"], ["village", "村庄"], ["travel", "旅行"]] },
    { title: "购物吃饭", pairs: [["shop", "商店"], ["market", "市场"], ["price", "价格"], ["cheap", "便宜"], ["expensive", "贵"], ["free", "免费"], ["pay", "付款"], ["cash", "现金"], ["card", "卡片"], ["restaurant", "餐馆"], ["menu", "菜单"], ["rice", "米饭"], ["noodle", "面条"], ["soup", "汤"], ["fruit", "水果"], ["apple", "苹果"], ["banana", "香蕉"], ["coffee", "咖啡"], ["tea", "茶"], ["sugar", "糖"]] },
    { title: "感受想法", pairs: [["happy", "开心"], ["sad", "难过"], ["angry", "生气"], ["tired", "累"], ["hungry", "饿"], ["thirsty", "渴"], ["afraid", "害怕"], ["surprised", "吃惊"], ["love", "爱"], ["like", "喜欢"], ["hate", "讨厌"], ["hope", "希望"], ["think", "想"], ["know", "知道"], ["remember", "记得"], ["forget", "忘记"], ["understand", "懂"], ["believe", "相信"], ["want", "想要"], ["need", "需要"]] },
    { title: "常用形容词", pairs: [["big", "大"], ["small", "小"], ["long", "长"], ["short", "短"], ["fast", "快"], ["slow", "慢"], ["easy", "容易"], ["difficult", "难"], ["good", "好"], ["bad", "坏"], ["new", "新"], ["old", "旧"], ["young", "年轻"], ["strong", "强壮"], ["weak", "虚弱"], ["clean", "干净"], ["dirty", "脏"], ["safe", "安全"], ["dangerous", "危险"], ["important", "重要"]] },
    { title: "常用动词", pairs: [["bring", "带来"], ["take", "拿走"], ["give", "给"], ["keep", "保留"], ["find", "找到"], ["lose", "丢失"], ["show", "展示"], ["tell", "告诉"], ["call", "打电话"], ["meet", "见面"], ["visit", "拜访"], ["stay", "停留"], ["leave", "离开"], ["arrive", "到达"], ["return", "返回"], ["change", "改变"], ["move", "移动"], ["live", "居住"], ["work", "工作"], ["play", "玩"]] },
  ],
  katakana: [
    { title: "看剧常用", pairs: [["story", "故事"], ["character", "角色"], ["actor", "演员"], ["scene", "场景"], ["episode", "一集"], ["season", "一季"], ["ending", "结局"], ["secret", "秘密"], ["truth", "真相"], ["lie", "谎言"], ["promise", "承诺"], ["memory", "记忆"], ["dream", "梦"], ["nightmare", "噩梦"], ["power", "力量"], ["war", "战争"], ["peace", "和平"], ["death", "死亡"], ["alive", "活着"], ["danger", "危险处境"]] },
    { title: "情绪性格", pairs: [["brave", "勇敢"], ["careful", "小心"], ["honest", "诚实"], ["kind", "善良"], ["polite", "礼貌"], ["funny", "有趣"], ["serious", "严肃"], ["proud", "骄傲"], ["shy", "害羞"], ["lonely", "孤单"], ["worried", "担心"], ["excited", "兴奋"], ["nervous", "紧张"], ["calm", "冷静"], ["patient", "耐心"], ["curious", "好奇"], ["lazy", "懒惰"], ["busy", "忙"], ["smart", "聪明"], ["stupid", "笨"]] },
    { title: "工作学习", pairs: [["job", "工作岗位"], ["office", "办公室"], ["meeting", "会议"], ["report", "报告"], ["project", "项目"], ["plan", "计划"], ["problem", "问题"], ["idea", "想法"], ["language", "语言"], ["english", "英语"], ["word", "单词"], ["sentence", "句子"], ["book", "书"], ["paper", "纸"], ["note", "笔记"], ["exam", "考试"], ["lesson", "课程"], ["school", "学校"], ["manager", "经理"], ["customer", "客户"]] },
    { title: "社会生活", pairs: [["government", "政府"], ["law", "法律"], ["police", "警察"], ["hospital", "医院"], ["medicine", "药"], ["health", "健康"], ["news", "新闻"], ["message", "消息"], ["letter", "信"], ["email", "邮件"], ["address", "地址"], ["country", "国家"], ["world", "世界"], ["life", "生活"], ["future", "未来"], ["past", "过去"], ["chance", "机会"], ["choice", "选择"], ["reason", "原因"], ["result", "结果"]] },
    { title: "易混词一", pairs: [["accept", "接受"], ["except", "除了"], ["quiet", "安静"], ["quite", "相当"], ["advice", "建议"], ["advise", "劝告"], ["borrow", "借入"], ["lend", "借出"], ["hear", "听见"], ["watch", "观看"], ["talk", "谈话"], ["among", "在之中"], ["between", "在两者间"], ["through", "穿过"], ["across", "横过"], ["beside", "在旁边"], ["besides", "此外"], ["alone", "独自"], ["awake", "醒着"], ["asleep", "睡着"]] },
    { title: "易混词二", pairs: [["whether", "是否"], ["desert", "沙漠"], ["dessert", "甜点"], ["diary", "日记"], ["dairy", "乳制品"], ["principal", "校长"], ["principle", "原则"], ["stationary", "静止的"], ["stationery", "文具"], ["complement", "补充"], ["compliment", "称赞"], ["capital", "首都"], ["capitol", "国会大厦"], ["later", "后来"], ["latter", "后者"], ["former", "前者"], ["maybe", "也许"], ["must", "必须"], ["should", "应该"], ["could", "能够"]] },
    { title: "旅行进阶", pairs: [["journey", "旅程"], ["luggage", "行李"], ["passport", "护照"], ["hotel", "酒店"], ["booking", "预订"], ["flight", "航班"], ["delay", "延误"], ["cancel", "取消"], ["depart", "出发"], ["passenger", "乘客"], ["seat", "座位"], ["view", "景色"], ["beach", "海滩"], ["mountain", "山"], ["river", "河"], ["lake", "湖"], ["forest", "森林"], ["island", "岛"], ["guide", "向导"], ["camera", "相机"]] },
    { title: "健康身体", pairs: [["pain", "疼痛"], ["fever", "发烧"], ["cough", "咳嗽"], ["headache", "头痛"], ["stomach", "胃"], ["back", "背部"], ["leg", "腿"], ["arm", "手臂"], ["finger", "手指"], ["tooth", "牙齿"], ["blood", "血"], ["bone", "骨头"], ["skin", "皮肤"], ["exercise", "锻炼"], ["rest", "休息"], ["sick", "生病"], ["healthy", "健康状态"], ["breathe", "呼吸"], ["weight", "体重"], ["height", "身高"]] },
    { title: "抽象常用", pairs: [["freedom", "自由"], ["justice", "正义"], ["success", "成功"], ["failure", "失败"], ["effort", "努力"], ["habit", "习惯"], ["knowledge", "知识"], ["experience", "经验"], ["ability", "能力"], ["quality", "质量"], ["quantity", "数量"], ["amount", "总量"], ["level", "水平"], ["degree", "程度"], ["value", "价值"], ["purpose", "目的"], ["method", "方法"], ["system", "系统"], ["process", "过程"], ["situation", "情况"]] },
  ],
};

export function levelsOf(script: Script): Level[] {
  return TRACKS[script].map((level, i) => ({
    id: `${script}-level-${i + 1}`,
    title: level.title,
    kind: "kana" as const,
    kana: level.pairs.map(([glyph, reading]) => ({ glyph, reading })),
    review: i > 0,
  }));
}

/** Kept for compatibility with the original tests/API: no-op for English. */
export function toKatakana(text: string): string {
  return text;
}

/** The meanings of all the words, by word. */
export const READINGS = new Map<string, string>();
for (const script of ["hiragana", "katakana"] as Script[]) {
  for (const level of TRACKS[script]) {
    for (const [glyph, reading] of level.pairs) {
      READINGS.set(glyph, reading);
    }
  }
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** Words which look like this one (similar spelling), most similar first. */
export function lookalikeGlyphs(glyph: string): string[] {
  return [...READINGS.keys()]
    .filter((w) => w !== glyph)
    .map((w) => ({ w, d: editDistance(glyph, w) }))
    .filter(({ d }) => d <= 2)
    .sort((x, y) => x.d - y.d)
    .map(({ w }) => w);
}

/** Meanings of look-alike words: the tempting wrong answers. Always non-empty. */
export function lookalikeReadings(glyph: string): string[] {
  const own = READINGS.get(glyph);
  const out = new Set<string>();
  for (const w of lookalikeGlyphs(glyph)) {
    const r = READINGS.get(w);
    if (r !== undefined && r !== own) out.add(r);
  }
  if (out.size === 0) {
    // Fallback: meanings of other words of similar length.
    for (const [w, r] of READINGS) {
      if (w !== glyph && r !== own && Math.abs(w.length - glyph.length) <= 1) out.add(r);
      if (out.size >= 8) break;
    }
  }
  return [...out];
}

export const ALL_READINGS: ReadonlySet<string> = new Set(READINGS.values());

/** No sound-alike meanings for English words; look-alikes carry the distractors. */
export function soundalikeReadings(_reading: string): string[] {
  return [];
}
