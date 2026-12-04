function ema(values, period) {
  const multiplier = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * multiplier +
      result * (1 - multiplier);
  }
  return result;
}

function rsi(values, period = 14) {
  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calculateAO(candles) {
  const median = candles.map(
    c => (c.high + c.low) / 2
  );

  const last = median.length - 1;

  const sma5 = median.slice(last - 4)
    .reduce((a, b) => a + b, 0) / 5;

  const sma34 = median.slice(last - 33)
    .reduce((a, b) => a + b, 0) / 34;

  return sma5 - sma34;
}

function validateCandles(candles) {
  if (!Array.isArray(candles) || candles.length < 60) {
    throw new Error("At least 60 candles are required.");
  }

  for (const c of candles) {
    if (!["open", "high", "low", "close"].every(
      key => Number.isFinite(c?.[key])
    )) {
      throw new Error("Invalid candle data.");
    }

    if (
      c.high < c.low ||
      c.high < Math.max(c.open, c.close) ||
      c.low > Math.min(c.open, c.close)
    ) {
      throw new Error("Invalid OHLC values.");
    }
  }
}

export default async function handler(request) {
  if (request.method !== "POST") {
    return Response.json(
      { error: "POST requests only." },
      { status: 405 }
    );
  }

  try {
    const body = await request.json();
    const candles = body.candles;

    validateCandles(candles);

    const closes = candles.map(c => c.close);
    const price = closes[closes.length - 1];

    const ema50 = ema(closes, 50);
    const rsi14 = rsi(closes, 14);

    const ao = calculateAO(candles);
    const previousAO = calculateAO(candles.slice(0, -1));

    const bullishTrend = price > ema50;
    const bearishTrend = price < ema50;

    const bullishAO = ao > 0 && ao > previousAO;
    const bearishAO = ao < 0 && ao < previousAO;

    const bullishRSI = rsi14 > 50 && rsi14 < 70;
    const bearishRSI = rsi14 < 50 && rsi14 > 30;

    let score = 0;

    if (bullishTrend) score++;
    if (bearishTrend) score--;

    if (bullishAO) score++;
    if (bearishAO) score--;

    if (bullishRSI) score++;
    if (bearishRSI) score--;

    let signal = "WAIT";
    let explanation = "Indicators are not fully aligned.";

    if (score === 3) {
      signal = "CALL";
      explanation = "Bullish trend and momentum confirmation.";
    } else if (score === -3) {
      signal = "PUT";
      explanation = "Bearish trend and momentum confirmation.";
    }

    return Response.json({
      signal,
      explanation,
      agreement: Math.round(Math.abs(score) / 3 * 100),
      latestPrice: price,
      ema50,
      rsi14,
      ao,
      previousAO,
      trend: bullishTrend ? "BULLISH" :
        bearishTrend ? "BEARISH" : "NEUTRAL",
      aoDirection: ao > previousAO ? "RISING" :
        ao < previousAO ? "FALLING" : "FLAT",
      analyzedAt: new Date().toISOString(),
      note: "Agreement is not a probability of winning."
    });

  } catch (error) {
    return Response.json(
      { error: error.message || "Analysis failed." },
      { status: 400 }
    );
  }
}
