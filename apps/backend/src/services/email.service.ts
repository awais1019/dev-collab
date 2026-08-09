import { transporter } from "../config/mailer.js";
import { logger } from "../config/logger.js";

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

export async function sendVerificationEmail(to: string, rawToken: string) {
  const link = `${FRONTEND_URL}/verify-email?token=${rawToken}`;

  try {
    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to,
      subject: "Verify your dev-collab account",
      text: `Welcome to dev-collab! Verify your email by visiting this link (expires in 24 hours): ${link}`,
      html: `<p>Welcome to dev-collab!</p><p>Verify your email by clicking the link below (expires in 24 hours):</p><p><a href="${link}">${link}</a></p>`,
    });
  } catch (err) {
    // never throw — an SMTP hiccup shouldn't fail registration, same
    // philosophy as enqueueNotification() swallowing Redis outages. The
    // user can always use resend-verification if the email never arrives.
    logger.warn({ err, to }, "Failed to send verification email");
  }
}
