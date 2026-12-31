import nodemailer from "nodemailer";

export async function sendMail(to: string, subject: string, text: string) {
  const { SMTP_USER, SMTP_PASS, SMTP_HOST = "smtp.gmail.com", NODE_ENV } = process.env;
  const { BREVO_API_KEY, MAIL_FROM } = process.env;
  if (BREVO_API_KEY && MAIL_FROM) { // HTTPS se, jahan SMTP band ho
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ sender: { name: "SeatVerse", email: MAIL_FROM }, to: [{ email: to }], subject, textContent: text }),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}`);
    return;
  }
  if (!SMTP_USER || !SMTP_PASS) {
    if (NODE_ENV === "production") throw new Error("SMTP is not configured");
    return void console.log(`[DEV MAIL] to ${to}: ${text}`); // sirf development mein
  }
  await nodemailer.createTransport({ host: SMTP_HOST, port: 465, secure: true, auth: { user: SMTP_USER, pass: SMTP_PASS } })
    .sendMail({ from: `SeatVerse <${SMTP_USER}>`, to, subject, text });
}
