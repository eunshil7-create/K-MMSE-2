// =====================================================================
//  app.js · 여성 음성 질문(TTS) + 환자 음성 답변 인식(STT) 대화형 진행 엔진
// =====================================================================
import { APP_CONFIG, WORD_SETS, QUESTIONS } from "./questions.js";

const $ = (id) => document.getElementById(id);

let eduLevel = "highschool";
let currentIdx = 0;
const userScores = {};
const userAnswers = {};
QUESTIONS.forEach((q) => {
  userScores[q.id] = 0;
  userAnswers[q.id] = "";
});

// ---------------- 1. 여성 음성 출력 (Web Speech API - TTS) ----------------
let selectedFemaleVoice = null;

function initFemaleVoice() {
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  const koVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().includes("ko"));
  // 한국어 여성 음성 우선 선택 (Microsoft Heami, Apple Yuna, Google 한국의 등)
  selectedFemaleVoice =
    koVoices.find(
      (v) =>
        v.name.includes("Heami") ||
        v.name.includes("Yuna") ||
        v.name.includes("Google") ||
        v.name.includes("Female") ||
        v.name.includes("여성")
    ) || koVoices[0] || null;
}

if ("speechSynthesis" in window) {
  initFemaleVoice();
  window.speechSynthesis.onvoiceschanged = initFemaleVoice;
}

function speakQuestion(text, onEndCallback) {
  if (!("speechSynthesis" in window)) {
    if (onEndCallback) onEndCallback();
    return;
  }
  window.speechSynthesis.cancel();
  stopListening();

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ko-KR";
  if (selectedFemaleVoice) utter.voice = selectedFemaleVoice;
  utter.rate = APP_CONFIG.voiceRate || 0.75;
  utter.pitch = APP_CONFIG.voicePitch || 1.08;

  $("micStatusText").textContent = "👩🏻‍⚕️ 여성 음성이 질문을 읽고 있습니다...";
  $("micIndicator").classList.remove("listening");

  utter.onend = () => {
    if (onEndCallback) onEndCallback();
  };
  utter.onerror = () => {
    if (onEndCallback) onEndCallback();
  };

  window.speechSynthesis.speak(utter);
}

// ---------------- 2. 환자 음성 답변 인식 (Web Speech API - STT) ----------------
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "ko-KR";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    isListening = true;
    $("micIndicator").classList.add("listening");
    $("micStatusText").textContent = "🎤 듣는 중입니다... 환자분이 말씀해 주세요.";
  };

  recognition.onresult = (event) => {
    let interim = "";
    let finalStr = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const text = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalStr += text;
      else interim += text;
    }

    const combined = (finalStr || interim).trim();
    if (combined) {
      $("transcriptText").textContent = `"${combined}"`;
      userAnswers[QUESTIONS[currentIdx].id] = combined;
      evaluateTranscript(combined, Boolean(finalStr));
    }
  };

  recognition.onerror = (e) => {
    isListening = false;
    $("micIndicator").classList.remove("listening");
    if (e.error === "no-speech") {
      $("micStatusText").textContent = "음성이 감지되지 않았습니다. 아래 [마이크 수동 켜기]를 눌러 다시 말씀해 주세요.";
    } else if (e.error === "not-allowed") {
      $("micStatusText").textContent = "마이크 권한이 차단되어 있습니다. 브라우저 주소창에서 마이크를 허용해 주세요.";
    } else {
      $("micStatusText").textContent = "음성 인식 대기 중 (수동 채점 또는 마이크 다시 켜기 가능)";
    }
  };

  recognition.onend = () => {
    isListening = false;
    $("micIndicator").classList.remove("listening");
    if (userAnswers[QUESTIONS[currentIdx].id]) {
      $("micStatusText").textContent = "✅ 답변 인식이 완료되었습니다. 다음 질문으로 넘어가세요.";
      $("btnAutoNext").hidden = false;
    } else {
      $("micStatusText").textContent = "마이크 대기 중 (다시 말하려면 [마이크 수동 켜기] 클릭)";
    }
  };
}

function startListening() {
  const q = QUESTIONS[currentIdx];
  if (q.mode !== "voice") return;
  if (!recognition) {
    $("micStatusText").textContent = "이 브라우저는 음성 인식을 지원하지 않아 수동 채점으로 진행합니다.";
    return;
  }
  try {
    recognition.start();
  } catch (_) {
    // 이미 시작된 경우 무시
  }
}

function stopListening() {
  if (recognition && isListening) {
    try {
      recognition.stop();
    } catch (_) {}
  }
  isListening = false;
  $("micIndicator").classList.remove("listening");
}

function evaluateTranscript(transcript, isFinal) {
  const q = QUESTIONS[currentIdx];
  if (!q.autoScore) return;
  const res = q.autoScore(transcript, eduLevel);
  $("autoMatchHint").textContent = res.note;

  if (isFinal) {
    userScores[q.id] = res.score;
    renderScoreButtons(q);
    $("btnAutoNext").hidden = false;
  }
}

// ---------------- 3. 그리기 / 쓰기 캔버스 ----------------
const drawCanvas = $("drawCanvas");
const drawCtx = drawCanvas.getContext("2d");
let drawing = false;

function initDrawCanvas() {
  const rect = drawCanvas.getBoundingClientRect();
  if (rect.width > 0) {
    drawCanvas.width = rect.width;
    drawCanvas.height = 300;
  }
  drawCtx.lineCap = "round";
  drawCtx.lineJoin = "round";
  drawCtx.lineWidth = 4;
  drawCtx.strokeStyle = "#13234A";
}

function getPos(e) {
  const rect = drawCanvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return { x: clientX - rect.left, y: clientY - rect.top };
}

drawCanvas.addEventListener("pointerdown", (e) => {
  drawing = true;
  const p = getPos(e);
  drawCtx.beginPath();
  drawCtx.moveTo(p.x, p.y);
});
drawCanvas.addEventListener("pointermove", (e) => {
  if (!drawing) return;
  const p = getPos(e);
  drawCtx.lineTo(p.x, p.y);
  drawCtx.stroke();
});
drawCanvas.addEventListener("pointerup", () => { drawing = false; });
drawCanvas.addEventListener("pointerleave", () => { drawing = false; });
$("btnClearDraw").addEventListener("click", () => {
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
});

// ---------------- 4. 화면 전환 및 문항 진행 ----------------
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((el) => el.classList.toggle("active", el.id === id));
  window.scrollTo(0, 0);
}

function renderScoreButtons(q) {
  const container = $("scoreBtns");
  container.innerHTML = "";
  for (let s = 0; s <= q.maxScore; s++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `score-chip ${userScores[q.id] === s ? "selected" : ""}`;
    btn.textContent = `${s}점`;
    btn.addEventListener("click", () => {
      userScores[q.id] = s;
      renderScoreButtons(q);
    });
    container.appendChild(btn);
  }
}

function loadQuestion(idx) {
  if (idx < 0) return;
  if (idx >= QUESTIONS.length) {
    finishEvaluation();
    return;
  }

  currentIdx = idx;
  const q = QUESTIONS[idx];
  const prompt = q.getPrompt(eduLevel);

  $("stepText").textContent = `문항 ${idx + 1} / ${QUESTIONS.length}`;
  $("domainName").textContent = q.name;
  $("questionText").textContent = prompt.display;
  $("btnPrev").disabled = idx === 0;
  $("btnNext").textContent = idx === QUESTIONS.length - 1 ? "평가 완료 및 결과 보기 ▶" : "다음 질문 ▶";
  $("btnAutoNext").hidden = true;
  $("autoMatchHint").textContent = "";

  // 기억 등록 / 회상 단어 배너 표시
  if (q.showWords) {
    const words = WORD_SETS[eduLevel].join("  ·  ");
    $("wordBanner").textContent = q.isRecall ? `[정답 확인] ${words}` : `[제시 단어] ${words}`;
    $("wordBanner").hidden = false;
  } else {
    $("wordBanner").hidden = true;
  }

  // 음성 답변 모드 vs 직접 그리기 모드 전환
  if (q.mode === "draw") {
    $("voiceArea").hidden = true;
    $("drawArea").hidden = false;
    $("drawGuide").textContent = q.drawGuide;
    requestAnimationFrame(initDrawCanvas);
  } else {
    $("voiceArea").hidden = false;
    $("drawArea").hidden = true;
    $("transcriptText").textContent = userAnswers[q.id] ? `"${userAnswers[q.id]}"` : "(질문 후 자동으로 듣기를 시작합니다)";
  }

  renderScoreButtons(q);

  // 여성 음성으로 질문 읽은 뒤 자동으로 마이크 켜기
  speakQuestion(prompt.speech, () => {
    if (q.mode === "voice") {
      startListening();
    }
  });
}

function finishEvaluation() {
  window.speechSynthesis?.cancel();
  stopListening();

  const total = Object.values(userScores).reduce((a, b) => a + b, 0);
  const maxTotal = QUESTIONS.reduce((a, q) => a + q.maxScore, 0);
  $("totalSummary").textContent = `총점: ${total} / ${maxTotal}점`;

  const list = $("resultList");
  list.innerHTML = "";
  QUESTIONS.forEach((q) => {
    const li = document.createElement("li");
    const ans = userAnswers[q.id] ? ` (응답: ${userAnswers[q.id]})` : "";
    li.innerHTML = `<span>${q.name}${ans}</span><b>${userScores[q.id]} / ${q.maxScore}점</b>`;
    list.appendChild(li);
  });

  showScreen("result");
  speakQuestion(`평가가 모두 끝났습니다. 총점은 ${maxTotal}점 만점에 ${total}점입니다. 수고하셨습니다.`);
}

// ---------------- 5. 이벤트 연결 ----------------
$("appTitle").textContent = APP_CONFIG.title;

$("startBtn").addEventListener("click", () => {
  eduLevel = $("eduLevel").value;
  showScreen("eval");
  loadQuestion(0);
});

$("btnReplay").addEventListener("click", () => {
  const q = QUESTIONS[currentIdx];
  const prompt = q.getPrompt(eduLevel);
  speakQuestion(prompt.speech, () => {
    if (q.mode === "voice") startListening();
  });
});

$("btnMicManual").addEventListener("click", () => {
  window.speechSynthesis?.cancel();
  startListening();
});

$("btnAutoNext").addEventListener("click", () => loadQuestion(currentIdx + 1));
$("btnNext").addEventListener("click", () => loadQuestion(currentIdx + 1));
$("btnPrev").addEventListener("click", () => loadQuestion(currentIdx - 1));

$("copyBtn").addEventListener("click", () => {
  const eduLabel = eduLevel === "highschool" ? "고졸 이하" : "대졸 이상";
  const total = Object.values(userScores).reduce((a, b) => a + b, 0);
  const maxTotal = QUESTIONS.reduce((a, q) => a + q.maxScore, 0);
  const lines = QUESTIONS.map((q) => {
    const ans = userAnswers[q.id] ? ` [인식: ${userAnswers[q.id]}]` : "";
    return `- ${q.name}: ${userScores[q.id]}/${q.maxScore}점${ans}`;
  });
  const text = `[K-MMSE~2 음성 평가 결과]
학력 기준: ${eduLabel} (${WORD_SETS[eduLevel].join(", ")})
${lines.join("
")}
총점: ${total} / ${maxTotal}점`;

  navigator.clipboard.writeText(text).then(() => {
    $("copyMsg").textContent = "클립보드에 평가 결과가 복사되었습니다.";
  });
});

$("againBtn").addEventListener("click", () => location.reload());
