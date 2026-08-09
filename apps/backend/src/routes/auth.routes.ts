import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import {
  loginRateLimiter,
  registerRateLimiter,
  resendVerificationRateLimiter,
  verifyEmailRateLimiter,
  refreshRateLimiter,
  logoutRateLimiter,
} from "../middlewares/rateLimiter.middleware.js";
import { handleMulterUpload } from "../middlewares/handleMulterUpload.js";
import { avatarUpload } from "../config/multer.js";
import {
  createUserSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
} from "@dev-collab/shared";

const router = Router();

router.post(
  "/register",
  registerRateLimiter,
  validate(createUserSchema),
  authController.register,
);
router.post(
  "/login",
  loginRateLimiter,
  validate(loginSchema),
  authController.login,
);
router.post(
  "/verify-email",
  verifyEmailRateLimiter,
  validate(verifyEmailSchema),
  authController.verifyEmail,
);
router.post(
  "/resend-verification",
  resendVerificationRateLimiter,
  validate(resendVerificationSchema),
  authController.resendVerification,
);
router.get("/google", authController.googleAuthRedirect);
router.get("/google/callback", authController.googleAuthCallback);
router.post("/refresh", refreshRateLimiter, authController.refresh);
router.post("/logout", logoutRateLimiter, authController.logout);
router.get("/me", authMiddleware, authController.me);
router.patch(
  "/me/avatar",
  authMiddleware,
  handleMulterUpload(avatarUpload.single("avatar")),
  authController.updateAvatar,
);

export default router;
