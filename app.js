// =====================================================================
//  app.js · 카메라 활용 인지선별 평가 프로토타입
//  ※ 정식 K-MMSE~2 문항은 저작권 보호 대상이므로 일반 예시 문항이 수록되어 있습니다.
// =====================================================================

const EVAL_ITEMS = [
  {
    id: "registration",
    title: "1. 기억 등록 (예시)",
    instruction: "검사자가 세 가지 단어를 또박또박 불러준 뒤 따라 말하게 합니다. (예: 나무, 자동차, 모자)",
    maxScore: 3,
    useCameraAssist: false,
  },
  {
    id: "orientation_time",
    title: "2. 시간 지남력",
    instruction: "오늘의 연도, 계절, 월, 일, 요일을 순서대로 질문합니다.",
    maxScore: 5,
    useCameraAssist: false,
  },
  {
    id: "orientation_place",
    title: "3. 장소 지남력",
    instruction: "현재 위치한 국가, 시/도, 시/군/구, 병원(기관)명, 층수를 질문합니다.",
    maxScore: 5,
    useCameraAssist: false,
  },
  {
    id: "recall",
    title: "4. 기억 회상",
    instruction: "앞서 외웠던 세 가지 단어를 다시 말해 보도록 요청합니다.",
    maxScore: 3,
    useCameraAssist: false,
  },
  {
    id: "attention",
    title: "5. 주의집중 및 계산",
    instruction: "100에서 7씩 연속으로 빼기(5회) 또는 단어 거꾸로 말하기를 시행합니다.",
    maxScore: 5,
    useCameraAssist: false,
  },
  {
    id: "language_command",
    title: "6. 언어 및 3단계 명령 수행 (카메라 손동작 감지)",
    instruction: "대상자에게 카메라 앞에서 지시에 따라 손동작을 취하도록 안내합니다. (예: 오른손을 들어 주먹을 쥐었다 펴기)",
    maxScore: 9,
    useCameraAssist: true,
    assistType: "hand_gesture",
  },
  {
    id: "visuospatial",
    title: "7. 시공간 구성 (카메라 도형 캡처)",
    instruction: "종이에 그린 겹친 오각형 모사 결과를 카메라에 비춘 뒤 '그리기 결과 캡처' 버튼을 누릅니다.",
    maxScore: 1,
    useCameraAssist: true,
    assistType: "drawing_capture",
  },
];

// 상태 관리
let currentIndex = 0;
const scores = {};
EVAL_ITEMS.forEach((item) => (scores[item.id] = 0));

// DOM 요소
const domainTabs = document.getElementById("domainTabs");
const domainTitle = document.getElementById("domainTitle");
const domainInstruction = document.getElementById("domainInstruction");
const camAssistBox = document.getElementById("camAssistBox");
const camAssistDetail = document.getElementById("camAssistDetail");
const scoreButtons = document.getElementById("scoreButtons");
const totalScoreEl = document.getElementById("totalScore");
const maxScoreEl = document.getElementById("maxScore");
const capturedPreviewBox = document.getElementById("capturedPreviewBox");
const capturedImg = document.getElementById("capturedImg");

// 초기화
function init() {
  const totalMax = EVAL_ITEMS.reduce((sum, item) => sum + item.maxScore, 0);
  maxScoreEl.textContent = totalMax;
  renderTabs();
  renderQuestion(0);
}

function renderTabs() {
  domainTabs.innerHTML = "";
  EVAL_ITEMS.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.className = `tab-btn ${idx === currentIndex ? "active" : ""}`;
    btn.textContent = `${idx + 1}. ${item.title.split(". ")[1].split(" (")[0]} (${scores[item.id]}/${item.maxScore})`;
    btn.onclick = () => renderQuestion(idx);
    domainTabs.appendChild(btn);
  });
}

function renderQuestion(idx) {
  currentIndex = idx;
  const item = EVAL_ITEMS[idx];
  domainTitle.textContent = item.title;
  domainInstruction.textContent = item.instruction;

  if (item.useCameraAssist) {
    camAssistBox.classList.remove("hidden");
    camAssistDetail.textContent =
      item.assistType === "hand_gesture"
        ? "카메라에 손이 인식되면 손가락 펴짐/굽힘 상태가 실시간으로 표시됩니다."
        : "종이에 그린 도형을 카메라 중앙에 맞추고 좌측 하단 '그리기 결과 캡처' 버튼을 눌러주세요.";
  } else {
    camAssistBox.classList.add("hidden");
  }

  // 배점 버튼 생성 (0점 ~ maxScore점)
  scoreButtons.innerHTML = "";
  for (let s = 0; s <= item.maxScore; s++) {
    const btn = document.createElement("button");
    btn.className = `score-btn ${scores[item.id] === s ? "selected" : ""}`;
    btn.textContent = `${s}점`;
    btn.onclick = () => {
      scores[item.id] = s;
      updateSummary();
      renderTabs();
      renderQuestion(currentIndex);
    };
    scoreButtons.appendChild(btn);
  }

  renderTabs();
}

function updateSummary() {
  const sum = Object.values(scores).reduce((a, b) => a + b, 0);
  totalScoreEl.textContent = sum;
}

// =====================================================================
//  카메라 및 MediaPipe Hands 연동
// =====================================================================
const videoElement = document.getElementById("input_video");
const canvasElement = document.getElementById("output_canvas");
const canvasCtx = canvasElement.getContext("2d");
const btnStartCam = document.getElementById("btnStartCam");
const btnCaptureDrawing = document.getElementById("btnCaptureDrawing");
const visionStatus = document.getElementById("visionStatus");

let cameraStarted = false;

function countExtendedFingers(landmarks) {
  // 검지(8), 중지(12), 약지(16), 소지(20) 끝이 PIP 관절보다 위에 있는지 간단 판별
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  let count = 0;
  for (let i = 0; i < tips.length; i++) {
    if (landmarks[tips[i]].y < landmarks[pips[i]].y) {
      count++;
    }
  }
  return count;
}

function onResults(results) {
  canvasElement.width = videoElement.videoWidth || 640;
  canvasElement.height = videoElement.videoHeight || 480;

  canvasCtx.save();
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

  if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
    for (let i = 0; i < results.multiHandLandmarks.length; i++) {
      const landmarks = results.multiHandLandmarks[i];
      const handedness = results.multiHandedness[i]?.label || "Hand";
      drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: "#00FF00", lineWidth: 3 });
      drawLandmarks(canvasCtx, landmarks, { color: "#FF0000", lineWidth: 1 });

      const fingers = countExtendedFingers(landmarks);
      const stateText = fingers === 0 ? "주먹 쥠" : fingers >= 4 ? "손바닥 펴짐" : `손가락 ${fingers}개 펴짐`;
      visionStatus.textContent = `감지됨 (${handedness === "Left" ? "오른손(거울모드)" : "왼손(거울모드)"}): ${stateText}`;

      if (EVAL_ITEMS[currentIndex].assistType === "hand_gesture") {
        camAssistDetail.textContent = `실시간 인식 결과 → ${stateText}`;
      }
    }
  } else {
    visionStatus.textContent = "카메라 작동 중 (손 인식 대기)";
  }
  canvasCtx.restore();
}

btnStartCam.addEventListener("click", () => {
  if (cameraStarted) return;
  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.6,
    minTrackingConfidence: 0.6,
  });

  hands.onResults(onResults);

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480,
  });

  camera.start();
  cameraStarted = true;
  btnStartCam.disabled = true;
  btnCaptureDrawing.disabled = false;
  visionStatus.textContent = "카메라 초기화 중...";
});

// 시공간 구성(도형 그리기) 결과 캡처 (거울 반전 해제하여 정방향 저장)
btnCaptureDrawing.addEventListener("click", () => {
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = videoElement.videoWidth || 640;
  tempCanvas.height = videoElement.videoHeight || 480;
  const tCtx = tempCanvas.getContext("2d");
  tCtx.drawImage(videoElement, 0, 0, tempCanvas.width, tempCanvas.height);

  capturedImg.src = tempCanvas.toDataURL("image/png");
  capturedPreviewBox.classList.remove("hidden");
  renderQuestion(6); // 시공간 구성 탭으로 자동 이동
});

// 결과 요약 클립보드 복사
document.getElementById("btnExportResult").addEventListener("click", () => {
  const lines = EVAL_ITEMS.map((item) => `- ${item.title}: ${scores[item.id]} / ${item.maxScore}점`);
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const max = EVAL_ITEMS.reduce((sum, item) => sum + item.maxScore, 0);
  const report = `[인지선별 평가 결과 요약]
${lines.join("
")}
총점: ${total} / ${max}점`;

  navigator.clipboard.writeText(report).then(() => {
    alert("평가 결과 요약이 클립보드에 복사되었습니다.");
  });
});

init();
