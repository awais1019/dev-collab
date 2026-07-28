import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { authRateLimiter } from "../middlewares/rateLimiter.middleware.js";
import { handleMulterUpload } from "../middlewares/handleMulterUpload.js";
import { avatarUpload } from "../config/multer.js";
import { createUserSchema, loginSchema } from "@dev-collab/shared";

const router = Router();

router.post(
  "/register",
  authRateLimiter,
  validate(createUserSchema),
  authController.register,
);
router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  authController.login,
);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.get("/me", authMiddleware, authController.me);
router.patch(
  "/me/avatar",
  authMiddleware,
  handleMulterUpload(avatarUpload.single("avatar")),
  authController.updateAvatar,
);

export default router;
