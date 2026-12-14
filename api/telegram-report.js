export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = "9171229030:AAGaHWrtoEeg56KR2d09DNgQ-WCvP4xBi_4";

  if (!token) {
    return res.status(500).json({ error: "Telegram token is not configured" });
  }

  const { chat_id, report } = req.body || {};

  if (!/^-?\d+$/.test(String(chat_id || "")) || typeof report !== "string" || report.length > 12000) {
    return res.status(400).json({ error: "Invalid report data" });
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id,
        text: `<pre>${report.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>`,
        parse_mode: "HTML"
      })
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      return res.status(502).json({ error: result.description || "Telegram rejected the message" });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: "Unable to contact Telegram" });
  }
}
