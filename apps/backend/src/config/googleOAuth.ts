import { OAuth2Client } from "google-auth-library";

// Exported singleton — same reasoning as notification.queue.ts's exported
// Queue instance and mailer.ts's exported transporter: tests spy on this
// exact object's methods (getToken, verifyIdToken) rather than mocking the
// whole google-auth-library module.
export const oauth2Client = new OAuth2Client({
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  redirectUri: process.env.GOOGLE_CALLBACK_URL,
});
