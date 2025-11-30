//--------------------------------------------------------
// 가계부 기능
//--------------------------------------------------------

let totalIncome = 0;
let totalExpense = 0;

// DOM 요소 불러오기
const ledgerForm = document.getElementById("ledger-form");
const ledgerList = document.getElementById("ledger-list");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const balanceEl = document.getElementById("balance");

// 가계부 항목 추가
ledgerForm.addEventListener("submit", function (e) {
  e.preventDefault();

  const date = document.getElementById("ledger-date").value;
  const item = document.getElementById("ledger-item").value;
  const type = document.getElementById("ledger-type").value;
  const amount = Number(document.getElementById("ledger-amount").value);

  // 리스트에 표시할 li 만들기
  const li = document.createElement("li");
  li.innerHTML = `${date} - ${item} : <strong class="${type}">${amount}원</strong>`;
  ledgerList.appendChild(li);

  // 수입/지출 계산
  if (type === "income") {
    totalIncome += amount;
  } else {
    totalExpense += amount;
  }

  // UI 업데이트
  totalIncomeEl.textContent = totalIncome;
  totalExpenseEl.textContent = totalExpense;
  balanceEl.textContent = totalIncome - totalExpense;

  ledgerForm.reset();
});


//--------------------------------------------------------
// 모의 주식 기능 (랜덤 시세 + 목표가 자동 매도 + 그래프)
//--------------------------------------------------------

// 상태값
let cash = 1000000;           // 현재 현금
let holdings = {};            // 보유 주식 { "삼성전자": 3, ... }
let stockPrices = {};         // 종목별 현재가 { "삼성전자": 71500, ... }
let pendingOrders = [];       // 예약 매도 주문 목록

// 그래프용 상태값
let priceHistoryLabels = [];  // x축(시간/틱 번호)
let priceHistoryData = [];    // y축(가격)
let priceChart = null;        // Chart.js 인스턴스
let currentChartStock = null; // 지금 그래프에 표시 중인 종목

// DOM 요소
const stockForm = document.getElementById("stock-form");
const holdingList = document.getElementById("holding-list");
const stockHistory = document.getElementById("stock-history");
const cashEl = document.getElementById("cash");

// ------------------ 주문 처리 (매수 / 목표가 예약 매도) ------------------
stockForm.addEventListener("submit", function (e) {
  e.preventDefault();

  const name = document.getElementById("stock-name").value.trim();
  const action = document.getElementById("stock-action").value; // buy / sell
  const qty = Number(document.getElementById("stock-qty").value);
  const price = Number(document.getElementById("stock-price").value); // 매수가격 or 목표 매도가격

  if (!name || qty <= 0) {
    alert("종목명과 수량을 올바르게 입력하세요.");
    return;
  }

  // ---------- 매수 ----------
  if (action === "buy") {
    if (price <= 0) {
      alert("매수할 때는 1주당 가격을 입력해야 합니다.");
      return;
    }

    const total = qty * price;

    if (cash < total) {
      alert("현금이 부족합니다!");
      return;
    }

    // 현금 차감
    cash -= total;

    // 보유 수량 업데이트
    if (!holdings[name]) holdings[name] = 0;
    holdings[name] += qty;

    // 현재가 없으면 처음 매수가를 시작 가격으로 저장
    if (!stockPrices[name]) stockPrices[name] = price;

    // 그래프 표시 종목을 이 종목으로 설정
    currentChartStock = name;
    priceHistoryLabels = [];
    priceHistoryData = [];
    initPriceChart();

    addHistory(`매수: ${name} ${qty}주 / 1주당 ${price}원, 총 ${total.toLocaleString()}원`);
  }

  // ---------- 예약 매도 등록 (목표가 도달 시 자동 체결) ----------
  else if (action === "sell") {
    if (!holdings[name] || holdings[name] < qty) {
      alert("보유 수량이 부족합니다!");
      return;
    }

    if (price <= 0) {
      alert("매도 목표 가격(1주당)을 입력해야 합니다.");
      return;
    }

    // 예약 매도 주문 목록에 추가 (지금 당장 팔지 않음!)
    pendingOrders.push({
      name: name,
      qty: qty,
      targetPrice: price
    });

    addHistory(`예약 매도 등록: ${name} ${qty}주 / 목표가 ${price}원`);
  }

  // 화면 갱신
  updateHoldings();
  cashEl.textContent = cash.toLocaleString();

  stockForm.reset();
});

// ------------------ 보유 주식 표시 ------------------
function updateHoldings() {
  holdingList.innerHTML = "";

  for (let stock in holdings) {
    if (holdings[stock] > 0) {
      const price = stockPrices[stock] || 0;
      const li = document.createElement("li");
      li.textContent = `${stock} : ${holdings[stock]}주 (현재가 ${price.toLocaleString()}원)`;
      holdingList.appendChild(li);
    }
  }
}

// ------------------ 거래 내역 한 줄 추가 ------------------
function addHistory(text) {
  const li = document.createElement("li");
  li.textContent = text;
  stockHistory.appendChild(li);
}

// ------------------ 가격 그래프 초기화 ------------------
function initPriceChart() {
  const canvas = document.getElementById("priceChart");
  if (!canvas) return; // HTML에 캔버스 없으면 무시

  const ctx = canvas.getContext("2d");

  if (priceChart) {
    priceChart.destroy(); // 이미 있으면 제거
  }

  priceChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: priceHistoryLabels,
      datasets: [
        {
          label: currentChartStock ? currentChartStock + " 가격" : "가격",
          data: priceHistoryData,
          borderWidth: 2,
          tension: 0.2,
          pointRadius: 0
        }
      ]
    },
    options: {
      animation: false,
      responsive: true,
      scales: {
        x: {
          ticks: { display: false }
        },
        y: {
          beginAtZero: false
        }
      }
    }
  });
}

// ------------------ 실시간 시세 + 예약 매도 체결 + 그래프 업데이트 ------------------
function simulatePrices() {
  // 1) 가격 랜덤 변동
  for (let name in stockPrices) {
    let p = stockPrices[name];
    if (!p || p <= 0) continue;

    // -5% ~ +5% 사이 랜덤 변동
    const changeRate = (Math.random() * 0.10) - 0.05;
    let newPrice = Math.round(p * (1 + changeRate));

    if (newPrice < 1) newPrice = 1;   // 최소 1원
    stockPrices[name] = newPrice;
  }

  // 2) 예약 매도 주문 확인 & 체결
  let remainingOrders = [];

  pendingOrders.forEach((order) => {
    const currentPrice = stockPrices[order.name];

    // 현재가가 목표가 이상이면 자동 체결
    if (currentPrice && currentPrice >= order.targetPrice) {
      // 안전 체크: 보유 수량 확인
      if (!holdings[order.name] || holdings[order.name] < order.qty) {
        addHistory(
          `⚠ 예약 매도 실패(수량 부족): ${order.name} ${order.qty}주`
        );
        return;
      }

      // 보유 수량 감소
      holdings[order.name] -= order.qty;
      if (holdings[order.name] === 0) delete holdings[order.name];

      // 현금 증가 (현재가 기준)
      const total = order.qty * currentPrice;
      cash += total;

      addHistory(
        `[체결] ${order.name} ${order.qty}주 / 목표가 ${order.targetPrice}원, 체결가 ${currentPrice}원, 총 ${total.toLocaleString()}원`
      );
    } else {
      // 아직 목표가 안 됨 → 계속 대기
      remainingOrders.push(order);
    }
  });

  // 남은 주문만 유지
  pendingOrders = remainingOrders;

  // 3) 그래프용 데이터 갱신 (현재 선택된 종목만)
  if (currentChartStock && stockPrices[currentChartStock] !== undefined) {
    const nowPrice = stockPrices[currentChartStock];

    const nextIndex = priceHistoryLabels.length + 1;
    priceHistoryLabels.push(nextIndex);
    priceHistoryData.push(nowPrice);

    // 최근 30개만 유지
    if (priceHistoryLabels.length > 30) {
      priceHistoryLabels.shift();
      priceHistoryData.shift();
    }

    if (priceChart) {
      priceChart.update();
    }
  }

  // 4) 화면 갱신
  updateHoldings();
  cashEl.textContent = cash.toLocaleString();
}

// 3초마다 가격 변동 + 예약 매도 체크 + 그래프 갱신
setInterval(simulatePrices, 3000);
