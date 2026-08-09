import nodemailer from "nodemailer";

// Exported singleton, same reasoning as notification.queue.ts's exported
// Queue instance — tests spy on this exact object (transporter.sendMail)
// instead of mocking the whole nodemailer module.
export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false, // port 587 is STARTTLS, not implicit TLS
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});
