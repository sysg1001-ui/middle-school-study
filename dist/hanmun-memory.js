const hanmunStems = [...'甲乙丙丁戊己庚辛壬癸'];
const hanmunBranches = [...'子丑寅卯辰巳午未申酉戌亥'];
const hanmunStemReadings = [...'갑을병정무기경신임계'];
const hanmunBranchReadings = [...'자축인묘진사오미신유술해'];

function hanmunOrderDeck(name, characters, readings) {
  return {
    items: characters.map((hanja, index) => ({
      hanja,
      reading: readings[index],
      prompt: `${name} 순서에서 ${index + 1}번째는?`
    }))
  };
}

const hanmunCycle = Array.from({ length: 60 }, (_, index) =>
  hanmunStems[index % 10] + hanmunBranches[index % 12]
);
const hanmunCycleReadings = hanmunCycle.map((_, index) =>
  hanmunStemReadings[index % 10] + hanmunBranchReadings[index % 12]
);

const hanmunSeasons = [
  ['봄', '立春 雨水 驚蟄 春分 淸明 穀雨', '입춘 우수 경칩 춘분 청명 곡우'],
  ['여름', '立夏 小滿 芒種 夏至 小暑 大暑', '입하 소만 망종 하지 소서 대서'],
  ['가을', '立秋 處暑 白露 秋分 寒露 霜降', '입추 처서 백로 추분 한로 상강'],
  ['겨울', '立冬 小雪 大雪 冬至 小寒 大寒', '입동 소설 대설 동지 소한 대한']
];
const hanmunSeasonTerms = hanmunSeasons.flatMap(([season, characters, readings]) =>
  characters.split(' ').map((hanja, index) => ({
    hanja,
    reading: readings.split(' ')[index],
    prompt: `${season}의 ${index + 1}번째 절기는?`
  }))
);

function hanmunPhraseDeck(phrases, characters) {
  return [
    { items: phrases.map(([hanja, reading, meaning]) => ({
      hanja, reading, prompt: `이 뜻에 맞는 구절을 고르세요. ${meaning}`
    })) },
    { items: characters.split('|').map((term) => {
      const hanja = term[0];
      const gloss = term.slice(1).trim();
      const reading = gloss.at(-1);
      return { hanja, reading, gloss, prompt: `‘${gloss.slice(0, -2)}’에 해당하는 한자의 음은?` };
    }) }
  ];
}

const hanmunMemoryDecks = [
  {
    label: '11과 · 천간·지지와 육십갑자',
    groups: [
      hanmunOrderDeck('천간', hanmunStems, hanmunStemReadings),
      hanmunOrderDeck('지지', hanmunBranches, hanmunBranchReadings),
      { items: hanmunCycle.map((hanja, index) => ({
        hanja,
        reading: hanmunCycleReadings[index],
        prompt: `${hanmunCycleReadings.at(index - 1)} 다음에 오는 간지는?`
      })) }
    ]
  },
  { label: '12과 · 24절기', groups: [{ items: hanmunSeasonTerms }] },
  {
    label: '15과 · 내 삶의 나침반',
    groups: hanmunPhraseDeck([
      ['事雖小 不作 不成', '사수소 부작 불성', '일이 비록 작아도 하지 않으면 이루어지지 않는다.'],
      ['精神一到 何事不成', '정신일도 하사불성', '정신을 한곳에 모으면 무슨 일인들 이루지 못하겠는가?'],
      ['衣莫若新 人莫若故', '의막약신 인막약고', '옷은 새것이 좋고, 사람은 오래 사귄 사람이 좋다.'],
      ['良藥苦於口 而利於病', '양약고어구 이리어병', '좋은 약은 입에 쓰지만 병에 이롭다.'],
      ['忠言逆於耳 而利於行', '충언역어이 이리어행', '충고는 귀에 거슬리지만 행동에 이롭다.'],
      ['朋友有信', '붕우유신', '친구 사이에는 믿음이 있어야 한다.']
    ], [
      '事 일 사|雖 비록 수|小 작을 소|不 아닐 불|作 지을 작|成 이룰 성|精 정할 정|神 귀신 신|一 한 일|到 이를 도|何 어찌 하|衣 옷 의|莫 없을 막|若 ~만 하다(옷과 친구를 견주는 구절) 약|新 새로울 신|人 사람 인|故 옛 고|良 어질 량|藥 약 약|苦 쓸 고|於 ~에 어|口 입 구|利 이로울 리|病 병 병|忠 충성 충|言 말씀 언|逆 거스를 역|耳 귀 이|行 다닐 행|而 그러나 이',
      '如 같을 여|守 지킬 수|最 가장 최|幾 몇 기|的 과녁 적|者 놈 자|季 계절 계|慕 사모할 모|幸 다행 행|誰 누구 수|活 살 활|異 다를 이|節 마디 절|曉 새벽 효|橋 다리 교|河 물 하|表 겉 표|開 열 개|初 처음 초|泉 샘 천|笑 웃을 소|速 빠를 속|現 나타날 현|倫 인륜 륜|期 때 기|誠 정성 성|凶 흉할 흉|晴 갤 청|族 겨레 족|理 다스릴 리|全 온전할 전|直 곧을 직|昨 어제 작|貧 가난할 빈|富 넉넉할 부|起 일어날 기',
      '朋 벗 붕|友 친구 우|有 있을 유|信 믿을 신'
    ].join('|'))
  },
  {
    label: '16과 · 나를 깨우치는 글',
    groups: hanmunPhraseDeck([
      ['有志者 事竟成也', '유지자 사경성야', '뜻이 있는 사람은 일을 마침내 이룬다.'],
      ['人一能之 己百之', '인일능지 기백지', '남이 한 번에 해내면 나는 백 번이라도 노력한다.'],
      ['人百己千', '인백기천', '남이 백 번 할 때 나는 천 번 한다.'],
      ['過而不改 是謂過矣', '과이불개 시위과의', '잘못을 하고도 고치지 않는 것이 진짜 잘못이다.'],
      ['人之過失 多由言語', '인지과실 다유언어', '사람의 잘못은 말에서 생기는 경우가 많다.'],
      ['得於前者 爲式於後', '득어전자 위식어후', '앞사람에게 얻은 것을 뒷사람에게 본보기로 삼는다.'],
      ['日新又日新', '일신우일신', '날마다 새로워지고 또 날마다 새로워진다.']
    ], [
      '有 있을 유|志 뜻 지|者 놈 자|事 일 사|竟 마침내 경|成 이룰 성|也 판단을 나타내는 어조사 야|人 사람 인|一 한 일|能 능할 능|之 갈 지|己 몸 기|百 일백 백|千 일천 천|過 지날 과|而 말 이을 이|不 아닐 불|改 고칠 개|是 이 시|謂 이를 위|矣 단정을 나타내는 어조사 의|失 잃을 실|多 많을 다|由 말미암을 유|言 말씀 언|語 말할 어|得 얻을 득|於 ~에 어|前 앞 전|爲 할 위|式 본보기 식|後 뒤 후',
      '革 가죽 혁|野 들 야|法 법 법|勢 기세 세|稅 세금 세|英 꽃부리 영|罪 죄 죄|聽 들을 청|消 사라질 소|品 물건 품|才 재주 재|可 옳을 가|識 알 식|夫 지아비 부|賢 어질 현|功 공 공|聚 모을 취|著 지을 저|凡 무릇 범|商 장사 상|少 적을 소|平 평평할 평|共 함께 공|退 물러날 퇴|洗 씻을 세',
      '日 날 일|新 새로울 신|又 또 우'
    ].join('|'))
  }
];
