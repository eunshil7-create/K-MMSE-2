// =====================================================================
//  questions.js · K-MMSE~2 음성 대화형 평가 문항 및 자동 채점 규칙
//  (구강운동 코치의 exercises.js처럼 문항과 안내 멘트를 쉽게 수정하는 파일)
// =====================================================================

export const APP_CONFIG = {
  title: "지은규 치료사의 K-MMSE~2 음성 평가 코치",
  voiceRate: 0.75,   // 여성 음성 말하는 속도 (0.7~0.8: 어르신이 듣기 편한 천천히 속도)
  voicePitch: 1.08,  // 여성 음성 톤 (1.05~1.12 권장)
};

// 학력 수준별 기억 등록 / 회상 단어 세트
export const WORD_SETS = {
  highschool: ["비행기", "연필", "소나무"], // 고졸 이하
  college: ["나무", "자동차", "모자"],      // 대졸 이상
};

// 오늘 날짜 자동 계산 (시간 지남력 자동 채점 보조용)
function getTodayInfo() {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1);
  const day = String(now.getDate());
  const days = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
  const weekday = days[now.getDay()];
  const m = now.getMonth() + 1;
  const season = m >= 3 && m <= 5 ? "봄" : m >= 6 && m <= 8 ? "여름" : m >= 9 && m <= 11 ? "가을" : "겨울";
  return { year, season, month, day, weekday };
}

export const QUESTIONS = [
  {
    id: "registration",
    name: "1. 기억 등록",
    maxScore: 3,
    mode: "voice",
    showWords: true,
    getPrompt: (edu) => {
      const words = WORD_SETS[edu];
      return {
        display: `지금부터 단어 3가지를 이야기해 줄 겁니다. 잘 듣고 기억해 주세요. "${words.join(", ")}" 이제 따라 말씀해 보세요.`,
        speech: `지금부터 단어 세 가지를 이야기해 줄 겁니다. 잘 듣고 기억해 주세요. ... ${words[0]} ... ${words[1]} ... ${words[2]} ... 이제 따라 말씀해 보세요.`,
      };
    },
    autoScore: (transcript, edu) => {
      const words = WORD_SETS[edu];
      let matched = 0;
      words.forEach((w) => {
        if (transcript.includes(w)) matched++;
      });
      return { score: matched, note: `${matched}개 단어 일치 감지` };
    },
  },
  {
    id: "orientation_year",
    name: "2-1. 시간 지남력 (연도)",
    maxScore: 1,
    mode: "voice",
    getPrompt: () => ({
      display: "오늘 연도가 몇 년도인가요?",
      speech: "오늘 연도가 몇 년도인가요?",
    }),
    autoScore: (transcript) => {
      const { year } = getTodayInfo();
      const shortYear = year.slice(2);
      const ok = transcript.includes(year) || transcript.includes(`${shortYear}년`);
      return { score: ok ? 1 : 0, note: ok ? `정답(${year}년) 인식` : `기준: ${year}년` };
    },
  },
  {
    id: "orientation_time_rest",
    name: "2-2. 시간 지남력 (계절·월·일·요일)",
    maxScore: 4,
    mode: "voice",
    getPrompt: () => ({
      display: "지금 계절, 몇 월, 며칠, 그리고 무슨 요일인지 말씀해 주세요.",
      speech: "지금 계절, 몇 월, 며칠, 그리고 무슨 요일인지 말씀해 주세요.",
    }),
    autoScore: (transcript) => {
      const { season, month, day, weekday } = getTodayInfo();
      let pts = 0;
      if (transcript.includes(season)) pts++;
      if (transcript.includes(`${month}월`)) pts++;
      if (transcript.includes(`${day}일`)) pts++;
      if (transcript.includes(weekday.replace("요일", ""))) pts++;
      return { score: pts, note: `자동 인식 ${pts}/4개 (${season}, ${month}월 ${day}일 ${weekday})` };
    },
  },
  {
    id: "orientation_place",
    name: "3. 장소 지남력",
    maxScore: 5,
    mode: "voice",
    getPrompt: () => ({
      display: "지금 계신 곳이 어느 나라, 어느 시(도), 어느 구(군), 무슨 건물(병원), 몇 층인지 말씀해 주세요.",
      speech: "지금 계신 곳이 어느 나라, 어느 시, 어느 구, 무슨 건물, 몇 층인지 말씀해 주세요.",
    }),
    autoScore: (transcript) => {
      let pts = 0;
      if (transcript.includes("한국") || transcript.includes("대한민국")) pts++;
      if (transcript.includes("시") || transcript.includes("도") || transcript.includes("서울") || transcript.includes("경기") || transcript.includes("수원")) pts++;
      if (transcript.includes("구") || transcript.includes("군") || transcript.includes("팔달") || transcript.includes("권선") || transcript.includes("영통") || transcript.includes("장안")) pts++;
      if (transcript.includes("병원") || transcript.includes("센터") || transcript.includes("복지관") || transcript.includes("집")) pts++;
      if (transcript.includes("층")) pts++;
      return { score: Math.min(pts, 5), note: "위치 항목 키워드 감지 (치료사 확인 권장)" };
    },
  },
  {
    id: "recall",
    name: "4. 기억 회상",
    maxScore: 3,
    mode: "voice",
    showWords: true,
    isRecall: true,
    getPrompt: () => ({
      display: "조금 전에 제가 외우라고 말씀드렸던 단어 3가지가 무엇이었나요?",
      speech: "조금 전에 제가 외우라고 말씀드렸던 단어 세 가지가 무엇이었나요?",
    }),
    autoScore: (transcript, edu) => {
      const words = WORD_SETS[edu];
      let matched = 0;
      words.forEach((w) => {
        if (transcript.includes(w)) matched++;
      });
      return { score: matched, note: `${matched}개 단어 회상 감지` };
    },
  },
  {
    id: "attention",
    name: "5. 주의집중 및 계산",
    maxScore: 5,
    mode: "voice",
    getPrompt: () => ({
      display: "100에서 7을 빼면 얼마인가요? 거기서 계속 7씩 다섯 번 빼서 말씀해 주세요.",
      speech: "백에서 칠을 빼면 얼마인가요? 거기서 계속 칠씩 다섯 번 빼서 말씀해 주세요.",
    }),
    autoScore: (transcript) => {
      const answers = ["93", "86", "79", "72", "65"];
      let pts = 0;
      answers.forEach((num) => {
        if (transcript.includes(num)) pts++;
      });
      return { score: pts, note: `정답 숫자(93, 86, 79, 72, 65) 중 ${pts}개 인식` };
    },
  },
  {
    id: "naming",
    name: "6. 이름 대기",
    maxScore: 2,
    mode: "voice",
    getPrompt: () => ({
      display: "제가 보여드리는 두 가지 물건의 이름을 각각 말씀해 주세요.",
      speech: "제가 보여드리는 두 가지 물건의 이름을 각각 말씀해 주세요.",
    }),
    autoScore: () => ({ score: 0, note: "제시 실물 확인 후 배점 선택" }),
  },
  {
    id: "repetition",
    name: "7. 따라 말하기",
    maxScore: 1,
    mode: "voice",
    getPrompt: () => ({
      display: "제가 하는 말을 잘 듣고 똑같이 따라 말씀해 주세요.",
      speech: "제가 하는 말을 잘 듣고 똑같이 따라 말씀해 주세요.",
    }),
    autoScore: () => ({ score: 0, note: "음성 인식 문장 확인 후 배점 선택" }),
  },
  {
    id: "command",
    name: "8. 이해 (3단계 명령 수행)",
    maxScore: 3,
    mode: "voice",
    getPrompt: () => ({
      display: "오른손으로 종이를 집어서, 반으로 접은 다음, 책상 위에 내려놓으세요.",
      speech: "오른손으로 종이를 집어서 ... 반으로 접은 다음 ... 책상 위에 내려놓으세요.",
    }),
    autoScore: () => ({ score: 0, note: "3단계 동작 수행 관찰 후 배점 선택" }),
  },
  {
    id: "reading",
    name: "9. 읽기",
    maxScore: 1,
    mode: "voice",
    getPrompt: () => ({
      display: "화면에 적힌 글자를 읽고 그대로 행동해 주세요: 「눈을 감으세요」",
      speech: "화면에 적힌 글자를 읽고 그대로 행동해 주세요.",
    }),
    autoScore: () => ({ score: 0, note: "눈 감기 행동 수행 시 1점" }),
  },
  {
    id: "writing",
    name: "10. 쓰기",
    maxScore: 1,
    mode: "draw",
    drawGuide: "아래 흰색 칸에 완전한 한 문장을 직접 써 주세요:",
    getPrompt: () => ({
      display: "오늘 날씨나 기분 등 완전한 한 문장을 아래 빈칸에 직접 써 주세요.",
      speech: "오늘 날씨나 기분 등 완전한 한 문장을 아래 빈칸에 직접 써 주세요.",
    }),
    autoScore: () => ({ score: 0, note: "주어·동사 포함 완전한 문장 작성 시 1점" }),
  },
  {
    id: "visuospatial",
    name: "11. 시공간 구성 (그림 그리기)",
    maxScore: 1,
    mode: "draw",
    drawGuide: "아래 흰색 칸에 겹쳐진 두 오각형을 직접 그려 주세요:",
    getPrompt: () => ({
      display: "두 개의 오각형이 겹쳐진 모양을 아래 빈칸에 똑같이 그려 주세요.",
      speech: "두 개의 오각형이 겹쳐진 모양을 아래 빈칸에 똑같이 그려 주세요.",
    }),
    autoScore: () => ({ score: 0, note: "10개의 각과 4각형 교차 영역 확인 후 1점" }),
  },
];
