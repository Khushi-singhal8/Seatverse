import nodemailer from "nodemailer";

export async function sendMail(to: string, subject: string, text: string) {
  const { SMTP_USER, SMTP_PASS, SMTP_HOST = "smtp.gmail.com", NODE_ENV } = process.env;
  if (!SMTP_USER || !SMTP_PASS) {
    if (NODE_ENV === "production") throw new Error("SMTP is not configured");
    return void console.log(`[DEV MAIL] to ${to}: ${text}`); // sirf development mein
  }
  await nodemailer.createTransport({ host: SMTP_HOST, port: 465, secure: true, auth: { user: SMTP_USER, pass: SMTP_PASS } })
    .sendMail({ from: `SeatVerse <${SMTP_USER}>`, to, subject, text });
}
