export const config = {
  api: {
    bodyParser: false
  }
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function parseMultipart(buffer, contentType) {
  const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundary) throw new Error("Missing multipart boundary");

  const parts = buffer.toString("latin1").split("--" + (boundary[1] || boundary[2]));
  const fields = {};

  for (const part of parts) {
    const split = part.indexOf("\r\n\r\n");
    if (split < 0) continue;

    const headers = part.slice(0, split);
    const value = part.slice(split + 4).replace(/\r\n$/, "");
    const name = headers.match(/name="([^"]+)"/)?.[1];
    const filename = headers.match(/filename="([^"]*)"/)?.[1];

    if (!name) continue;

    if (filename !== undefined) {
      fields[name] = {
        buffer: Buffer.from(value, "latin1"),
        filename,
        type: headers.match(/Content-Type:\s*([^\r\n]+)/i)?.[1] || "image/jpeg"
      };
    } else {
      fields[name] = Buffer.from(value, "latin1").toString("utf8");
    }
  }

  return fields;
}

async function telegram(method, form) {
  const token = " 9171229030:AAGaHWrtoEeg56KR2d09DNgQ-WCvP4xBi_4";

  if (!token) throw new Error("Set TELEGRAM_BOT_TOKEN in Vercel.");

  const response = await fetch(
    `https://api.telegram.org/bot${token}/${method}`,
    { method: "POST", body: form }
  );

  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(result.description || "Telegram request failed");
  }

  return result;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const contentType = req.headers["content-type"] || "";
    let fields;

    if (contentType.includes("multipart/form-data")) {
      fields = parseMultipart(await readBody(req), contentType);
    } else if (contentType.includes("application/json")) {
      fields = JSON.parse((await readBody(req)).toString("utf8"));
    } else {
      return res.status(415).json({ error: "Unsupported content type" });
    }

    const chat_id = String(fields.chat_id || "");
    const report = fields.report;
    const photo = fields.photo;

    if (!/^-?\d+$/.test(chat_id)) {
      return res.status(400).json({ error: "Invalid chat_id URL parameter" });
    }

    if (typeof report !== "string" || !report.trim() || report.length > 12000) {
      return res.status(400).json({ error: "Invalid report" });
    }

    const message = new FormData();
    message.append("chat_id", chat_id);
    message.append(
      "text",
      "<pre>" + report.replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;") + "</pre>"
    );
    message.append("parse_mode", "HTML");

    await telegram("sendMessage", message);

    let photoSent = false;

    if (photo?.buffer?.length) {
      if (!photo.type.startsWith("image/")) {
        return res.status(400).json({ error: "Invalid image format" });
      }

      if (photo.buffer.length > 8 * 1024 * 1024) {
        return res.status(413).json({ error: "Image exceeds 8MB" });
      }

      const photoForm = new FormData();
      photoForm.append("chat_id", chat_id);
      photoForm.append(
        "photo",
        new Blob([photo.buffer], { type: photo.type }),
        photo.filename || "visitor-photo.jpg"
      );
      photoForm.append("caption", "📷 NEXORA — Visitor-authorized photo");

      await telegram("sendPhoto", photoForm);
      photoSent = true;
    }

    return res.status(200).json({
      success: true,
      photo_sent: photoSent
    });
  } catch (error) {
    console.error("Telegram report:", error.message);
    return res.status(500).json({ error: error.message });
  }
}
